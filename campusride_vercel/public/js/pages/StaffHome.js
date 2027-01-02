// CampusRide — Staff Gate Coordinator Dashboard (§4.1, §8.4)
class StaffHomePage {
  static dashboardLogs = [];
  static activeFilter = 'all'; // 'all' | 'driver' | 'staff'
  static activeCategory = 'all'; // 'all' | 'entry_exit' | 'journey'

  // Device-First storage for gate staff
  static getDeviceStaffData(userId) {
    if (!userId) return null;
    try {
      const d = localStorage.getItem(`campusride_device_staff_data_${userId}`);
      return d ? JSON.parse(d) : null;
    } catch {
      return null;
    }
  }

  static saveDeviceStaffData(userId, data) {
    if (!userId || !data) return;
    try {
      localStorage.setItem(`campusride_device_staff_data_${userId}`, JSON.stringify(data));
    } catch {}
  }

  static async render(user) {
    let logs = [];
    let stats = { entry: 0, exit: 0, driver: { inside: 0, entry: 0, exit: 0 }, staff: { inside: 0, entry: 0, exit: 0 } };
    let driverCount = 0;
    let parentCount = 0;
    let staffCount = 0;

    // 1. Instant Device-First Load from phone storage
    const localData = StaffHomePage.getDeviceStaffData(user.id);
    if (localData) {
      logs = localData.logs || [];
      stats = localData.stats || stats;
      driverCount = localData.driverCount || 0;
      parentCount = localData.parentCount || 0;
      staffCount = localData.staffCount || 0;
      StaffHomePage.dashboardLogs = logs;
    }

    try {
      const today = new Date().toISOString().slice(0, 10);
      const [logsRes, dRes, pRes] = await Promise.all([
        window.api.request(`/api/logs?date=${today}&limit=30`),
        window.api.request('/api/drivers'),
        window.api.request('/api/directories/parents')
      ]);
      logs = logsRes.logs || [];
      stats = logsRes.stats || stats;
      StaffHomePage.dashboardLogs = logs;

      const allDrivers = dRes.drivers || [];
      driverCount = allDrivers.filter(d => d.type === 'van').length;
      staffCount = allDrivers.filter(d => d.type === 'staff').length;
      parentCount = (pRes.parents || []).length;

      // Save lightweight summary to device storage (avoid serializing thousands of rows on main thread)
      StaffHomePage.saveDeviceStaffData(user.id, { logs: logs.slice(0, 25), stats, driverCount, parentCount, staffCount });
    } catch {
      // Offline fallback: already loaded from phone's local storage
    }

    const driverInside = stats.driver ? (stats.driver.inside || 0) : Math.max(0, (stats.entry || 0) - (stats.exit || 0));
    const staffInside = stats.staff ? (stats.staff.inside || 0) : 0;
    const currentlyInside = driverInside + staffInside;

    if (window.CAMPUSRIDE_MOBILE_MODE) {
      return `
        <div class="space-y-3 animate-fade-in-up">
          <!-- Titanium Minimal Title Row -->
          <div class="flex items-center justify-between px-0.5 pt-1">
            <div>
              <h1 class="text-xl font-black tracking-tight text-slate-900 dark:text-white leading-none">Gate Control</h1>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">${driverInside} Vans • ${staffInside} Staff active</div>
            </div>
            <span class="cr-pill cr-pill-emerald inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>IN CAMPUS
            </span>
          </div>

          <!-- Unified Hairline Stats Bar (Concept A) -->
          <div class="cr-card tm-stat-bar grid grid-cols-3 text-center py-3.5 px-1">
            <div class="px-2">
              <div class="text-[28px] font-black leading-none tabular-nums text-slate-950 dark:text-white">${currentlyInside}</div>
              <div class="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">Inside</div>
            </div>
            <div class="px-2 tm-divider-l">
              <div class="text-[28px] font-black leading-none tabular-nums text-slate-950 dark:text-white">${stats.entry || 0}</div>
              <div class="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">Entries</div>
            </div>
            <div class="px-2 tm-divider-l">
              <div class="text-[28px] font-black leading-none tabular-nums text-slate-950 dark:text-white">${stats.exit || 0}</div>
              <div class="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">Exits</div>
            </div>
          </div>

          <!-- Sleek Stacked Titanium Action Buttons (Concept A proportions) -->
          <div class="space-y-2">
            <a href="#/entry-exit-scanner" class="tm-btn tm-btn-primary w-full no-underline">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h6"/></svg>
              <span>Scan Gate QR</span>
            </a>
            <a href="#/plate-scanner" class="tm-btn tm-btn-secondary w-full no-underline">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 12h2M11 12h2M16 12h2"/></svg>
              <span>Plate Scanner</span>
            </a>
            <a href="#/live-map" class="tm-btn tm-btn-secondary w-full no-underline">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>
              <span>Live Fleet Map</span>
            </a>
          </div>

          <!-- Compact 2x2 Secondary Tools (All Features Preserved) -->
          <div class="grid grid-cols-2 gap-2">
            <a href="#/info-scanner" class="cr-card tm-mini-tile no-underline text-inherit">
              <span class="tm-mini-icon">i</span>
              <div class="min-w-0">
                <div class="font-bold text-xs text-slate-900 dark:text-white truncate">Info Scanner</div>
                <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">Check status</div>
              </div>
            </a>

            <a href="#/directories" class="cr-card tm-mini-tile no-underline text-inherit">
              <span class="tm-mini-icon">👥</span>
              <div class="min-w-0">
                <div class="font-bold text-xs text-slate-900 dark:text-white truncate">Directory</div>
                <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">${parentCount}P • ${driverCount}D • ${staffCount}S</div>
              </div>
            </a>

            <a href="#/working-staff" class="cr-card tm-mini-tile no-underline text-inherit">
              <span class="tm-mini-icon">👔</span>
              <div class="min-w-0">
                <div class="font-bold text-xs text-slate-900 dark:text-white truncate">Working Staff</div>
                <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">Gate operators</div>
              </div>
            </a>

            <a href="#/van-register" class="cr-card p-3.5 no-underline text-inherit flex items-center gap-2.5 active:scale-[0.98] transition">
              <div class="cr-icon-badge cr-icon-amber w-10 h-10 text-lg">📋</div>
              <div class="min-w-0">
                <div class="font-black text-xs text-slate-900 dark:text-white truncate">Daily Register</div>
                <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">Full audit logs</div>
              </div>
            </a>
          </div>

          <!-- Recent Activity Feed (Zero-Scroll Mobile Cards) -->
          <div class="cr-card p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>⏱️</span><span>Recent Gate Activity</span>
              </h2>
              <a href="#/van-register" class="text-xs font-bold text-emerald-600 dark:text-emerald-400">See All →</a>
            </div>

            <div class="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold">
              <button type="button" id="dash-filter-all" class="py-1.5 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm transition">All</button>
              <button type="button" id="dash-filter-driver" class="py-1.5 rounded-lg text-slate-600 dark:text-slate-400 transition">🚌 Vans</button>
              <button type="button" id="dash-filter-staff" class="py-1.5 rounded-lg text-slate-600 dark:text-slate-400 transition">👔 Staff</button>
            </div>

            <div id="dash-recent-tbody" class="space-y-2">
              ${StaffHomePage.renderDashboardRows(logs, 'all')}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="max-w-6xl mx-auto px-4 py-6 space-y-6 animate-fade-in-up">
        <!-- Glass Flagship Gate Command Hero (Bright Default + Midnight Glass Dark Mode) -->
        <div class="cr-glass-hero p-5 sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-200/70 dark:border-white/10 relative">
            <div class="flex items-center gap-2.5">
              <span class="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>
              <h2 class="text-sm sm:text-base font-black text-slate-900 dark:text-white uppercase tracking-wider">Gate Activity Today</h2>
            </div>
            <div class="flex items-center gap-2">
              <span class="cr-pill cr-pill-amber">🚌 ${driverInside} Vans inside</span>
              <span class="cr-pill cr-pill-emerald">👔 ${staffInside} Staff inside</span>
            </div>
          </div>
          <!-- Unified Hairline Stats Bar (Concept A Desktop) -->
          <div class="grid grid-cols-3 text-center py-2">
            <div class="px-4">
              <div class="text-4xl font-black tabular-nums text-slate-950 dark:text-white leading-none">${currentlyInside}</div>
              <div class="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1.5">Inside</div>
            </div>
            <div class="px-4 tm-divider-l">
              <div class="text-4xl font-black tabular-nums text-slate-950 dark:text-white leading-none">${stats.entry || 0}</div>
              <div class="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1.5">Entries</div>
            </div>
            <div class="px-4 tm-divider-l">
              <div class="text-4xl font-black tabular-nums text-slate-950 dark:text-white leading-none">${stats.exit || 0}</div>
              <div class="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1.5">Exits</div>
            </div>
          </div>
        </div>

        <!-- Primary 3-Button Action Strip (Concept A Exact Proportions) -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a href="#/entry-exit-scanner" class="tm-btn tm-btn-primary no-underline">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h6"/></svg>
            <span>Scan Gate QR</span>
          </a>
          <a href="#/plate-scanner" class="tm-btn tm-btn-secondary no-underline">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 12h2M11 12h2M16 12h2"/></svg>
            <span>Plate Scanner</span>
          </a>
          <a href="#/live-map" class="tm-btn tm-btn-secondary no-underline">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>
            <span>Live Fleet Map</span>
          </a>
        </div>

        <!-- Compact Campus Directory Row (All Features Preserved) -->
        <a href="#/directories" class="cr-card px-5 py-4 no-underline text-inherit transition flex items-center justify-between gap-4">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="tm-mini-icon shrink-0">👥</span>
            <div class="min-w-0">
              <div class="font-bold text-sm text-slate-900 dark:text-white">Campus Directory</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">Parents (${parentCount}) • Drivers (${driverCount}) • Staff (${staffCount})</div>
            </div>
          </div>
          <span class="tm-btn tm-btn-secondary tm-btn-sm shrink-0">Open →</span>
        </a>

        <!-- Compact Feature Tool Grid (All Features Preserved) -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <a href="#/entry-exit-scanner" class="cr-card p-4 no-underline text-inherit transition flex items-center gap-3">
            <span class="tm-mini-icon shrink-0">📷</span>
            <div class="min-w-0">
              <div class="font-bold text-xs text-slate-900 dark:text-white truncate">Pass Scanner</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">QR entry & exit</div>
            </div>
          </a>

          <a href="#/plate-scanner" class="cr-card p-4 no-underline text-inherit transition flex items-center gap-3">
            <span class="tm-mini-icon shrink-0">🚘</span>
            <div class="min-w-0">
              <div class="font-bold text-xs text-slate-900 dark:text-white truncate">Plate Scanner</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">Vans & visitors</div>
            </div>
          </a>

          <a href="#/info-scanner" class="cr-card p-4 no-underline text-inherit transition flex items-center gap-3">
            <span class="tm-mini-icon shrink-0">i</span>
            <div class="min-w-0">
              <div class="font-bold text-xs text-slate-900 dark:text-white truncate">Info QR Scanner</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">Check van status</div>
            </div>
          </a>

          <a href="#/live-map" class="cr-card p-4 no-underline text-inherit transition flex items-center gap-3">
            <span class="tm-mini-icon shrink-0">🗺️</span>
            <div class="min-w-0">
              <div class="font-bold text-xs text-slate-900 dark:text-white truncate">Live Fleet Map</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">Live GPS tracking</div>
          </a>

          <a href="#/van-register" class="cr-card p-5 sm:p-6 no-underline text-inherit group transition flex flex-col justify-between">
            <div>
              <div class="cr-icon-badge cr-icon-purple w-14 h-14 text-2xl mb-4">
                📋
              </div>
              <h3 class="font-black text-base sm:text-lg text-slate-900 dark:text-white mb-1.5">Daily Log Register</h3>
              <p class="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">Separated audit logs for Drivers & Staff (Entry/Exit and Journeys).</p>
            </div>
            <div class="mt-4 text-xs font-extrabold text-purple-600 dark:text-purple-400">View Logs →</div>
          </a>
        </div>

        <!-- Recent Activity Stream with Entity Filter Tabs -->
        <div class="cr-card p-4 sm:p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div class="flex items-center gap-2">
              <span class="text-xl">⏱️</span>
              <h2 class="font-bold text-base text-slate-900 dark:text-white">Recent Activity Stream</h2>
            </div>

            <!-- Quick Filter Tabs on Dashboard -->
            <div class="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold">
              <button type="button" id="dash-filter-all" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm transition">
                All
              </button>
              <button type="button" id="dash-filter-driver" class="px-2.5 py-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 transition">
                🚌 Drivers
              </button>
              <button type="button" id="dash-filter-staff" class="px-2.5 py-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 transition">
                👔 Staff
              </button>
              <button type="button" id="dash-filter-visitor" class="px-2.5 py-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 transition">
                🚗 Visitors
              </button>
            </div>

            <a href="#/van-register" class="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
              View Complete Register →
            </a>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
                  <th class="py-2.5 px-2">Time</th>
                  <th class="py-2.5 px-2">Entity</th>
                  <th class="py-2.5 px-2">Name</th>
                  <th class="py-2.5 px-2">Event</th>
                  <th class="py-2.5 px-2">Gate / Operator</th>
                </tr>
              </thead>
              <tbody id="dash-recent-tbody" class="divide-y divide-slate-100 dark:divide-slate-800">
                ${StaffHomePage.renderDashboardRows(logs, 'all')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  static renderDashboardRows(logs, filter) {
    let filtered = logs;
    if (filter === 'driver') {
      filtered = logs.filter(l => l.entity_type === 'van' || (l.entity_type !== 'visitor' && l.driver_label && !l.driver_label.startsWith('Staff')));
    } else if (filter === 'staff') {
      filtered = logs.filter(l => l.entity_type === 'staff' || (l.driver_label && l.driver_label.startsWith('Staff')));
    } else if (filter === 'visitor') {
      filtered = logs.filter(l => l.entity_type === 'visitor' || (l.driver_id && String(l.driver_id).startsWith('visitor_')));
    }

    if (!filtered || filtered.length === 0) {
      if (window.CAMPUSRIDE_MOBILE_MODE) {
        return `<div class="py-8 text-center text-slate-400 text-xs">No activity logged yet today.</div>`;
      }
      return `<tr><td colspan="5" class="py-8 text-center text-slate-400">No activity logged yet today.</td></tr>`;
    }

    return filtered.slice(0, 10).map(l => {
      const isStaff = l.entity_type === 'staff' || (l.driver_label && l.driver_label.startsWith('Staff'));
      let badgeClass = 'cr-badge-pending';
      let badgeLabel = l.event_type.toUpperCase();

      if (l.event_type === 'entry') {
        badgeClass = 'cr-badge-approved';
        badgeLabel = '🟢 ENTRY';
      } else if (l.event_type === 'exit') {
        badgeClass = 'cr-badge-rejected';
        badgeLabel = '🟣 EXIT';
      } else if (l.event_type === 'journey_start') {
        badgeClass = 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300';
        badgeLabel = '🚀 JOURNEY START';
      } else if (l.event_type === 'journey_end') {
        badgeClass = 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300';
        badgeLabel = '🏁 JOURNEY END';
      }

      const timeStr = new Date(l.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      if (window.CAMPUSRIDE_MOBILE_MODE) {
        return `
          <div class="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="cr-badge ${badgeClass} text-[10px]">${badgeLabel}</span>
              <span class="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">${timeStr}</span>
            </div>
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-sm text-slate-900 dark:text-white truncate">${l.driver_name || (isStaff ? 'Staff Member' : 'Driver')}</div>
                <div class="text-[11px] text-slate-500 truncate">${l.scanned_by || 'Gate Staff'}</div>
              </div>
              <span class="px-2 py-0.5 rounded-md font-mono font-bold text-[10px] shrink-0 ${isStaff ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'}">
                ${l.driver_label || (isStaff ? 'Staff' : 'Vehicle')}
              </span>
            </div>
          </div>
        `;
      }

      return `
        <tr class="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition">
          <td class="py-3 px-2 font-mono font-medium text-slate-600 dark:text-slate-300">
            ${new Date(l.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </td>
          <td class="py-3 px-2">
            <span class="px-2 py-0.5 rounded-md font-mono font-bold text-xs ${isStaff ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'}">
              ${l.driver_label || (isStaff ? 'Staff' : 'Vehicle')}
            </span>
          </td>
          <td class="py-3 px-2 font-bold text-slate-900 dark:text-white">
            ${l.driver_name || (isStaff ? 'Staff Member' : 'Driver')}
          </td>
          <td class="py-3 px-2">
            <span class="cr-badge ${badgeClass} text-[10px]">
              ${badgeLabel}
            </span>
          </td>
          <td class="py-3 px-2 text-slate-500">${l.scanned_by || 'Gate Staff'}</td>
        </tr>
      `;
    }).join('');
  }

  static attachEvents() {
    // Pre-warm Vercel Python ANPR container in background (0 MB phone RAM!) so the VERY FIRST scan is instant
    setTimeout(() => {
      try { fetch('/api/anpr-py').catch(() => {}); } catch {}
    }, 300);
    const btnAll = document.getElementById('dash-filter-all');
    const btnDriver = document.getElementById('dash-filter-driver');
    const btnStaff = document.getElementById('dash-filter-staff');
    const btnVisitor = document.getElementById('dash-filter-visitor');
    const tbody = document.getElementById('dash-recent-tbody');

    const updateBtns = (active) => {
      const clsBase = window.CAMPUSRIDE_MOBILE_MODE ? 'py-1.5 rounded-lg' : 'px-2.5 py-1 rounded-lg';
      [btnAll, btnDriver, btnStaff, btnVisitor].forEach(b => {
        if (b) b.className = `${clsBase} text-slate-600 dark:text-slate-400 hover:text-slate-900 transition`;
      });
      if (active) active.className = `${clsBase} bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm transition font-bold`;
    };

    if (btnAll) {
      btnAll.onclick = () => {
        updateBtns(btnAll);
        if (tbody) tbody.innerHTML = StaffHomePage.renderDashboardRows(StaffHomePage.dashboardLogs, 'all');
      };
    }

    if (btnDriver) {
      btnDriver.onclick = () => {
        updateBtns(btnDriver);
        if (tbody) tbody.innerHTML = StaffHomePage.renderDashboardRows(StaffHomePage.dashboardLogs, 'driver');
      };
    }

    if (btnStaff) {
      btnStaff.onclick = () => {
        updateBtns(btnStaff);
        if (tbody) tbody.innerHTML = StaffHomePage.renderDashboardRows(StaffHomePage.dashboardLogs, 'staff');
      };
    }

    if (btnVisitor) {
      btnVisitor.onclick = () => {
        updateBtns(btnVisitor);
        if (tbody) tbody.innerHTML = StaffHomePage.renderDashboardRows(StaffHomePage.dashboardLogs, 'visitor');
      };
    }
  }
}

window.StaffHomePage = StaffHomePage;
