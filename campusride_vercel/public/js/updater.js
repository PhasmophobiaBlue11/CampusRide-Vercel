/* CampusRide — Minimal In-App Auto-Updater
 * - Only shows the Update Pop-up AFTER the user is logged in and past any 4-digit PIN screen.
 * - Minimal UI: "New update available" with "Later" and "Update" buttons.
 * - Clicking "Update" shows a smooth installing animation, clears old SW caches,
 *   activates the new Service Worker, saves the new version, and reloads cleanly.
 * - Clicking "Later" asks again on next open and sends a gentle reminder notification
 *   when the app goes to background until updated.
 */
(function () {
  if (window.__crUpdaterLoaded) return;
  window.__crUpdaterLoaded = true;

  const INSTALLED_KEY = 'campusride_installed_version';
  const PENDING_KEY = 'campusride_update_pending_version';
  const NOTIF_TS_KEY = 'campusride_update_last_notif_ts';
  const MIN_NOTIF_GAP_MS = 30 * 60 * 1000;

  let latestManifest = null;
  let modalOpen = false;
  let dismissedThisView = false;

  function isLoggedInAndUnlocked() {
    try {
      // Only show Update Pop-up on an actual authenticated dashboard (sticky header is rendered)
      if (!document.querySelector('header.cr-header')) return false;
      if (!window.currentUser || !window.currentUser.id) return false;
      if (
        document.getElementById('login-form') ||
        document.getElementById('pin-login-form') ||
        document.getElementById('reset-pin-form') ||
        document.getElementById('language-gate-modal')
      ) {
        return false;
      }
      const hash = (window.location.hash || '').toLowerCase();
      if (hash.includes('/register') || hash.includes('/forgot') || hash.includes('/login')) return false;
      return true;
    } catch {
      return false;
    }
  }

  function getRoleAccent() {
    const r = (document.documentElement.getAttribute('data-role') || window.CAMPUSRIDE_LOCKED_ROLE || '').toLowerCase();
    if (r === 'staff')  return { c1: '#10b981', c2: '#0d9488', glow: 'rgba(16,185,129,0.45)', border: 'rgba(52,211,153,0.55)' };
    if (r === 'driver') return { c1: '#f59e0b', c2: '#ea580c', glow: 'rgba(245,158,11,0.45)', border: 'rgba(251,191,36,0.55)' };
    if (r === 'admin')  return { c1: '#7c3aed', c2: '#4f46e5', glow: 'rgba(139,92,246,0.45)', border: 'rgba(167,139,250,0.55)' };
    return { c1: '#2563eb', c2: '#0ea5e9', glow: 'rgba(59,130,246,0.45)', border: 'rgba(96,165,250,0.55)' };
  }

  function sendUpdateNotification() {
    try {
      const now = Date.now();
      const last = Number(localStorage.getItem(NOTIF_TS_KEY) || 0);
      if (now - last < MIN_NOTIF_GAP_MS) return;

      const title = 'New update available';
      const body = 'Open CampusRide to update.';

      if (window.CampusRideAndroid && typeof window.CampusRideAndroid.showNotification === 'function') {
        localStorage.setItem(NOTIF_TS_KEY, String(now));
        window.CampusRideAndroid.showNotification(title, body, 'campusride-update');
        return;
      }
      if (typeof window.showDesktopToastNotification === 'function') {
        localStorage.setItem(NOTIF_TS_KEY, String(now));
        window.showDesktopToastNotification(title, body, 'campusride-update');
        return;
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        localStorage.setItem(NOTIF_TS_KEY, String(now));
        if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
          navigator.serviceWorker.ready.then((reg) => {
            reg.showNotification(title, {
              body,
              icon: '/assets/icon-192.png',
              tag: 'campusride-update',
              renotify: true
            });
          }).catch(() => {});
        } else {
          new Notification(title, { body, icon: '/assets/icon-192.png', tag: 'campusride-update' });
        }
      }
    } catch {}
  }

  async function applyUpdate(manifest, statusEl, barEl, pctEl) {
    const setStep = async (pct, text) => {
      if (barEl) barEl.style.width = pct + '%';
      if (pctEl) pctEl.textContent = pct + '%';
      if (statusEl) statusEl.textContent = text;
      await new Promise((r) => setTimeout(r, 320));
    };

    try {
      await setStep(20, 'Preparing update...');
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
      }
      await setStep(55, 'Installing update...');

      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          try { await reg.update(); } catch {}
          if (reg.waiting) {
            try { reg.waiting.postMessage({ type: 'APPLY_UPDATE' }); } catch {}
          }
        }
        await setStep(80, 'Finalizing...');
        await Promise.all(regs.map((reg) => reg.unregister().catch(() => {})));
      } else {
        await setStep(80, 'Finalizing...');
      }

      try {
        localStorage.setItem(INSTALLED_KEY, String(manifest.version));
        localStorage.removeItem(PENDING_KEY);
        localStorage.removeItem(NOTIF_TS_KEY);
      } catch {}

      await setStep(100, 'Done! Reloading...');
      await new Promise((r) => setTimeout(r, 350));

      const url = new URL(window.location.href);
      url.searchParams.set('u', String(manifest.version));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  }

  function showUpdateModal(manifest) {
    if (modalOpen || document.getElementById('cr-update-overlay')) return;
    if (!isLoggedInAndUnlocked()) return;

    modalOpen = true;
    const acc = getRoleAccent();
    const isDark = document.documentElement.classList.contains('dark');
    const cardBg = isDark ? 'rgba(13, 18, 32, 0.97)' : 'rgba(255, 255, 255, 0.98)';
    const textMain = isDark ? '#f8fafc' : '#0f172a';
    const textSub = isDark ? '#cbd5e1' : '#475569';

    const overlay = document.createElement('div');
    overlay.id = 'cr-update-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(2,6,23,0.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:18px;font-family:"Plus Jakarta Sans","Inter","Segoe UI",sans-serif;';

    overlay.innerHTML = `
      <div style="width:100%;max-width:340px;background:${cardBg};color:${textMain};border:1.5px solid ${acc.border};border-radius:22px;padding:24px 22px 20px;box-shadow:0 24px 58px -14px rgba(0,0,0,0.75),0 0 32px -12px ${acc.glow};position:relative;overflow:hidden;text-align:center;">
        <div style="position:absolute;top:0;left:0;right:0;height:3px;border-radius:22px 22px 0 0;background:linear-gradient(90deg,${acc.c1},${acc.c2});"></div>

        <!-- Step 1: Minimal Prompt -->
        <div id="cr-upd-prompt">
          <div style="font-size:32px;margin-bottom:8px;">🚀</div>
          <div style="font-size:18px;font-weight:900;margin-bottom:18px;letter-spacing:-0.01em;">New update available</div>
          <div style="display:flex;gap:10px;">
            <button type="button" id="cr-upd-later-btn" style="flex:1;padding:11px 14px;border-radius:12px;border:1.5px solid ${isDark ? 'rgba(148,163,184,0.3)' : '#cbd5e1'};background:transparent;color:${textMain};font-weight:800;font-size:13px;cursor:pointer;">
              Later
            </button>
            <button type="button" id="cr-upd-now-btn" style="flex:1.4;padding:11px 16px;border-radius:12px;border:none;background:linear-gradient(135deg,${acc.c1},${acc.c2});color:#fff;font-weight:900;font-size:13.5px;cursor:pointer;box-shadow:0 10px 24px -6px ${acc.glow};">
              Update
            </button>
          </div>
        </div>

        <!-- Step 2: Installing Animation -->
        <div id="cr-upd-progress" style="display:none;padding:8px 0 4px;">
          <div style="width:48px;height:48px;margin:0 auto 12px;border-radius:50%;border:4px solid rgba(148,163,184,0.22);border-top-color:${acc.c1};animation:crUpdSpin 0.85s linear infinite;"></div>
          <div id="cr-upd-status" style="font-size:13px;font-weight:700;color:${textSub};margin-bottom:12px;">Updating...</div>
          <div style="height:9px;border-radius:999px;background:rgba(148,163,184,0.22);overflow:hidden;">
            <div id="cr-upd-bar" style="height:100%;width:10%;border-radius:999px;background:linear-gradient(90deg,${acc.c1},${acc.c2});transition:width 0.3s ease;"></div>
          </div>
          <div id="cr-upd-pct" style="font-size:11px;font-weight:800;color:${acc.c1};margin-top:7px;">10%</div>
        </div>
      </div>
      <style>@keyframes crUpdSpin { to { transform: rotate(360deg); } }</style>
    `;

    document.body.appendChild(overlay);

    const laterBtn = document.getElementById('cr-upd-later-btn');
    const nowBtn = document.getElementById('cr-upd-now-btn');

    if (laterBtn) {
      laterBtn.onclick = () => {
        dismissedThisView = true;
        modalOpen = false;
        try { localStorage.setItem(PENDING_KEY, String(manifest.version)); } catch {}
        overlay.remove();
        sendUpdateNotification();
      };
    }

    if (nowBtn) {
      nowBtn.onclick = () => {
        const promptEl = document.getElementById('cr-upd-prompt');
        const progEl = document.getElementById('cr-upd-progress');
        if (promptEl) promptEl.style.display = 'none';
        if (progEl) progEl.style.display = 'block';
        applyUpdate(
          manifest,
          document.getElementById('cr-upd-status'),
          document.getElementById('cr-upd-bar'),
          document.getElementById('cr-upd-pct')
        );
      };
    }
  }

  async function checkForUpdate(forceShowIfPending = false) {
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const manifest = await res.json();
      if (!manifest || !manifest.version) return;
      latestManifest = manifest;

      const installed = localStorage.getItem(INSTALLED_KEY);
      if (!installed) {
        localStorage.setItem(INSTALLED_KEY, String(manifest.version));
        localStorage.removeItem(PENDING_KEY);
        return;
      }

      if (String(installed) !== String(manifest.version)) {
        localStorage.setItem(PENDING_KEY, String(manifest.version));
        if (isLoggedInAndUnlocked() && (!dismissedThisView || forceShowIfPending)) {
          dismissedThisView = false;
          showUpdateModal(manifest);
        }
      } else {
        localStorage.removeItem(PENDING_KEY);
      }
    } catch {}
  }

  // Wait until user finishes login / PIN unlock before showing the Update Pop-up
  const watchUnlock = setInterval(() => {
    if (latestManifest && localStorage.getItem(PENDING_KEY) && isLoggedInAndUnlocked() && !dismissedThisView && !modalOpen) {
      showUpdateModal(latestManifest);
    }
  }, 1500);

  setTimeout(() => checkForUpdate(false), 2200);
  setInterval(() => checkForUpdate(false), 60 * 1000);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (latestManifest && localStorage.getItem(PENDING_KEY)) {
        sendUpdateNotification();
      }
    } else {
      checkForUpdate(true);
    }
  });

  window.CampusRideUpdater = {
    check: () => checkForUpdate(true),
    getInstalledVersion: () => localStorage.getItem(INSTALLED_KEY) || '',
    getLatestManifest: () => latestManifest,
    _stop: () => clearInterval(watchUnlock)
  };
})();
