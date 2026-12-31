/* CampusRide — Seamless In-App Auto-Updater
 * Checks /version.json (always network, no-store).
 * - Shows a sleek role-tinted Update Popup whenever a newer version is live.
 * - Clicking "Update Now" runs a smooth installing animation, clears all old SW caches,
 *   saves the new version, and reloads the fresh app — zero APK/EXE reinstall needed!
 * - Clicking "Later" keeps nagging on next open AND sends a gentle reminder notification
 *   when the app goes to background/closes until the user updates.
 */
(function () {
  if (window.__crUpdaterLoaded) return;
  window.__crUpdaterLoaded = true;

  const INSTALLED_KEY = 'campusride_installed_version';
  const PENDING_KEY = 'campusride_update_pending_version';
  const NOTIF_TS_KEY = 'campusride_update_last_notif_ts';
  const MIN_NOTIF_GAP_MS = 30 * 60 * 1000; // max 1 background reminder every 30 min

  let latestManifest = null;
  let modalOpen = false;
  let dismissedThisView = false;

  function getRoleAccent() {
    const r = (document.documentElement.getAttribute('data-role') || window.CAMPUSRIDE_LOCKED_ROLE || '').toLowerCase();
    if (r === 'staff')  return { c1: '#10b981', c2: '#0d9488', glow: 'rgba(16,185,129,0.45)', border: 'rgba(52,211,153,0.55)' };
    if (r === 'driver') return { c1: '#f59e0b', c2: '#ea580c', glow: 'rgba(245,158,11,0.45)', border: 'rgba(251,191,36,0.55)' };
    if (r === 'admin')  return { c1: '#7c3aed', c2: '#4f46e5', glow: 'rgba(139,92,246,0.45)', border: 'rgba(167,139,250,0.55)' };
    return { c1: '#2563eb', c2: '#0ea5e9', glow: 'rgba(59,130,246,0.45)', border: 'rgba(96,165,250,0.55)' };
  }

  function sendUpdateNotification(manifest) {
    try {
      const now = Date.now();
      const last = Number(localStorage.getItem(NOTIF_TS_KEY) || 0);
      if (now - last < MIN_NOTIF_GAP_MS) return;

      const title = `🚀 Update Ready (v${manifest.version})`;
      const body = 'Open CampusRide and tap "Update Now" to get the latest features & design — no reinstall needed.';

      // 1. Android APK native notification bridge
      if (window.CampusRideAndroid && typeof window.CampusRideAndroid.showNotification === 'function') {
        localStorage.setItem(NOTIF_TS_KEY, String(now));
        window.CampusRideAndroid.showNotification(title, body, 'campusride-update');
        return;
      }

      // 2. Desktop tray or browser notification (only if permission granted)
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
      await new Promise((r) => setTimeout(r, 340));
    };

    try {
      await setStep(18, 'Connecting to CampusRide servers...');
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
      }
      await setStep(48, 'Downloading latest features & design...');

      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
        await setStep(74, 'Applying update cleanly...');
        await Promise.all(regs.map((reg) => reg.unregister().catch(() => {})));
      } else {
        await setStep(74, 'Applying update cleanly...');
      }

      try {
        localStorage.setItem(INSTALLED_KEY, String(manifest.version));
        localStorage.removeItem(PENDING_KEY);
        localStorage.removeItem(NOTIF_TS_KEY);
      } catch {}

      await setStep(100, 'Update installed! Reloading CampusRide...');
      await new Promise((r) => setTimeout(r, 420));

      const url = new URL(window.location.href);
      url.searchParams.set('u', String(manifest.version));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  }

  function showUpdateModal(manifest) {
    if (modalOpen || document.getElementById('cr-update-overlay')) return;
    modalOpen = true;
    const acc = getRoleAccent();
    const isDark = document.documentElement.classList.contains('dark');
    const cardBg = isDark ? 'rgba(13, 18, 32, 0.96)' : 'rgba(255, 255, 255, 0.98)';
    const textMain = isDark ? '#f8fafc' : '#0f172a';
    const textSub = isDark ? '#cbd5e1' : '#475569';
    const notesHtml = Array.isArray(manifest.notes) && manifest.notes.length
      ? manifest.notes.map((n) => `<li style="margin-bottom:5px;">${String(n).replace(/</g, '&lt;')}</li>`).join('')
      : '<li>Latest improvements, speed boosts &amp; bug fixes.</li>';

    const overlay = document.createElement('div');
    overlay.id = 'cr-update-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(2,6,23,0.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:18px;font-family:"Plus Jakarta Sans","Inter","Segoe UI",sans-serif;';

    overlay.innerHTML = `
      <div style="width:100%;max-width:420px;background:${cardBg};color:${textMain};border:1.5px solid ${acc.border};border-radius:24px;padding:24px;box-shadow:0 26px 64px -14px rgba(0,0,0,0.75),0 0 36px -12px ${acc.glow};position:relative;overflow:hidden;">
        <div style="position:absolute;top:0;left:0;right:0;height:4px;background:linear-gradient(90deg,${acc.c1},${acc.c2});"></div>

        <!-- Step 1: Prompt -->
        <div id="cr-upd-prompt">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
            <div style="width:48px;height:48px;border-radius:15px;background:linear-gradient(135deg,${acc.c1},${acc.c2});display:flex;align-items:center;justify-content:center;font-size:24px;color:#fff;flex-shrink:0;box-shadow:0 10px 22px -6px ${acc.glow};">🚀</div>
            <div>
              <div style="font-size:10.5px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:${acc.c1};">New Update Available</div>
              <div style="font-size:18px;font-weight:900;line-height:1.2;">${String(manifest.title || 'CampusRide Update Ready').replace(/</g, '&lt;')}</div>
              <div style="font-size:11px;color:${textSub};font-weight:700;">Version ${String(manifest.version).replace(/</g, '&lt;')} • No reinstall needed</div>
            </div>
          </div>

          <ul style="margin:0 0 18px 18px;padding:0;font-size:12.5px;color:${textSub};line-height:1.45;">
            ${notesHtml}
          </ul>

          <div style="display:flex;gap:10px;">
            <button type="button" id="cr-upd-later-btn" style="flex:1;padding:11px 14px;border-radius:13px;border:1.5px solid ${isDark ? 'rgba(148,163,184,0.3)' : '#cbd5e1'};background:transparent;color:${textMain};font-weight:800;font-size:13px;cursor:pointer;">
              Later
            </button>
            <button type="button" id="cr-upd-now-btn" style="flex:1.6;padding:11px 16px;border-radius:13px;border:none;background:linear-gradient(135deg,${acc.c1},${acc.c2});color:#fff;font-weight:900;font-size:13.5px;cursor:pointer;box-shadow:0 10px 24px -6px ${acc.glow};">
              Update Now →
            </button>
          </div>
        </div>

        <!-- Step 2: Installing Animation -->
        <div id="cr-upd-progress" style="display:none;text-align:center;padding:10px 0 6px;">
          <div style="width:54px;height:54px;margin:0 auto 14px;border-radius:50%;border:4px solid rgba(148,163,184,0.22);border-top-color:${acc.c1};animation:crUpdSpin 0.85s linear infinite;"></div>
          <div style="font-size:17px;font-weight:900;margin-bottom:4px;">Updating CampusRide...</div>
          <div id="cr-upd-status" style="font-size:12.5px;color:${textSub};margin-bottom:14px;">Preparing update...</div>
          <div style="height:10px;border-radius:999px;background:rgba(148,163,184,0.22);overflow:hidden;">
            <div id="cr-upd-bar" style="height:100%;width:8%;border-radius:999px;background:linear-gradient(90deg,${acc.c1},${acc.c2});transition:width 0.32s ease;"></div>
          </div>
          <div id="cr-upd-pct" style="font-size:11px;font-weight:800;color:${acc.c1};margin-top:8px;">8%</div>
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
        sendUpdateNotification(manifest);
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
        // First time on this version tracker: record current baseline cleanly
        localStorage.setItem(INSTALLED_KEY, String(manifest.version));
        localStorage.removeItem(PENDING_KEY);
        return;
      }

      if (String(installed) !== String(manifest.version)) {
        localStorage.setItem(PENDING_KEY, String(manifest.version));
        if (!dismissedThisView || forceShowIfPending) {
          dismissedThisView = false;
          showUpdateModal(manifest);
        }
      } else {
        localStorage.removeItem(PENDING_KEY);
      }
    } catch {}
  }

  // Run check shortly after load (so startup intro plays smoothly first)
  const startCheck = () => setTimeout(() => checkForUpdate(false), 1800);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startCheck, { once: true });
  } else {
    startCheck();
  }

  // Re-check periodically while open
  setInterval(() => checkForUpdate(false), 60 * 1000);

  // When user leaves/closes app with a pending update, send reminder notification.
  // When user returns, nag with the popup again until updated!
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (latestManifest && localStorage.getItem(PENDING_KEY)) {
        sendUpdateNotification(latestManifest);
      }
    } else {
      checkForUpdate(true);
    }
  });

  window.CampusRideUpdater = {
    check: () => checkForUpdate(true),
    getInstalledVersion: () => localStorage.getItem(INSTALLED_KEY) || '',
    getLatestManifest: () => latestManifest
  };
})();
