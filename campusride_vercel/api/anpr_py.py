import base64
import io
import json
import os
import re
import time
from http.server import BaseHTTPRequestHandler
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

# Warm-cached models across serverless invocations
_YOLO = None
_REC = None
_KEYS = None
_YOLO_IN = None
_REC_IN = None
_LOAD_ERR = None

VALID_IN_STATES = {
    "AP", "AR", "AS", "BR", "CG", "CH", "DD", "DL", "DN", "GA", "GJ", "HP", "HR", "JH", "JK",
    "KA", "KL", "LA", "LD", "MH", "ML", "MN", "MP", "MZ", "NL", "OD", "OR", "PB", "PY", "RJ",
    "SK", "TN", "TR", "TS", "UK", "UP", "WB", "AN",
}

TO_LETTER = {"0": "O", "1": "I", "2": "Z", "4": "A", "5": "S", "6": "G", "7": "T", "8": "B"}
TO_DIGIT = {"O": "0", "D": "0", "Q": "0", "I": "1", "L": "1", "Z": "2", "A": "4", "S": "5", "G": "6", "T": "7", "B": "8"}


def _map_char(ch, want_digit):
    if want_digit:
        return ch if "0" <= ch <= "9" else TO_DIGIT.get(ch, ch)
    return ch if "A" <= ch <= "Z" else TO_LETTER.get(ch, ch)


def _repair_indian_plate(raw):
    s = re.sub(r"[^A-Z0-9]", "", str(raw or "").upper())
    if len(s) < 8 or len(s) > 11:
        return None
    for rto_len in (2, 1):
        series_len = len(s) - 2 - rto_len - 4
        if series_len < 1 or series_len > 3:
            continue
        st = _map_char(s[0], False) + _map_char(s[1], False)
        if st not in VALID_IN_STATES:
            continue
        rto = "".join(_map_char(c, True) for c in s[2:2 + rto_len])
        series = "".join(_map_char(c, False) for c in s[2 + rto_len:2 + rto_len + series_len])
        num = "".join(_map_char(c, True) for c in s[2 + rto_len + series_len:])
        cand = st + rto + series + num
        if re.match(r"^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$", cand):
            return cand
    return None


def _extract_plate(raw_text):
    up = re.sub(r"\b(IND|1ND|IHD|IN0)\b", " ", str(raw_text or "").upper())
    compact = re.sub(r"[^A-Z0-9]", "", up)
    if len(compact) < 7:
        return None
    for m in re.findall(r"[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}", compact):
        if m[:2] in VALID_IN_STATES:
            return m
    bh = re.findall(r"[0-9]{2}BH[0-9]{4}[A-Z]{1,2}", compact)
    if bh:
        return bh[0]
    for ln in (10, 9, 8):
        for i in range(0, max(0, len(compact) - ln + 1)):
            rep = _repair_indian_plate(compact[i:i + ln])
            if rep:
                return rep
    return None


def _find_models_dir():
    here = Path(__file__).resolve().parent
    candidates = [
        here.parent / "public" / "models",
        Path(os.getcwd()) / "public" / "models",
        Path("/var/task/public/models"),
        Path("/var/task/campusride_vercel/public/models"),
    ]
    for c in candidates:
        if (c / "yolo-plate.onnx").exists() and (c / "ppocr-rec.onnx").exists():
            return c
    return candidates[0]


def _ensure_models():
    global _YOLO, _REC, _KEYS, _YOLO_IN, _REC_IN, _LOAD_ERR
    if _YOLO is not None and _REC is not None and _KEYS is not None:
        return _YOLO, _REC, _KEYS
    mdir = _find_models_dir()
    yolo_path = mdir / "yolo-plate.onnx"
    rec_path = mdir / "ppocr-rec.onnx"
    keys_path = mdir / "ppocr-keys.json"
    if not yolo_path.exists() or not rec_path.exists() or not keys_path.exists():
        _LOAD_ERR = f"Models not found in {mdir}"
        raise FileNotFoundError(_LOAD_ERR)

    opts = ort.SessionOptions()
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    opts.intra_op_num_threads = 4
    opts.inter_op_num_threads = 1
    _YOLO = ort.InferenceSession(str(yolo_path), sess_options=opts, providers=["CPUExecutionProvider"])
    _REC = ort.InferenceSession(str(rec_path), sess_options=opts, providers=["CPUExecutionProvider"])
    _YOLO_IN = _YOLO.get_inputs()[0].name
    _REC_IN = _REC.get_inputs()[0].name
    with open(keys_path, "r", encoding="utf-8") as f:
        _KEYS = json.load(f)
    _LOAD_ERR = None
    return _YOLO, _REC, _KEYS


def _detect_plates(yolo, pil_img, conf_threshold=0.25):
    # Skip resize entirely when client sends native 384x384 YOLO frame
    resized = pil_img if pil_img.size == (384, 384) else pil_img.resize((384, 384), Image.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) * (1.0 / 255.0)
    inp = np.transpose(arr, (2, 0, 1))[None, ...]  # [1, 3, 384, 384] RGB
    out = yolo.run(None, {_YOLO_IN: inp})[0]
    rows = np.asarray(out).reshape(-1, 7)
    mask = rows[:, 6] >= conf_threshold
    if not np.any(mask):
        return []
    hits = rows[mask]
    order = np.argsort(-hits[:, 6])
    boxes = []
    for r in hits[order]:
        x1 = max(0.0, min(1.0, float(r[1]) / 384.0))
        y1 = max(0.0, min(1.0, float(r[2]) / 384.0))
        x2 = max(0.0, min(1.0, float(r[3]) / 384.0))
        y2 = max(0.0, min(1.0, float(r[4]) / 384.0))
        if x2 > x1 and y2 > y1:
            boxes.append((x1, y1, x2, y2, float(r[6])))
    return boxes


def _recognize_crop(rec, keys, crop_pil):
    w, h = crop_pil.size
    if w <= 0 or h <= 0:
        return "", 0.0
    rec_h = 48
    resized_w = min(320, max(24, int(np.ceil(rec_h * (w / float(h))))))
    rec_w = min(320, max(128, int(np.ceil(resized_w / 32.0) * 32)))
    canvas = Image.new("RGB", (rec_w, rec_h), (0, 0, 0))
    canvas.paste(crop_pil.resize((resized_w, rec_h), Image.BILINEAR), (0, 0))

    rgb = np.asarray(canvas, dtype=np.float32)
    # RapidOCR PP-OCRv4 expects BGR normalized via val / 127.5 - 1.0
    bgr = rgb[:, :, ::-1] * (1.0 / 127.5) - 1.0
    inp = np.transpose(bgr, (2, 0, 1))[None, ...]  # [1, 3, 48, rec_w]
    logits = np.asarray(rec.run(None, {_REC_IN: inp})[0])[0]  # [T, C]

    # Vectorized CTC argmax (10x faster than Python loop)
    idxs = np.argmax(logits, axis=1)
    vals = logits[np.arange(logits.shape[0]), idxs]
    text = []
    prev_idx = 0
    conf_sum = 0.0
    char_cnt = 0
    n_keys = len(keys)
    for idx_val, score in zip(idxs.tolist(), vals.tolist()):
        if idx_val > 0 and idx_val != prev_idx and idx_val < n_keys:
            text.append(keys[idx_val])
            conf_sum += score
            char_cnt += 1
        prev_idx = idx_val
    return "".join(text).strip(), (conf_sum / char_cnt if char_cnt else 0.0)


def _ocr_plate_crop(rec, keys, crop_pil):
    # Fast auto-contrast boost on the tiny plate crop (~1ms) for sharper character reading
    try:
        crop_pil = ImageOps.autocontrast(crop_pil, cutoff=1)
    except Exception:
        pass
    w, h = crop_pil.size
    if h > w * 0.42:
        t1, s1 = _recognize_crop(rec, keys, crop_pil.crop((0, 0, w, int(h * 0.54))))
        t2, s2 = _recognize_crop(rec, keys, crop_pil.crop((0, int(h * 0.42), w, h)))
        return (t1 + t2), min(s1, s2)
    return _recognize_crop(rec, keys, crop_pil)


class handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send(200, {"ok": True})

    def do_GET(self):
        try:
            _ensure_models()
            self._send(200, {"ok": True, "engine": "vercel_python_onnx"})
        except Exception as e:
            self._send(500, {"ok": False, "error": str(e)})

    def do_POST(self):
        t0 = time.time()
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw_body = self.rfile.read(length) if length > 0 else b"{}"
            data = json.loads(raw_body.decode("utf-8") or "{}")
            b64 = str(data.get("imageBase64") or "")
            if "," in b64:
                b64 = b64.split(",", 1)[1]
            if not b64:
                return self._send(200, {"ok": False, "noPlate": True})

            img_bytes = base64.b64decode(b64)
            pil_img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
            w_img, h_img = pil_img.size

            yolo, rec, keys = _ensure_models()
            boxes = _detect_plates(yolo, pil_img, conf_threshold=0.25)
            if not boxes:
                return self._send(200, {"ok": False, "noPlate": True, "ms": round((time.time() - t0) * 1000, 1)})

            best_plate = None
            best_conf = 0.0
            for (x1, y1, x2, y2, _score) in boxes[:2]:
                pad_x = int((x2 - x1) * w_img * 0.06) + 4
                pad_y = int((y2 - y1) * h_img * 0.10) + 4
                cx1 = max(0, int(x1 * w_img) - pad_x)
                cy1 = max(0, int(y1 * h_img) - pad_y)
                cx2 = min(w_img, int(x2 * w_img) + pad_x)
                cy2 = min(h_img, int(y2 * h_img) + pad_y)
                if cx2 <= cx1 or cy2 <= cy1:
                    continue
                crop = pil_img.crop((cx1, cy1, cx2, cy2))
                raw_txt, conf = _ocr_plate_crop(rec, keys, crop)
                cand = _extract_plate(raw_txt)
                if cand and conf >= 0.60 and conf > best_conf:
                    best_plate = cand
                    best_conf = conf
                    # Early exit on high-confidence first box for fastest response
                    if best_conf >= 0.78:
                        break

            ms = round((time.time() - t0) * 1000, 1)
            if best_plate:
                return self._send(200, {"ok": True, "plate": best_plate, "confidence": round(best_conf, 3), "ms": ms})
            return self._send(200, {"ok": False, "blurry": True, "plateDetected": True, "ms": ms})
        except Exception as e:
            return self._send(500, {"ok": False, "error": str(e)})
