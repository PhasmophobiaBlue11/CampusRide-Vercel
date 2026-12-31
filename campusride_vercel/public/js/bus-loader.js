/* CampusRide — Animated Road & Bus Loader (All Interfaces)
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
    staff:  { body: '#10b981', bodyDark: '#047857', stripe: '#a7f3d0', bg: '#060e0d', glow: 'rgba(16,185,129,0.22)', label: 'Loading CampusRide Gate & Staff Desk...' },
    parent: { body: '#3b82f6', bodyDark: '#1d4ed8', stripe: '#bfdbfe', bg: '#070d1b', glow: 'rgba(59,130,246,0.22)', label: 'Loading CampusRide Parent Portal...' },
    driver: { body: '#f59e0b', bodyDark: '#b45309', stripe: '#fef08a', bg: '#0e0b08', glow: 'rgba(245,158,11,0.22)', label: 'Loading CampusRide Driver Console...' },
    admin:  { body: '#8b5cf6', bodyDark: '#5b21b6', stripe: '#ddd6fe', bg: '#0b0814', glow: 'rgba(139,92,246,0.24)', label: 'Loading CampusRide Master Admin...' },
    hub:    { body: '#0ea5e9', bodyDark: '#0369a1', stripe: '#bae6fd', bg: '#070c18', glow: 'rgba(14,165,233,0.22)', label: 'Loading CampusRide...' }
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
  const dashColor = isLight ? '#f8fafc' : 'rgba(248,250,252,0.78)';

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
      max-width: 720px;
      height: 150px;
      overflow: hidden;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    /* Highway road */
    .cr-road {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 22px;
      height: 28px;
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
        ${dashColor} 34px,
        transparent 34px,
        transparent 68px
      );
      animation: crRoadStream 0.58s linear infinite;
    }
    @keyframes crRoadStream {
      from { transform: translate(-68px, -50%); }
      to   { transform: translate(0px, -50%); }
    }
    /* Bus wrapper: enters from right -> holds & bounces -> exits to left */
    .cr-bus-track {
      position: relative;
      z-index: 2;
      margin-bottom: 33px;
      transform: translateX(115vw);
      animation: crBusEnter 0.85s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    #cr-bus-loader.is-exiting .cr-bus-track {
      animation: crBusExit 0.68s cubic-bezier(0.55, 0, 0.85, 0.35) forwards;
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
      animation: crSuspension 0.42s ease-in-out infinite alternate;
    }
    @keyframes crSuspension {
      from { transform: translateY(0px); }
      to   { transform: translateY(-2.6px); }
    }
    .cr-wheel {
      transform-box: fill-box;
      transform-origin: center;
      animation: crWheelSpin 0.42s linear infinite;
    }
    @keyframes crWheelSpin {
      from { transform: rotate(0deg); }
      to   { transform: rotate(-360deg); }
    }
    .cr-headlight-beam {
      animation: crBeamGlow 1.6s ease-in-out infinite alternate;
    }
    @keyframes crBeamGlow {
      from { opacity: 0.55; }
      to   { opacity: 0.85; }
    }
    .cr-puff {
      position: absolute;
      right: -14px;
      bottom: 10px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: rgba(203, 213, 225, 0.48);
      animation: crPuffFloat 0.9s ease-out infinite;
    }
    .cr-puff.p2 { animation-delay: 0.3s; width: 8px; height: 8px; bottom: 13px; }
    .cr-puff.p3 { animation-delay: 0.6s; width: 12px; height: 12px; bottom: 8px; }
    @keyframes crPuffFloat {
      0%   { transform: translate(0, 0) scale(0.6); opacity: 0.7; }
      100% { transform: translate(38px, -18px) scale(1.65); opacity: 0; }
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
      font-size: 11px;
      font-weight: 700;
      color: ${cfg.body};
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.92;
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
          <!-- Sleek custom SVG School Bus (facing LEFT, drives Right -> Center -> Left) -->
          <svg width="206" height="86" viewBox="0 0 220 92" fill="none" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
            <defs>
              <linearGradient id="crBusBody" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${cfg.body}" />
                <stop offset="100%" stop-color="${cfg.bodyDark}" />
              </linearGradient>
              <linearGradient id="crBeam" x1="1" y1="0.5" x2="0" y2="0.5">
                <stop offset="0%" stop-color="#fef08a" stop-opacity="0.72" />
                <stop offset="100%" stop-color="#fef08a" stop-opacity="0" />
              </linearGradient>
              <linearGradient id="crGlass" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#e0f2fe" />
                <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.75" />
              </linearGradient>
            </defs>

            <!-- Headlight cone pointing LEFT -->
            <polygon class="cr-headlight-beam" points="16,52 -78,30 -78,76 16,64" fill="url(#crBeam)" />

            <!-- Ground shadow -->
            <ellipse cx="110" cy="79" rx="88" ry="6" fill="rgba(0,0,0,0.42)" />

            <!-- Roof AC unit & amber marker light -->
            <rect x="86" y="8" width="54" height="8" rx="4" fill="#cbd5e1" opacity="0.92" />
            <rect x="19" y="13" width="12" height="5" rx="2.5" fill="#fde047" />

            <!-- Main Bus Chassis -->
            <path d="M24 18 H192 C200 18 206 24 206 32 V63 C206 67 203 70 199 70 H19 C15 70 12 67 12 63 V42 C12 28 16 18 24 18 Z" fill="url(#crBusBody)" stroke="rgba(255,255,255,0.28)" stroke-width="1.5" />

            <!-- Sleek racing accent stripe -->
            <rect x="12" y="48" width="194" height="6" fill="${cfg.stripe}" opacity="0.92" />

            <!-- Front windshield (left) -->
            <path d="M22 25 H46 V43 H15 C16 32 18 25 22 25 Z" fill="url(#crGlass)" stroke="rgba(15,23,42,0.35)" stroke-width="1.2" />
            <!-- Passenger windows -->
            <rect x="54" y="25" width="28" height="18" rx="4" fill="url(#crGlass)" stroke="rgba(15,23,42,0.3)" stroke-width="1" />
            <rect x="88" y="25" width="28" height="18" rx="4" fill="url(#crGlass)" stroke="rgba(15,23,42,0.3)" stroke-width="1" />
            <rect x="122" y="25" width="28" height="18" rx="4" fill="url(#crGlass)" stroke="rgba(15,23,42,0.3)" stroke-width="1" />
            <rect x="156" y="25" width="28" height="18" rx="4" fill="url(#crGlass)" stroke="rgba(15,23,42,0.3)" stroke-width="1" />
            <!-- Boarding door strip -->
            <rect x="190" y="26" width="10" height="39" rx="2.5" fill="rgba(15,23,42,0.32)" />
            <!-- Window shine reflection -->
            <path d="M58 27 L64 27 L59 41 L55 41 Z" fill="rgba(255,255,255,0.45)" />
            <path d="M126 27 L132 27 L127 41 L123 41 Z" fill="rgba(255,255,255,0.45)" />

            <!-- Front headlight & bumper (left) -->
            <rect x="9" y="53" width="6" height="8" rx="2.5" fill="#fef08a" />
            <rect x="8" y="62" width="14" height="6" rx="2.5" fill="#0f172a" />

            <!-- Rear brake light & bumper (right) -->
            <rect x="202" y="52" width="5" height="10" rx="2" fill="#f43f5e" />
            <rect x="198" y="62" width="11" height="6" rx="2.5" fill="#0f172a" />

            <!-- Subtle CampusRide wordmark on side -->
            <text x="86" y="62.5" font-family="Segoe UI, sans-serif" font-weight="800" font-size="8.2" fill="rgba(255,255,255,0.92)" letter-spacing="0.6">CAMPUSRIDE</text>

            <!-- Front wheel (spinning spokes) -->
            <g class="cr-wheel">
              <circle cx="56" cy="70" r="14" fill="#0f172a" stroke="#334155" stroke-width="2" />
              <circle cx="56" cy="70" r="6.8" fill="#cbd5e1" />
              <line x1="56" y1="63.5" x2="56" y2="76.5" stroke="#0f172a" stroke-width="2" />
              <line x1="49.5" y1="70" x2="62.5" y2="70" stroke="#0f172a" stroke-width="2" />
              <circle cx="56" cy="70" r="2.2" fill="#0f172a" />
            </g>

            <!-- Rear wheel (spinning spokes) -->
            <g class="cr-wheel">
              <circle cx="164" cy="70" r="14" fill="#0f172a" stroke="#334155" stroke-width="2" />
              <circle cx="164" cy="70" r="6.8" fill="#cbd5e1" />
              <line x1="164" y1="63.5" x2="164" y2="76.5" stroke="#0f172a" stroke-width="2" />
              <line x1="157.5" y1="70" x2="170.5" y2="70" stroke="#0f172a" stroke-width="2" />
              <circle cx="164" cy="70" r="2.2" fill="#0f172a" />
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
  const MIN_SHOW_MS = 950; // ensures the bus cleanly enters from right before zooming off left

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

  // Watch #app: the instant the SPA renders real content (replacing initial loader), zoom the bus out left!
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

  // Failsafe so the loader never gets stuck
  setTimeout(exitBusLoader, 9000);
})();
