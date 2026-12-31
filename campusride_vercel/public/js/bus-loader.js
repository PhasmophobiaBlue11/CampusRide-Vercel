/* CampusRide — Animated Road & Compact School Bus Loader (All Interfaces)
 * Choreography:
 *   1. Enters smoothly from the RIGHT onto a dashed highway road.
 *   2. Cruises in place while the app loads (spinning wheels, streaming road dashes,
 *      gentle suspension bounce, glowing headlight cone, subtle exhaust puffs).
 *   3. Accelerates smoothly off to the LEFT the moment the real app renders inside #app.
 */
(function () {
  if (window.__crBusLoaderActive) return;
  window.__crBusLoaderActive = true;

  function detectRole() {
    if (window.CAMPUSRIDE_LOCKED_ROLE) return String(window.CAMPUSRIDE_LOCKED_ROLE).toLowerCase();
    try {
      const p = (window.location.pathname || '').toLowerCase();
      const h = (window.location.hash || '').toLowerCase();
      const host = (window.location.hostname || '').toLowerCase();
      if (host.includes('staff') || p.includes('/staff') || h.includes('/staff')) return 'staff';
      if (host.includes('parent') || p.includes('/parent') || h.includes('/parent')) return 'parent';
      if (host.includes('driver') || p.includes('/driver') || h.includes('/driver')) return 'driver';
      if (host.includes('admin') || p.includes('/admin') || h.includes('/admin')) return 'admin';
      const saved = (localStorage.getItem('campusride_app_role') || '').toLowerCase();
      if (['staff', 'parent', 'driver', 'admin'].includes(saved)) return saved;
    } catch {}
    return 'hub';
  }

  const ROLE_META = {
    staff:  { accent: '#10b981', stripe: '#059669', bg: '#060e0d', glow: 'rgba(16,185,129,0.22)', label: 'Loading CampusRide Gate & Staff Desk...' },
    parent: { accent: '#3b82f6', stripe: '#1d4ed8', bg: '#070d1b', glow: 'rgba(59,130,246,0.22)', label: 'Loading CampusRide Parent Portal...' },
    driver: { accent: '#f59e0b', stripe: '#d97706', bg: '#0e0b08', glow: 'rgba(245,158,11,0.22)', label: 'Loading CampusRide Driver Console...' },
    admin:  { accent: '#8b5cf6', stripe: '#6d28d9', bg: '#0b0814', glow: 'rgba(139,92,246,0.24)', label: 'Loading CampusRide Master Admin...' },
    hub:    { accent: '#0ea5e9', stripe: '#0284c7', bg: '#070c18', glow: 'rgba(14,165,233,0.22)', label: 'Loading CampusRide...' }
  };

  const role = detectRole();
  const cfg = ROLE_META[role] || ROLE_META.hub;
  const isLight = (() => {
    try { return localStorage.getItem('campusride-dark-v2') === 'false'; } catch { return false; }
  })();
  const bgColor = isLight ? '#f1f5f9' : cfg.bg;
  const textColor = isLight ? '#0f172a' : '#e2e8f0';
  const roadTop = isLight ? '#334155' : '#1e293b';
  const roadBody = isLight ? '#1e293b' : '#0f172a';
  const dashColor = isLight ? '#f8fafc' : 'rgba(248,250,252,0.80)';

  const style = document.createElement('style');
  style.id = 'cr-bus-loader-styles';
  style.textContent = `
    #cr-bus-loader {
      position: fixed;
      inset: 0;
      z-index: 9998;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background-color: ${bgColor};
      background-image:
        radial-gradient(circle at 20% 20%, ${cfg.glow} 0%, transparent 45%),
        radial-gradient(circle at 80% 78%, ${cfg.glow} 0%, transparent 42%);
      transition: opacity 0.42s ease;
      font-family: 'Plus Jakarta Sans', 'Inter', 'Segoe UI', sans-serif;
      overflow: hidden;
    }
    #cr-bus-stage {
      position: relative;
      width: 100%;
      max-width: 660px;
      height: 152px;
      overflow: hidden;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    .cr-road {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 22px;
      height: 26px;
      background: linear-gradient(180deg, ${roadTop} 0%, ${roadBody} 100%);
      border-top: 2px solid rgba(148,163,184,0.35);
      border-bottom: 2px solid rgba(15,23,42,0.65);
      border-radius: 6px;
      overflow: hidden;
    }
    .cr-road-dashes {
      position: absolute;
      top: 50%;
      left: -80px;
      right: -80px;
      height: 3.5px;
      transform: translateY(-50%);
      background: repeating-linear-gradient(
        90deg,
        ${dashColor} 0px,
        ${dashColor} 30px,
        transparent 30px,
        transparent 60px
      );
      animation: crRoadStream 0.52s linear infinite;
    }
    @keyframes crRoadStream {
      from { transform: translate(-60px, -50%); }
      to   { transform: translate(0px, -50%); }
    }
    .cr-bus-track {
      position: relative;
      z-index: 2;
      margin-bottom: 31px;
      transform: translateX(52vw);
      animation: crBusEnter 0.8s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    #cr-bus-loader.is-exiting .cr-bus-track {
      animation: crBusExit 0.65s cubic-bezier(0.55, 0, 0.85, 0.35) forwards;
    }
    @keyframes crBusEnter {
      from { transform: translateX(52vw); }
      to   { transform: translateX(0); }
    }
    @keyframes crBusExit {
      from { transform: translateX(0); }
      to   { transform: translateX(-62vw); }
    }
    .cr-bus-bounce {
      position: relative;
      animation: crSuspension 0.38s ease-in-out infinite alternate;
    }
    @keyframes crSuspension {
      from { transform: translateY(0px); }
      to   { transform: translateY(-2.8px); }
    }
    .cr-wheel {
      transform-box: fill-box;
      transform-origin: center;
      animation: crWheelSpin 0.4s linear infinite;
    }
    @keyframes crWheelSpin {
      from { transform: rotate(0deg); }
      to   { transform: rotate(-360deg); }
    }
    .cr-roof-flash {
      animation: crRoofBlink 0.7s ease-in-out infinite alternate;
    }
    @keyframes crRoofBlink {
      from { opacity: 0.4; }
      to   { opacity: 1; }
    }
    .cr-headlight-beam {
      animation: crBeamGlow 1.5s ease-in-out infinite alternate;
    }
    @keyframes crBeamGlow {
      from { opacity: 0.5; }
      to   { opacity: 0.85; }
    }
    .cr-puff {
      position: absolute;
      right: -12px;
      bottom: 10px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: rgba(203, 213, 225, 0.48);
      animation: crPuffFloat 0.85s ease-out infinite;
    }
    .cr-puff.p2 { animation-delay: 0.28s; width: 7px; height: 7px; bottom: 13px; }
    .cr-puff.p3 { animation-delay: 0.56s; width: 11px; height: 11px; bottom: 8px; }
    @keyframes crPuffFloat {
      0%   { transform: translate(0, 0) scale(0.6); opacity: 0.7; }
      100% { transform: translate(34px, -16px) scale(1.6); opacity: 0; }
    }
    .cr-bus-label {
      margin-top: 8px;
      font-size: 13.5px;
      font-weight: 800;
      color: ${textColor};
      letter-spacing: -0.01em;
      text-align: center;
      padding: 0 16px;
    }
    .cr-bus-sub {
      margin-top: 4px;
      font-size: 10.5px;
      font-weight: 800;
      color: ${cfg.accent};
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.95;
    }
  `;
  document.head.appendChild(style);

  const overlay = document.createElement('div');
  overlay.id = 'cr-bus-loader';
  overlay.innerHTML = `
    <div id="cr-bus-stage">
      <div class="cr-road">
        <div class="cr-road-dashes"></div>
      </div>
      <div class="cr-bus-track">
        <div class="cr-bus-bounce">
          <div class="cr-puff"></div>
          <div class="cr-puff p2"></div>
          <div class="cr-puff p3"></div>
          <!-- Compact classic School Bus with short nose (facing LEFT) -->
          <svg width="146" height="86" viewBox="0 0 156 92" fill="none" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
            <defs>
              <linearGradient id="crSchoolYellow" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#facc15" />
                <stop offset="100%" stop-color="#eab308" />
              </linearGradient>
              <linearGradient id="crBeam" x1="1" y1="0.5" x2="0" y2="0.5">
                <stop offset="0%" stop-color="#fef08a" stop-opacity="0.72" />
                <stop offset="100%" stop-color="#fef08a" stop-opacity="0" />
              </linearGradient>
              <linearGradient id="crGlass" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#e0f2fe" />
                <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.82" />
              </linearGradient>
            </defs>

            <!-- Headlight cone pointing LEFT -->
            <polygon class="cr-headlight-beam" points="14,56 -72,34 -72,78 14,68" fill="url(#crBeam)" />

            <!-- Ground shadow -->
            <ellipse cx="80" cy="81" rx="64" ry="5.5" fill="rgba(0,0,0,0.42)" />

            <!-- Flashing roof warning lights -->
            <rect class="cr-roof-flash" x="34" y="12" width="9" height="6" rx="3" fill="#ef4444" />
            <rect class="cr-roof-flash" x="122" y="12" width="9" height="6" rx="3" fill="#f97316" />

            <!-- Classic tall compact School Bus body with short front hood -->
            <path d="M36 16 H134 C141 16 146 21 146 28 V67 C146 70 143 72 140 72 H16 C12 72 10 70 10 66 V52 C10 47 13 44 18 44 H28 L31 24 C32 19 34 16 36 16 Z" fill="url(#crSchoolYellow)" stroke="#a16207" stroke-width="1.6" />

            <!-- Role-colored stripe along middle -->
            <rect x="28" y="48" width="118" height="7" fill="${cfg.stripe}" />
            <rect x="10" y="50" width="18" height="3.5" fill="#1e293b" />

            <!-- Short hood grille (left) -->
            <rect x="9" y="56" width="5" height="9" rx="2" fill="#fef08a" />
            <rect x="8" y="65" width="12" height="6" rx="2" fill="#0f172a" />

            <!-- Rear brake light & bumper (right) -->
            <rect x="142" y="56" width="5" height="9" rx="2" fill="#ef4444" />
            <rect x="139" y="65" width="10" height="6" rx="2" fill="#0f172a" />

            <!-- Front windshield + 3 classic school bus windows -->
            <path d="M37 23 H55 V43 H33 L35 28 C35.3 25 36 23 37 23 Z" fill="url(#crGlass)" stroke="#1e293b" stroke-width="1.2" />
            <rect x="61" y="23" width="22" height="20" rx="3.5" fill="url(#crGlass)" stroke="#1e293b" stroke-width="1.2" />
            <rect x="88" y="23" width="22" height="20" rx="3.5" fill="url(#crGlass)" stroke="#1e293b" stroke-width="1.2" />
            <rect x="115" y="23" width="22" height="20" rx="3.5" fill="url(#crGlass)" stroke="#1e293b" stroke-width="1.2" />

            <!-- Window shine -->
            <path d="M64 25 L69 25 L65 41 L62 41 Z" fill="rgba(255,255,255,0.48)" />
            <path d="M118 25 L123 25 L119 41 L116 41 Z" fill="rgba(255,255,255,0.48)" />

            <!-- Small STOP badge accent -->
            <polygon points="48,51 52,47 58,47 62,51 62,57 58,61 52,61 48,57" fill="#dc2626" stroke="#ffffff" stroke-width="1" />

            <!-- SCHOOL BUS text -->
            <text x="72" y="64" font-family="Segoe UI, sans-serif" font-weight="900" font-size="7.5" fill="#1e293b" letter-spacing="0.5">SCHOOL BUS</text>

            <!-- Front chunky wheel -->
            <g class="cr-wheel">
              <circle cx="42" cy="72" r="13.5" fill="#0f172a" stroke="#334155" stroke-width="2" />
              <circle cx="42" cy="72" r="6.2" fill="#e2e8f0" />
              <line x1="42" y1="65.8" x2="42" y2="78.2" stroke="#0f172a" stroke-width="2" />
              <line x1="35.8" y1="72" x2="48.2" y2="72" stroke="#0f172a" stroke-width="2" />
              <circle cx="42" cy="72" r="2.1" fill="#0f172a" />
            </g>

            <!-- Rear chunky wheel -->
            <g class="cr-wheel">
              <circle cx="118" cy="72" r="13.5" fill="#0f172a" stroke="#334155" stroke-width="2" />
              <circle cx="118" cy="72" r="6.2" fill="#e2e8f0" />
              <line x1="118" y1="65.8" x2="118" y2="78.2" stroke="#0f172a" stroke-width="2" />
              <line x1="111.8" y1="72" x2="124.2" y2="72" stroke="#0f172a" stroke-width="2" />
              <circle cx="118" cy="72" r="2.1" fill="#0f172a" />
            </g>
          </svg>
        </div>
      </div>
    </div>
    <div class="cr-bus-label">${cfg.label}</div>
    <div class="cr-bus-sub">CampusRide Live Transit</div>
  `;

  document.body.appendChild(overlay);

  let exiting = false;
  const startedAt = Date.now();
  const MIN_SHOW_MS = 950;

  function exitBusLoader() {
    if (exiting) return;
    exiting = true;
    const elapsed = Date.now() - startedAt;
    const waitMs = Math.max(0, MIN_SHOW_MS - elapsed);
    setTimeout(() => {
      overlay.classList.add('is-exiting');
      setTimeout(() => {
        overlay.style.opacity = '0';
        setTimeout(() => {
          try { overlay.remove(); } catch {}
          try { style.remove(); } catch {}
        }, 420);
      }, 420);
    }, waitMs);
  }

  window.crBusLoaderExit = exitBusLoader;

  const appEl = document.getElementById('app');
  if (appEl && typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => {
      const txt = (appEl.innerText || '').trim();
      const stillLoading = /Loading (CampusRide|Driver|Parent|Gate|Admin)/i.test(txt) && txt.length < 70;
      if (!stillLoading && appEl.children.length > 0) {
        obs.disconnect();
        exitBusLoader();
      }
    });
    obs.observe(appEl, { childList: true, subtree: true });
  }

  setTimeout(exitBusLoader, 9000);
})();
