(function (global) {
  const S = global.PulseStorage;
  const AI = global.PulseAI;
  const C = global.PulseCharts;

  let state = S.loadState();
  let activeTab = 'dashboard';
  let isPaused = false;
  let currentApp = 'VS Code';
  let currentIsWebsite = false;
  let currentTitle = 'VS Code — PulseFlow School';
  let pythonConnected = false;

  let coachInsight = null;
  let coachLoading = false;
  let searchQuery = '';
  let showAllApps = false;

  // History state
  let histPreset = '7';
  let histStart = S.shiftDate(S.toLocalDateStr(), -6);
  let histEnd = S.toLocalDateStr();
  let selectedDate = S.toLocalDateStr();
  let historyReport = null;
  let reportLoading = false;

  // Focus Timer state
  const PRESETS = [
    { id: 'pomodoro', label: 'Pomodoro', work: 25, brk: 5 },
    { id: 'deep', label: 'Hluboká práce', work: 50, brk: 10 },
    { id: 'sprint', label: 'Rychlý sprint', work: 15, brk: 3 },
    { id: 'ultra', label: 'Maraton', work: 90, brk: 15 },
  ];
  let focusPreset = PRESETS[0];
  let focusMode = 'work';
  let focusRunning = false;
  let focusSecLeft = PRESETS[0].work * 60;

  // Flow Guard & Limit alerts
  let switchesWindow = [];
  let flowGuardAlert = null;
  let limitAlert = null;
  let warned80 = new Set();
  let warned100 = new Set();
  let snoozedLimits = new Map();
  let flowGuardSnoozedUntil = 0;

  function applyTheme() {
    document.documentElement.classList.toggle('dark', state.settings.theme === 'dark');
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = state.settings.theme === 'dark' ? '☀️' : '🌙';
  }

  function updateSidebarStatus() {
    const dot = document.getElementById('status-dot');
    const lbl = document.getElementById('status-label');
    const appEl = document.getElementById('status-app');
    const catEl = document.getElementById('status-cat');
    const pauseBtn = document.getElementById('pause-toggle');
    const currentCat = S.getCategoryForApp(state, currentApp).category;

    if (dot) dot.className = `dot ${isPaused ? 'dot-paused' : 'dot-active'}`;
    if (lbl) lbl.textContent = isPaused ? 'Pozastaveno' : pythonConnected ? 'Python Agent' : 'Manuální režim';
    if (appEl) appEl.textContent = S.normalizeAppName(currentApp);
    if (catEl) catEl.textContent = currentCat;
    if (pauseBtn) pauseBtn.textContent = isPaused ? 'Obnovit' : 'Pauza';

    // Update Reactive PulseFlow Aura & pulsing dot
    const now = Date.now();
    switchesWindow = switchesWindow.filter((t) => now - t <= 180000);
    const isWarn =
      !isPaused &&
      (switchesWindow.length > 10 ||
        currentCat === 'Hry' ||
        currentCat === 'Zábava / Videa' ||
        currentCat === 'Sociální sítě');

    const aura = document.getElementById('aura-glow');
    if (aura) {
      aura.className = `aura-glow ${isPaused ? 'aura-paused' : isWarn ? 'aura-warn' : 'aura-focus'}`;
    }
    const brandDot = document.getElementById('brand-pulse-dot');
    if (brandDot) {
      brandDot.className = `pulse-dot-mini ${isPaused ? 'paused' : isWarn ? 'warn' : ''}`;
    }

    // Update Focus Score & Streak
    const fs = S.computeFocusScore(state, switchesWindow.length);
    const scoreEl = document.getElementById('focus-score-val');
    const streakEl = document.getElementById('focus-streak-val');
    if (scoreEl) scoreEl.textContent = String(fs.score);
    if (streakEl) {
      const dLabel = fs.streak === 1 ? 'den' : fs.streak >= 2 && fs.streak <= 4 ? 'dny' : 'dnů';
      streakEl.textContent = `🔥 ${fs.streak} ${dLabel}`;
    }

    const badge = document.getElementById('sidebar-focus-badge');
    if (badge) {
      if (focusRunning) {
        const m = String(Math.floor(focusSecLeft / 60)).padStart(2, '0');
        const s = String(focusSecLeft % 60).padStart(2, '0');
        badge.textContent = `${m}:${s}`;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }
  }

  function checkLimits(appName, cat) {
    const todayActs = S.getDayActivities(state);
    const now = Date.now();
    for (const rule of state.limits) {
      if (!rule.enabled) continue;
      const matches =
        (rule.target_type === 'app' && rule.target_name.toLowerCase() === appName.toLowerCase()) ||
        (rule.target_type === 'category' && rule.target_name === cat);
      if (!matches) continue;

      const usedSec =
        rule.target_type === 'app'
          ? (todayActs.find((a) => a.appName.toLowerCase() === rule.target_name.toLowerCase()) || {}).durationSeconds || 0
          : todayActs.filter((a) => a.category === rule.target_name).reduce((s, a) => s + a.durationSeconds, 0);

      const ratio = usedSec / (rule.daily_limit_minutes * 60);
      const usedMin = Math.round(usedSec / 60);
      if (ratio >= 1 && now >= (snoozedLimits.get(rule.id) || 0) && !warned100.has(rule.id)) {
        warned100.add(rule.id);
        limitAlert = { id: rule.id, name: rule.target_name, level: '100', usedMin, limitMin: rule.daily_limit_minutes };
        renderAlerts();
      } else if (ratio >= 0.8 && ratio < 1 && !warned80.has(rule.id)) {
        warned80.add(rule.id);
        limitAlert = { id: rule.id, name: rule.target_name, level: '80', usedMin, limitMin: rule.daily_limit_minutes };
        renderAlerts();
      }
    }
  }

  function renderAlerts() {
    const stack = document.getElementById('alert-stack');
    if (!stack) return;
    let html = '';
    if (limitAlert) {
      html += `
        <div class="alert-banner ${limitAlert.level === '100' ? 'critical' : ''}">
          <div><strong>${limitAlert.level === '100' ? 'Limit dosažen:' : 'Blížíte se k limitu:'} ${limitAlert.name}</strong> (${limitAlert.usedMin} / ${limitAlert.limitMin} min)</div>
          <div style="display:flex;gap:8px;">
            ${limitAlert.level === '100' ? `<button class="btn-secondary" id="snooze-limit-btn">Připomenout za 15 min</button>` : ''}
            <button class="btn-secondary" id="dismiss-limit-btn">✕</button>
          </div>
        </div>
      `;
    }
    if (flowGuardAlert) {
      html += `
        <div class="alert-banner">
          <div><strong>Flow Guard:</strong> ${flowGuardAlert.message}</div>
          <div style="display:flex;gap:8px;">
            <button class="btn-secondary" id="snooze-fg-btn">Odložit o 15 min</button>
            <button class="btn-primary" id="lock-fg-btn">Zamknout na 25 min</button>
            <button class="btn-secondary" id="dismiss-fg-btn">✕</button>
          </div>
        </div>
      `;
    }
    stack.innerHTML = html;

    const sBtn = document.getElementById('snooze-limit-btn');
    if (sBtn) sBtn.onclick = () => { snoozedLimits.set(limitAlert.id, Date.now() + 900000); warned100.delete(limitAlert.id); limitAlert = null; renderAlerts(); };
    const dBtn = document.getElementById('dismiss-limit-btn');
    if (dBtn) dBtn.onclick = () => { limitAlert = null; renderAlerts(); };
    const sFg = document.getElementById('snooze-fg-btn');
    if (sFg) sFg.onclick = () => { flowGuardSnoozedUntil = Date.now() + 900000; flowGuardAlert = null; renderAlerts(); };
    const lFg = document.getElementById('lock-fg-btn');
    if (lFg) lFg.onclick = () => { flowGuardSnoozedUntil = Date.now() + 1500000; flowGuardAlert = null; startFocus(25, 'work'); renderAlerts(); };
    const dFg = document.getElementById('dismiss-fg-btn');
    if (dFg) dFg.onclick = () => { flowGuardAlert = null; renderAlerts(); };
  }

  function startFocus(minutes, mode = 'work') {
    focusMode = mode;
    focusSecLeft = minutes * 60;
    focusRunning = true;
    switchTab('focus');
  }

  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    renderCurrentTab();
  }

  function renderDashboard(root) {
    const acts = S.getDayActivities(state);
    const breakdown = S.getCategoryBreakdown(state);
    const totalSec = acts.reduce((s, a) => s + a.durationSeconds, 0);
    const prodSec = (breakdown.find((b) => b.category === 'Práce / Studium') || {}).durationSeconds || 0;
    const prodPct = totalSec > 0 ? Math.round((prodSec / totalSec) * 100) : 0;
    const activeLimits = state.limits.filter((l) => l.enabled).length;
    const now = Date.now();
    switchesWindow = switchesWindow.filter((t) => now - t <= 180000);

    const filtered = acts.filter((a) => a.appName.toLowerCase().includes(searchQuery.toLowerCase()));
    const shown = showAllApps ? filtered : filtered.slice(0, 7);
    const maxSec = filtered[0] ? filtered[0].durationSeconds : 1;

    const privacyText = !state.settings.geminiApiKey
      ? '🔒 100% lokálně (offline)'
      : state.settings.privacyHideWindowTitles
        ? '🔒 Anonymizováno lokálně'
        : '⚠️ Kontext oken povolen';

    const coachStatus = coachLoading ? 'Načítání…' : coachInsight?.mode === 'ai' ? 'Aktivní AI' : 'Offline pravidla';

    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="kicker">${new Date().toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h2>Dnešní přehled</h2>
          <p class="subtitle">Živé statistiky aktivity (Zero-Node školní režim v prohlížeči)</p>
        </div>
        <div class="badge">${privacyText}</div>
      </div>

      <div class="grid-4">
        <div class="glass-card hoverable"><div class="top-strip strip-cyan"></div>
          <div class="kpi-label">Celkový čas dnes</div>
          <div class="kpi-value">${C.formatDuration(totalSec)}</div>
          <div class="kpi-sub">${acts.length} sledovaných položek</div>
        </div>
        <div class="glass-card hoverable"><div class="top-strip strip-emerald"></div>
          <div class="kpi-label">Produktivní čas</div>
          <div class="kpi-value">${prodPct} %</div>
          <div class="kpi-sub">${C.formatDurationCompact(prodSec)} práce / studia</div>
        </div>
        <div class="glass-card hoverable"><div class="top-strip strip-amber"></div>
          <div class="kpi-label">Frekvence přepínání</div>
          <div class="kpi-value">${switchesWindow.length}× / 3 min</div>
          <div class="kpi-sub">${switchesWindow.length > 15 ? 'Vysoká roztěkanost' : 'Stabilní soustředění'}</div>
        </div>
        <div class="glass-card hoverable"><div class="top-strip strip-blue"></div>
          <div class="kpi-label">Aktivní limity</div>
          <div class="kpi-value">${activeLimits}</div>
          <div class="kpi-sub">Flow Guard aktivní</div>
        </div>
      </div>

      <div class="glass-card" style="padding:16px 20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="font-size:14px;font-weight:700;">Časová osa dne</h3>
          <span style="font-size:11px;color:var(--text-muted);">Modrá = Práce • Oranžová = Zábava • Fialová = Ostatní</span>
        </div>
        <div id="timeline-box"></div>
      </div>

      <div class="grid-2-3">
        <div class="glass-card">
          <h3 style="font-size:15px;font-weight:700;margin-bottom:14px;">Rozdělení podle kategorií</h3>
          <div id="donut-box"></div>
          <div style="margin-top:12px;display:flex;flex-direction:column;gap:6px;">
            ${breakdown.map((b) => {
              const pct = totalSec > 0 ? Math.round((b.durationSeconds / totalSec) * 100) : 0;
              return `<div style="display:flex;justify-content:space-between;font-size:12px;">
                <span><span style="display:inline-block;width:9px;height:9px;border-radius:99px;background:${C.CATEGORY_COLORS[b.category]};margin-right:6px;"></span>${b.category}</span>
                <span style="color:var(--text-muted);font-weight:600;">${C.formatDurationCompact(b.durationSeconds)} (${pct} %)</span>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="glass-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
            <h3 style="font-size:15px;font-weight:700;">Nejčastější aplikace a weby dnes</h3>
            <div style="display:flex;gap:8px;align-items:center;">
              <input id="dash-search" class="input-field" style="width:140px;padding:5px 10px;font-size:12px;" placeholder="Filtrovat…" value="${searchQuery}" />
              ${filtered.length > 7 ? `<button id="dash-show-all" class="btn-secondary" style="padding:5px 10px;">${showAllApps ? 'Méně' : `Vše (${filtered.length})`}</button>` : ''}
            </div>
          </div>

          <div style="max-height:330px;overflow-y:auto;">
            ${shown.length === 0 ? '<div style="padding:36px;text-align:center;color:var(--text-muted);font-size:13px;">Zatím žádná data.</div>' : shown.map((a) => {
              const w = Math.max(4, Math.round((a.durationSeconds / maxSec) * 100));
              const icon = /^(nová karta|new tab)$/i.test(a.appName) ? '🧩' : a.isWebsite ? '🌐' : '💻';
              return `
                <div class="app-row">
                  <div class="app-row-top">
                    <div class="app-row-left">
                      <span>${icon}</span>
                      <span class="app-name">${a.appName}</span>
                      <span class="badge" style="color:${C.CATEGORY_COLORS[a.category]};border-color:${C.CATEGORY_COLORS[a.category]}44;">${a.category}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <div class="hover-actions">
                        <select class="input-field quick-cat-sel" data-app="${a.appName}" style="padding:2px 6px;font-size:11px;">
                          ${S.CATEGORIES.map((c) => `<option value="${c}" ${c === a.category ? 'selected' : ''}>${c}</option>`).join('')}
                        </select>
                        <button class="btn-secondary quick-ai-btn" data-app="${a.appName}" data-title="${a.windowTitle}" title="Navrhnout kategorii" style="padding:2px 7px;font-size:11px;">🪄</button>
                        <button class="btn-secondary quick-lim-btn" data-app="${a.appName}" title="Nastavit limit 30 min" style="padding:2px 7px;font-size:11px;">🛡️</button>
                      </div>
                      <span style="font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;">${C.formatDuration(a.durationSeconds)}</span>
                    </div>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${w}%;background:${C.CATEGORY_COLORS[a.category]};"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="glass-card coach-card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;">
              <h3 style="font-size:16px;font-weight:700;">✨ Chytrý kouč produktivity</h3>
              <span class="badge">${coachStatus}</span>
            </div>
            <p class="subtitle">Vyhodnocení produktivity, přepínání oken a limitů s konkrétním doporučením</p>
          </div>
          <button id="coach-gen-btn" class="btn-primary">${coachLoading ? 'Vyhodnocuji…' : 'Vygenerovat shrnutí dne'}</button>
        </div>

        <div class="coach-box">
          <span>${coachInsight ? coachInsight.summary : 'Klikněte na tlačítko výše pro analýzu dnešního dne a doporučení dalšího kroku.'}</span>
          ${coachInsight && coachInsight.actionType !== 'none' ? `<button id="coach-action-btn" class="btn-primary">${coachInsight.actionLabel}</button>` : ''}
        </div>
      </div>
    `;

    C.renderDonut(document.getElementById('donut-box'), breakdown, totalSec);
    C.renderTimelineStrip(document.getElementById('timeline-box'), S.getTodayTimeline(state));

    const searchInput = document.getElementById('dash-search');
    if (searchInput) searchInput.oninput = (e) => { searchQuery = e.target.value; renderDashboard(root); };
    const showAllBtn = document.getElementById('dash-show-all');
    if (showAllBtn) showAllBtn.onclick = () => { showAllApps = !showAllApps; renderDashboard(root); };

    root.querySelectorAll('.quick-cat-sel').forEach((sel) => {
      sel.onchange = (e) => {
        S.setCategoryForApp(state, sel.dataset.app, e.target.value, 'manual');
        renderDashboard(root);
      };
    });

    root.querySelectorAll('.quick-ai-btn').forEach((btn) => {
      btn.onclick = async () => {
        const res = await AI.categorizeWithContext({
          appName: btn.dataset.app,
          windowTitle: btn.dataset.title || '',
          knownCategories: state.appCategories,
          apiKey: state.settings.geminiApiKey,
          hideWindowTitles: state.settings.privacyHideWindowTitles,
        });
        S.setCategoryForApp(state, btn.dataset.app, res.category, res.source);
        renderDashboard(root);
      };
    });

    root.querySelectorAll('.quick-lim-btn').forEach((btn) => {
      btn.onclick = () => {
        const app = btn.dataset.app;
        const ex = state.limits.find((l) => l.target_type === 'app' && l.target_name.toLowerCase() === app.toLowerCase());
        if (ex) ex.daily_limit_minutes = 30;
        else state.limits.push({ id: Date.now(), target_type: 'app', target_name: app, daily_limit_minutes: 30, enabled: 1 });
        S.saveState(state);
        renderDashboard(root);
      };
    });

    document.getElementById('coach-gen-btn').onclick = async () => {
      coachLoading = true;
      renderDashboard(root);
      coachInsight = await AI.generateCoachInsight({
        activities: acts,
        breakdown,
        limits: state.limits.map((l) => ({ ...l, usedSecondsToday: 0 })),
        switchesLast3Min: switchesWindow.length,
        apiKey: state.settings.geminiApiKey,
      });
      coachLoading = false;
      renderDashboard(root);
    };

    const actBtn = document.getElementById('coach-action-btn');
    if (actBtn) {
      actBtn.onclick = () => {
        if (coachInsight.actionType === 'start_focus') startFocus(25, 'work');
        else if (coachInsight.actionType === 'take_break') startFocus(5, 'break');
        else if (coachInsight.actionType === 'set_limit') switchTab('limits');
      };
    }
  }

  function renderFocus(root) {
    const total = (focusMode === 'work' ? focusPreset.work : focusPreset.brk) * 60;
    const mins = String(Math.floor(focusSecLeft / 60)).padStart(2, '0');
    const secs = String(focusSecLeft % 60).padStart(2, '0');
    const r = 104;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - (total - focusSecLeft) / total);

    root.innerHTML = `
      <div>
        <div class="kicker">Pomodoro Studio</div>
        <h2>Režim soustředění</h2>
        <p class="subtitle">Časovač hluboké práce pro maximální výkon</p>
      </div>
      <div class="grid-2-3" style="grid-template-columns:2fr 1fr;">
        <div class="glass-card" style="text-align:center;padding:32px;">
          <div style="display:inline-flex;gap:6px;padding:4px;border-radius:12px;background:var(--card-inner);border:1px solid var(--border);">
            <button id="f-mode-work" class="${focusMode === 'work' ? 'btn-primary' : 'btn-secondary'}">🔥 Soustředění</button>
            <button id="f-mode-brk" class="${focusMode === 'break' ? 'btn-primary' : 'btn-secondary'}">☕ Přestávka</button>
          </div>
          <div class="focus-ring-wrap">
            <svg width="240" height="240" viewBox="0 0 240 240" style="transform:rotate(-90deg);">
              <circle cx="120" cy="120" r="${r}" fill="none" stroke="rgba(148,163,184,0.2)" stroke-width="12" />
              <circle cx="120" cy="120" r="${r}" fill="none" stroke="${focusMode === 'work' ? '#0ea5e9' : '#10b981'}"
                stroke-width="12" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${offset}" />
            </svg>
            <div class="focus-time">
              <div class="focus-time-digits">${mins}:${secs}</div>
              <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.1em;">
                ${focusRunning ? 'Běží' : 'Připraveno'}
              </div>
            </div>
          </div>
          <div style="display:flex;justify-content:center;gap:10px;">
            <button id="f-toggle" class="btn-primary">${focusRunning ? '⏸ Pozastavit' : '▶ Spustit'}</button>
            <button id="f-reset" class="btn-secondary">↺ Reset</button>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:16px;">
          <div class="glass-card"><div class="top-strip strip-blue"></div>
            <div class="kpi-label">Dokončené bloky dnes</div>
            <div class="kpi-value" style="color:#38bdf8;">${state.completedFocusSessions || 0}</div>
          </div>
          <div class="glass-card" style="display:flex;flex-direction:column;gap:8px;">
            <h3 style="font-size:14px;font-weight:700;margin-bottom:4px;">Přednastavené režimy</h3>
            ${PRESETS.map((p) => `<button class="btn-secondary f-preset" data-id="${p.id}" style="justify-content:space-between;${focusPreset.id === p.id ? 'border-color:#38bdf8;' : ''}">
              <span>${p.label}</span><span style="color:var(--text-muted);">${p.work} / ${p.brk} min</span>
            </button>`).join('')}
          </div>
        </div>
      </div>
    `;

    document.getElementById('f-mode-work').onclick = () => { focusRunning = false; focusMode = 'work'; focusSecLeft = focusPreset.work * 60; renderFocus(root); };
    document.getElementById('f-mode-brk').onclick = () => { focusRunning = false; focusMode = 'break'; focusSecLeft = focusPreset.brk * 60; renderFocus(root); };
    document.getElementById('f-toggle').onclick = () => { focusRunning = !focusRunning; updateSidebarStatus(); renderFocus(root); };
    document.getElementById('f-reset').onclick = () => { focusRunning = false; focusSecLeft = (focusMode === 'work' ? focusPreset.work : focusPreset.brk) * 60; updateSidebarStatus(); renderFocus(root); };
    root.querySelectorAll('.f-preset').forEach((b) => {
      b.onclick = () => {
        focusPreset = PRESETS.find((x) => x.id === b.dataset.id) || PRESETS[0];
        focusRunning = false;
        focusMode = 'work';
        focusSecLeft = focusPreset.work * 60;
        renderFocus(root);
      };
    });
  }

  function renderLimits(root) {
    const todayActs = S.getDayActivities(state);
    root.innerHTML = `
      <div>
        <div class="kicker">Ochrana času</div>
        <h2>Limity a pravidla</h2>
        <p class="subtitle">Denní limity pro aplikace, weby nebo celé kategorie</p>
      </div>
      <form id="limit-form" class="glass-card" style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;">
        <div><label style="display:block;font-size:11px;color:var(--text-muted);margin-bottom:4px;">Typ</label>
          <select id="lim-type" class="input-field"><option value="app">Aplikace / Web</option><option value="category">Kategorie</option></select>
        </div>
        <div style="flex:1;min-width:180px;"><label style="display:block;font-size:11px;color:var(--text-muted);margin-bottom:4px;">Cíl</label>
          <input id="lim-name" class="input-field" style="width:100%;" placeholder="např. YouTube, Hry…" required />
        </div>
        <div><label style="display:block;font-size:11px;color:var(--text-muted);margin-bottom:4px;">Limit (min)</label>
          <input id="lim-min" type="number" min="1" max="1440" value="45" class="input-field" style="width:90px;" />
        </div>
        <button type="submit" class="btn-primary">+ Uložit</button>
      </form>
      <div style="display:flex;flex-direction:column;gap:12px;">
        ${state.limits.map((l) => {
          const used = l.target_type === 'app'
            ? (todayActs.find((a) => a.appName.toLowerCase() === l.target_name.toLowerCase()) || {}).durationSeconds || 0
            : todayActs.filter((a) => a.category === l.target_name).reduce((s, a) => s + a.durationSeconds, 0);
          const pct = Math.min(100, Math.round((used / (l.daily_limit_minutes * 60)) * 100));
          const col = pct >= 100 ? '#ef4444' : pct >= 80 ? '#f59e0b' : '#10b981';
          return `<div class="glass-card" style="opacity:${l.enabled ? 1 : 0.5};">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <div><strong>${l.target_name}</strong> <span class="badge">${l.target_type === 'app' ? 'Aplikace' : 'Kategorie'}</span></div>
              <div style="display:flex;align-items:center;gap:8px;font-size:12px;">
                <span>${C.formatDurationCompact(used)} / ${l.daily_limit_minutes} min (${pct} %)</span>
                <button class="btn-secondary lim-tog" data-id="${l.id}">${l.enabled ? 'Aktivní' : 'Vypnuto'}</button>
                <button class="btn-secondary lim-del" data-id="${l.id}">🗑️</button>
              </div>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${col};"></div></div>
          </div>`;
        }).join('')}
      </div>
    `;

    document.getElementById('limit-form').onsubmit = (e) => {
      e.preventDefault();
      const t = document.getElementById('lim-type').value;
      const n = document.getElementById('lim-name').value.trim();
      const m = Number(document.getElementById('lim-min').value) || 30;
      if (!n) return;
      const ex = state.limits.find((x) => x.target_type === t && x.target_name.toLowerCase() === n.toLowerCase());
      if (ex) ex.daily_limit_minutes = m;
      else state.limits.push({ id: Date.now(), target_type: t, target_name: n, daily_limit_minutes: m, enabled: 1 });
      S.saveState(state);
      renderLimits(root);
    };
    root.querySelectorAll('.lim-tog').forEach((b) => {
      b.onclick = () => {
        const r = state.limits.find((x) => String(x.id) === b.dataset.id);
        if (r) { r.enabled = r.enabled ? 0 : 1; S.saveState(state); renderLimits(root); }
      };
    });
    root.querySelectorAll('.lim-del').forEach((b) => {
      b.onclick = () => {
        state.limits = state.limits.filter((x) => String(x.id) !== b.dataset.id);
        S.saveState(state);
        renderLimits(root);
      };
    });
  }

  function renderHistory(root) {
    const todayStr = S.toLocalDateStr();
    const rangeHist = S.getHistoryRange(state, histStart, histEnd);
    const hmData = S.getHistoryRange(state, S.shiftDate(todayStr, -34), todayStr);
    const dayActs = S.getDayActivities(state, selectedDate);
    const totalAll = rangeHist.reduce((s, d) => s + d.totalSeconds, 0);
    const totalProd = rangeHist.reduce((s, d) => s + d.productiveSeconds, 0);
    const totalUnprod = rangeHist.reduce((s, d) => s + d.unproductiveSeconds, 0);
    const maxHm = Math.max(1800, ...hmData.map((d) => d.totalSeconds));

    root.innerHTML = `
      <div class="page-header">
        <div>
          <div class="kicker">Analytika</div>
          <h2>Historie a statistiky</h2>
          <p class="subtitle">Libovolné období, mapa aktivity a AI report</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${['7', '14', '30'].map((d) => `<button class="${histPreset === d ? 'btn-primary' : 'btn-secondary'} h-preset" data-d="${d}">${d} dní</button>`).join('')}
          <button id="h-ai-btn" class="btn-primary">${reportLoading ? 'Generuji…' : '✨ Shrnout den/týden pomocí AI'}</button>
        </div>
      </div>

      ${historyReport ? `
        <div class="glass-card coach-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong>✨ AI shrnutí období</strong>
            <span class="badge">${historyReport.mode === 'ai' ? 'Aktivní AI' : 'Offline analýza'}</span>
          </div>
          <p style="font-size:13px;margin-bottom:12px;">${historyReport.summary}</p>
          <div class="grid-3">
            <div class="glass-card" style="padding:12px;"><div style="font-size:11px;color:var(--text-muted);">Hlavní žrout času</div><strong style="font-size:13px;color:#fb7185;">${historyReport.topTimeWaster}</strong></div>
            <div class="glass-card" style="padding:12px;"><div style="font-size:11px;color:var(--text-muted);">Nejlepší blok</div><strong style="font-size:13px;color:#34d399;">${historyReport.bestFocusBlock}</strong></div>
            <div class="glass-card" style="padding:12px;"><div style="font-size:11px;color:var(--text-muted);">1 tip na zítra</div><strong style="font-size:13px;color:#38bdf8;">${historyReport.tipForTomorrow}</strong></div>
          </div>
        </div>
      ` : ''}

      <div class="grid-3">
        <div class="glass-card"><div class="kpi-label">Celkem za období</div><div class="kpi-value">${C.formatDurationCompact(totalAll)}</div></div>
        <div class="glass-card"><div class="kpi-label">Produktivní čas</div><div class="kpi-value" style="color:#6366f1;">${C.formatDurationCompact(totalProd)}</div></div>
        <div class="glass-card"><div class="kpi-label">Neproduktivní čas</div><div class="kpi-value" style="color:#f43f5e;">${C.formatDurationCompact(totalUnprod)}</div></div>
      </div>

      <div class="glass-card">
        <h3 style="font-size:15px;font-weight:700;margin-bottom:8px;">Denní rozložení v minutách</h3>
        <div id="bar-box"></div>
      </div>

      <div class="glass-card">
        <h3 style="font-size:14px;font-weight:700;margin-bottom:10px;">Mapa aktivity za 35 dní</h3>
        <div class="heatmap-grid">
          ${hmData.map((d) => {
            const ratio = d.totalSeconds / maxHm;
            const bg = d.totalSeconds === 0 ? 'rgba(148,163,184,0.18)' : ratio > 0.65 ? '#2563eb' : ratio > 0.3 ? 'rgba(37,99,235,0.65)' : 'rgba(37,99,235,0.35)';
            return `<button class="heatmap-cell ${d.date === selectedDate ? 'selected' : ''}" data-date="${d.date}" title="${d.date}: ${C.formatDurationCompact(d.totalSeconds)}" style="background:${bg};"></button>`;
          }).join('')}
        </div>
      </div>

      <div class="glass-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="font-size:15px;font-weight:700;">Detail dne: ${selectedDate}</h3>
          <input id="day-picker" type="date" class="input-field" value="${selectedDate}" max="${todayStr}" />
        </div>
        ${dayActs.length === 0 ? '<div style="color:var(--text-muted);font-size:13px;">Pro toto datum nejsou záznamy.</div>' : dayActs.map((a) => `
          <div style="display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid var(--border);">
            <span>${a.appName} <span class="badge">${a.category}</span></span>
            <strong>${C.formatDuration(a.durationSeconds)}</strong>
          </div>
        `).join('')}
      </div>
    `;

    C.renderBarChart(document.getElementById('bar-box'), rangeHist, (dt) => { selectedDate = dt; renderHistory(root); });
    root.querySelectorAll('.h-preset').forEach((b) => {
      b.onclick = () => {
        histPreset = b.dataset.d;
        histEnd = todayStr;
        histStart = S.shiftDate(todayStr, -(Number(histPreset) - 1));
        renderHistory(root);
      };
    });
    root.querySelectorAll('.heatmap-cell').forEach((c) => { c.onclick = () => { selectedDate = c.dataset.date; renderHistory(root); }; });
    document.getElementById('day-picker').onchange = (e) => { if (e.target.value) { selectedDate = e.target.value; renderHistory(root); } };
    document.getElementById('h-ai-btn').onclick = async () => {
      reportLoading = true;
      renderHistory(root);
      historyReport = await AI.generateHistoryReport({ history: rangeHist, dayActivities: dayActs, selectedDate, apiKey: state.settings.geminiApiKey });
      reportLoading = false;
      renderHistory(root);
    };
  }

  function renderSettings(root) {
    root.innerHTML = `
      <div>
        <div class="kicker">Konfigurace & Přenos dat</div>
        <h2>Nastavení (Školní režim)</h2>
        <p class="subtitle">LocalStorage úložiště, Export/Import JSON pro přenos mezi domovem a školou, AI a soukromí</p>
      </div>

      <form id="set-form" class="glass-card" style="display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <strong>🔒 Skrýt citlivé názvy oken před AI (anonymizace)</strong>
            <div class="subtitle">Do AI posílá jen doménu/aplikaci, ne celý titulek okna</div>
          </div>
          <input id="s-anon" type="checkbox" ${state.settings.privacyHideWindowTitles ? 'checked' : ''} />
        </div>
        <div>
          <label style="display:block;font-size:13px;font-weight:600;margin-bottom:4px;">Volitelný Gemini API klíč (uložen jen v prohlížeči)</label>
          <input id="s-key" type="password" class="input-field" style="width:100%;max-width:420px;" value="${state.settings.geminiApiKey || ''}" placeholder="AIzaSy... (volitelné)" />
        </div>
        <div><button type="submit" class="btn-primary">💾 Uložit nastavení</button></div>
      </form>

      <div class="glass-card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
        <strong style="width:100%;font-size:15px;">Přenos dat mezi domovem a školou (JSON)</strong>
        <button id="exp-json-btn" class="btn-primary">⬇ Exportovat JSON</button>
        <label class="btn-secondary" style="cursor:pointer;">
          ⬆ Importovat JSON
          <input id="imp-json-input" type="file" accept=".json" class="hidden" />
        </label>
        <button id="demo-btn" class="btn-secondary">✨ Načíst ukázková data (14 dní)</button>
        <span id="set-msg" style="font-size:12px;color:#34d399;"></span>
      </div>

      <div class="glass-card">
        <h3 style="font-size:15px;font-weight:700;margin-bottom:10px;">Ruční úprava kategorií</h3>
        <div style="max-height:280px;overflow-y:auto;">
          ${state.appCategories.map((c) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);">
              <span style="font-size:13px;font-weight:600;">${c.appName}</span>
              <select class="input-field set-cat-sel" data-app="${c.appName}">
                ${S.CATEGORIES.map((cat) => `<option value="${cat}" ${cat === c.category ? 'selected' : ''}>${cat}</option>`).join('')}
              </select>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    document.getElementById('set-form').onsubmit = (e) => {
      e.preventDefault();
      state.settings.privacyHideWindowTitles = document.getElementById('s-anon').checked;
      state.settings.geminiApiKey = document.getElementById('s-key').value.trim();
      S.saveState(state);
      document.getElementById('set-msg').textContent = 'Uloženo!';
    };

    document.getElementById('exp-json-btn').onclick = () => {
      const blob = new Blob([S.exportAllJson(state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pulseflow-backup-${S.toLocalDateStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };

    document.getElementById('imp-json-input').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const count = S.importAllJson(state, String(reader.result));
        document.getElementById('set-msg').textContent = `Importováno ${count} záznamů!`;
        renderSettings(root);
      };
      reader.readAsText(file);
    };

    document.getElementById('demo-btn').onclick = () => {
      S.seedDemoData(state, true);
      document.getElementById('set-msg').textContent = 'Ukázková data načtena!';
    };

    root.querySelectorAll('.set-cat-sel').forEach((sel) => {
      sel.onchange = (e) => S.setCategoryForApp(state, sel.dataset.app, e.target.value, 'manual');
    });
  }

  function renderCurrentTab() {
    const root = document.getElementById('view-root');
    if (!root) return;
    if (activeTab === 'dashboard') renderDashboard(root);
    else if (activeTab === 'focus') renderFocus(root);
    else if (activeTab === 'limits') renderLimits(root);
    else if (activeTab === 'history') renderHistory(root);
    else if (activeTab === 'settings') renderSettings(root);
  }

  // Polling: optional Python tracker on 127.0.0.1:8765 + manual tracking tick every 3s
  setInterval(async () => {
    if (!isPaused) {
      try {
        const res = await fetch('http://127.0.0.1:8765/active-window', { signal: AbortSignal.timeout(900) });
        if (res.ok) {
          const info = await res.json();
          if (info && info.appName) {
            pythonConnected = true;
            if (info.appName !== currentApp) switchesWindow.push(Date.now());
            currentApp = info.appName;
            currentIsWebsite = Boolean(info.isWebsite);
            currentTitle = info.windowTitle || '';
          }
        }
      } catch {
        pythonConnected = false;
      }

      const catEntry = S.getCategoryForApp(state, currentApp);
      S.recordActivity(state, currentApp, currentIsWebsite, 3, currentTitle);
      checkLimits(currentApp, catEntry.category);

      const now = Date.now();
      switchesWindow = switchesWindow.filter((t) => now - t <= 180000);
      if (state.settings.distractionAlerts && switchesWindow.length > 15 && now > flowGuardSnoozedUntil) {
        flowGuardAlert = { message: `Přepnuli jste okno ${switchesWindow.length}× za poslední 3 minuty.` };
        renderAlerts();
      }
    }
    updateSidebarStatus();
    if (activeTab === 'dashboard' && !document.activeElement?.closest('#view-root')) {
      renderDashboard(document.getElementById('view-root'));
    }
  }, 3000);

  // Focus Timer 1s tick
  setInterval(() => {
    if (!focusRunning) return;
    focusSecLeft--;
    if (focusSecLeft <= 0) {
      focusRunning = false;
      if (focusMode === 'work') {
        state.completedFocusSessions = (state.completedFocusSessions || 0) + 1;
        S.saveState(state);
        focusMode = 'break';
        focusSecLeft = focusPreset.brk * 60;
      } else {
        focusMode = 'work';
        focusSecLeft = focusPreset.work * 60;
      }
    }
    updateSidebarStatus();
    if (activeTab === 'focus') renderFocus(document.getElementById('view-root'));
  }, 1000);

  // Wire sidebar events
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    updateSidebarStatus();
    renderCurrentTab();

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });

    document.getElementById('theme-toggle').onclick = () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      S.saveState(state);
      applyTheme();
    };

    document.getElementById('pause-toggle').onclick = () => {
      isPaused = !isPaused;
      updateSidebarStatus();
    };

    document.getElementById('manual-app-btn').onclick = () => {
      const inp = document.getElementById('manual-app-input');
      const val = inp.value.trim();
      if (!val) return;
      if (val !== currentApp) switchesWindow.push(Date.now());
      currentApp = val;
      currentIsWebsite = /\.(cz|com|org|io|dev)$/i.test(val) || /youtube|github|google|instagram/i.test(val);
      inp.value = '';
      isPaused = false;
      updateSidebarStatus();
      renderCurrentTab();
    };
  });
})(window);
