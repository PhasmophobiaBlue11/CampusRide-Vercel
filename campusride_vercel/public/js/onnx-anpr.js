// CampusRide — Browser-Native ONNX AI ANPR Engine (Zero API Key, Zero PC Script, 100% Client-Side)
// Runs the exact YOLOv9 License Plate Detector + PP-OCRv4 Recognition ONNX models in JavaScript via onnxruntime-web.

(function (global) {
  let ortReadyPromise = null;
  let modelsPromise = null;
  let yoloSession = null;
  let recSession = null;
  let recKeys = null;
  let isReady = false;

  const ORT_VERSION = '1.20.1';
  const ORT_BASES = [
    `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`,
    `https://unpkg.com/onnxruntime-web@${ORT_VERSION}/dist/`
  ];

  async function ensureOrtLoaded() {
    if (global.ort) return global.ort;
    if (ortReadyPromise) return ortReadyPromise;

    ortReadyPromise = (async () => {
      let loadedBase = null;
      for (const base of ORT_BASES) {
        try {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = base + 'ort.min.js';
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
          });
          if (global.ort) {
            loadedBase = base;
            break;
          }
        } catch {}
      }
      if (!global.ort) throw new Error('Failed to load onnxruntime-web.');
      global.ort.env.wasm.wasmPaths = loadedBase;
      global.ort.env.wasm.numThreads = 1; // Works without COOP/COEP headers on all mobile & PC browsers
      global.ort.env.wasm.simd = true;
      return global.ort;
    })().catch((err) => {
      ortReadyPromise = null;
      throw err;
    });

    return ortReadyPromise;
  }

  async function fetchCachedArrayBuffer(url) {
    try {
      if ('caches' in global) {
        const cache = await global.caches.open('campusride-onnx-v1');
        const cached = await cache.match(url);
        if (cached && cached.ok) {
          return await cached.arrayBuffer();
        }
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
        await cache.put(url, res.clone());
        return await res.arrayBuffer();
      }
    } catch {}
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
    return await res.arrayBuffer();
  }

  async function ensureModelsLoaded(onProgress) {
    if (isReady && yoloSession && recSession && recKeys) {
      return { yoloSession, recSession, recKeys };
    }
    if (modelsPromise) return modelsPromise;

    modelsPromise = (async () => {
      if (onProgress) onProgress('⏳ Preparing Scanner...');
      const ort = await ensureOrtLoaded();

      if (onProgress) onProgress('⏳ Downloading Scanner Data (first time only)...');
      const [yoloBuf, recBuf, keysRes] = await Promise.all([
        fetchCachedArrayBuffer('/models/yolo-plate.onnx'),
        fetchCachedArrayBuffer('/models/ppocr-rec.onnx'),
        fetch('/models/ppocr-keys.json')
      ]);
      if (!keysRes.ok) throw new Error('Failed to load ppocr-keys.json');
      recKeys = await keysRes.json();

      if (onProgress) onProgress('⏳ Starting Fast AI...');
      const baseOpts = {
        graphOptimizationLevel: 'all',
        enableCpuMemArena: true,
        enableMemPattern: true
      };
      // Prefer GPU (WebGL) when available for ultra-fast inference; fall back cleanly to optimized WASM
      let opts = { ...baseOpts, executionProviders: ['wasm'] };
      try {
        [yoloSession, recSession] = await Promise.all([
          ort.InferenceSession.create(yoloBuf, { ...baseOpts, executionProviders: ['webgl', 'wasm'] }),
          ort.InferenceSession.create(recBuf, { ...baseOpts, executionProviders: ['webgl', 'wasm'] })
        ]);
      } catch {
        [yoloSession, recSession] = await Promise.all([
          ort.InferenceSession.create(yoloBuf, opts),
          ort.InferenceSession.create(recBuf, opts)
        ]);
      }

      isReady = true;
      return { yoloSession, recSession, recKeys };
    })().catch((err) => {
      modelsPromise = null;
      isReady = false;
      throw err;
    });

    return modelsPromise;
  }

  // Reusable offscreen canvases & buffers for zero-GC speed
  const yoloCanvas = document.createElement('canvas');
  yoloCanvas.width = 384;
  yoloCanvas.height = 384;
  const yoloCtx = yoloCanvas.getContext('2d', { willReadFrequently: true });
  const yoloInputData = new Float32Array(3 * 384 * 384);

  const cropCanvas = document.createElement('canvas');
  const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });

  const lineCanvas = document.createElement('canvas');
  const lineCtx = lineCanvas.getContext('2d', { willReadFrequently: true });

  const recCanvas = document.createElement('canvas');
  const recCtx = recCanvas.getContext('2d', { willReadFrequently: true });
  // Cache pre-allocated Float32Arrays keyed by (recW * recH) for zero-GC speed
  const recBufferPool = new Map();
  function getRecBuffer(size) {
    let buf = recBufferPool.get(size);
    if (!buf) {
      buf = new Float32Array(3 * size);
      recBufferPool.set(size, buf);
    } else {
      buf.fill(-1.0); // black padding in normalized [-1..1] space
    }
    return buf;
  }

  async function detectPlateBoxes(srcCanvas, confThreshold = 0.28) {
    const ort = global.ort;
    yoloCtx.drawImage(srcCanvas, 0, 0, 384, 384);
    const imgData = yoloCtx.getImageData(0, 0, 384, 384).data;

    // RGB CHW [1, 3, 384, 384] normalized to [0..1]
    const totalPx = 384 * 384;
    for (let p = 0; p < totalPx; p++) {
      const i = p * 4;
      yoloInputData[p] = imgData[i] / 255.0;
      yoloInputData[totalPx + p] = imgData[i + 1] / 255.0;
      yoloInputData[2 * totalPx + p] = imgData[i + 2] / 255.0;
    }

    const inputName = yoloSession.inputNames[0];
    const outputName = yoloSession.outputNames[0];
    const inputTensor = new ort.Tensor('float32', yoloInputData, [1, 3, 384, 384]);
    const outMap = await yoloSession.run({ [inputName]: inputTensor });
    const out = outMap[outputName];
    const data = out.data;
    const dims = out.dims; // [N, 7] -> [batch, x1, y1, x2, y2, cls, score]
    const rows = dims && dims.length >= 2 ? dims[0] : Math.floor(data.length / 7);

    const boxes = [];
    for (let r = 0; r < rows; r++) {
      const off = r * 7;
      const score = data[off + 6];
      if (score < confThreshold) continue;
      const x1 = Math.max(0, Math.min(1, data[off + 1] / 384));
      const y1 = Math.max(0, Math.min(1, data[off + 2] / 384));
      const x2 = Math.max(0, Math.min(1, data[off + 3] / 384));
      const y2 = Math.max(0, Math.min(1, data[off + 4] / 384));
      if (x2 > x1 && y2 > y1) {
        boxes.push({ x1, y1, x2, y2, score });
      }
    }
    boxes.sort((a, b) => b.score - a.score);
    return boxes;
  }

  async function recognizeCrop(canvasEl) {
    const ort = global.ort;
    const w = canvasEl.width;
    const h = canvasEl.height;
    if (!w || !h) return { text: '', conf: 0 };

    const recH = 48;
    const ratio = w / h;
    const resizedW = Math.min(320, Math.max(24, Math.ceil(recH * ratio)));
    const recW = Math.min(320, Math.max(128, Math.ceil(resizedW / 32) * 32));

    recCanvas.width = recW;
    recCanvas.height = recH;
    recCtx.fillStyle = '#000000';
    recCtx.fillRect(0, 0, recW, recH);
    recCtx.drawImage(canvasEl, 0, 0, w, h, 0, 0, resizedW, recH);

    const rgba = recCtx.getImageData(0, 0, recW, recH).data;
    const planeSize = recH * recW;
    const inputData = getRecBuffer(planeSize);

    // RapidOCR uses BGR order normalized via (val / 255 - 0.5) / 0.5 = val / 127.5 - 1
    for (let y = 0; y < recH; y++) {
      const rowOff = y * recW;
      for (let x = 0; x < resizedW; x++) {
        const p = rowOff + x;
        const i = p * 4;
        inputData[p] = rgba[i + 2] / 127.5 - 1.0;               // B
        inputData[planeSize + p] = rgba[i + 1] / 127.5 - 1.0;   // G
        inputData[2 * planeSize + p] = rgba[i] / 127.5 - 1.0;   // R
      }
    }

    const inputName = recSession.inputNames[0];
    const outputName = recSession.outputNames[0];
    const tensor = new ort.Tensor('float32', inputData, [1, 3, recH, recW]);
    const outMap = await recSession.run({ [inputName]: tensor });
    const out = outMap[outputName];
    const logits = out.data;
    const dims = out.dims; // [1, T, 6625]
    const T = dims[1];
    const C = dims[2];

    let text = '';
    let prevIdx = 0;
    let confSum = 0;
    let charCount = 0;

    for (let t = 0; t < T; t++) {
      const base = t * C;
      let maxIdx = 0;
      let maxVal = logits[base];
      for (let c = 1; c < C; c++) {
        if (logits[base + c] > maxVal) {
          maxVal = logits[base + c];
          maxIdx = c;
        }
      }
      if (maxIdx > 0 && maxIdx !== prevIdx && maxIdx < recKeys.length) {
        text += recKeys[maxIdx];
        confSum += maxVal;
        charCount++;
      }
      prevIdx = maxIdx;
    }

    return {
      text: text.trim(),
      conf: charCount > 0 ? confSum / charCount : 0
    };
  }

  function extractFromText(rawText) {
    if (global.CampusRideCV && typeof global.CampusRideCV.extractIndianPlateFromOcr === 'function') {
      return global.CampusRideCV.extractIndianPlateFromOcr(rawText);
    }
    const compact = String(rawText || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const m = compact.match(/[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}/);
    return m ? m[0] : null;
  }

  function enhanceContrast(canvasEl) {
    try {
      const w = canvasEl.width;
      const h = canvasEl.height;
      if (!w || !h) return;
      const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      let minL = 255, maxL = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (l < minL) minL = l;
        if (l > maxL) maxL = l;
      }
      const span = Math.max(18, maxL - minL);
      const scale = 255 / span;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.max(0, Math.min(255, (d[i] - minL) * scale));
        d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] - minL) * scale));
        d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] - minL) * scale));
      }
      ctx.putImageData(img, 0, 0);
    } catch {}
  }

  async function detectAndRecognize(srcCanvas, onProgress) {
    await ensureModelsLoaded(onProgress);

    const boxes = await detectPlateBoxes(srcCanvas, 0.22);
    if (!boxes.length) {
      return { plate: null, confidence: 0, plateDetected: false, rawText: '' };
    }

    const W = srcCanvas.width;
    const H = srcCanvas.height;
    // Fast path: check top 2 boxes (99% of hits are box 0)
    const maxBoxes = Math.min(2, boxes.length);
    let lastRaw = '';

    for (let bi = 0; bi < maxBoxes; bi++) {
      const b = boxes[bi];
      const bw = (b.x2 - b.x1) * W;
      const bh = (b.y2 - b.y1) * H;
      const padX = Math.round(bw * 0.08);
      const padY = Math.round(bh * 0.10);
      const sx = Math.max(0, Math.round(b.x1 * W) - padX);
      const sy = Math.max(0, Math.round(b.y1 * H) - padY);
      const ex = Math.min(W, Math.round(b.x2 * W) + padX);
      const ey = Math.min(H, Math.round(b.y2 * H) + padY);
      const cw = Math.max(16, ex - sx);
      const ch = Math.max(16, ey - sy);

      // 1. Raw full-plate recognition (fastest path)
      cropCanvas.width = cw;
      cropCanvas.height = ch;
      cropCtx.drawImage(srcCanvas, sx, sy, cw, ch, 0, 0, cw, ch);

      const fullRes = await recognizeCrop(cropCanvas);
      lastRaw = fullRes.text || lastRaw;
      const fullPlate = extractFromText(fullRes.text);
      if (fullPlate) {
        return {
          plate: fullPlate,
          confidence: fullRes.conf,
          plateDetected: true,
          rawText: fullRes.text
        };
      }

      // 2. Auto contrast-enhanced pass (handles glare, shade & low contrast automatically)
      enhanceContrast(cropCanvas);
      const enhRes = await recognizeCrop(cropCanvas);
      lastRaw = enhRes.text || lastRaw;
      const enhPlate = extractFromText(enhRes.text);
      if (enhPlate) {
        return {
          plate: enhPlate,
          confidence: enhRes.conf,
          plateDetected: true,
          rawText: enhRes.text
        };
      }

      // 3. Two-line Indian plate split (top half + bottom half) if aspect ratio is square/tall
      if (ch / cw > 0.34) {
        const topH = Math.max(12, Math.round(ch * 0.56));
        const botY = Math.max(0, Math.round(ch * 0.42));
        const botH = Math.max(12, ch - botY);

        lineCanvas.width = cw;
        lineCanvas.height = topH;
        lineCtx.drawImage(cropCanvas, 0, 0, cw, topH, 0, 0, cw, topH);
        const topRes = await recognizeCrop(lineCanvas);

        lineCanvas.height = botH;
        lineCtx.drawImage(cropCanvas, 0, botY, cw, botH, 0, 0, cw, botH);
        const botRes = await recognizeCrop(lineCanvas);

        const combined = `${topRes.text} ${botRes.text}`;
        lastRaw = combined || lastRaw;
        const twoLinePlate = extractFromText(combined);
        if (twoLinePlate) {
          return {
            plate: twoLinePlate,
            confidence: (topRes.conf + botRes.conf) / 2,
            plateDetected: true,
            rawText: combined
          };
        }
      }
    }

    return { plate: null, confidence: 0, plateDetected: true, rawText: lastRaw };
  }

  global.CampusRideONNX = {
    ensureModelsLoaded,
    detectAndRecognize,
    isReady: () => isReady
  };
})(window);
