(function (global) {
  const STORAGE_KEY = 'pulseflow_school_v1';
  const CATEGORIES = [
    'Práce / Studium',
    'Hry',
    'Zábava / Videa',
    'Sociální sítě',
    'Komunikace',
    'Ostatní',
  ];

  function toLocalDateStr(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function shiftDate(dateStr, deltaDays) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + deltaDays);
    return toLocalDateStr(d);
  }

  function normalizeAppName(name) {
    let cleaned = String(name || '').replace(/\uFFFD/g, '').trim();
    if (/^nov.?(\s+)karta$/i.test(cleaned) || /^new\s+tab$/i.test(cleaned)) {
      return 'Nová karta';
    }
    return cleaned || 'Neznámá aplikace';
  }

  function defaultState() {
    return {
      version: 1,
      activities: [], // { date, app_name, raw_app, window_title, is_website, duration_seconds, updated_at }
      timelineSegments: [], // { date, startTs, endTs, appName, category }
      appCategories: [
        { appName: 'VS Code', category: 'Práce / Studium', source: 'local' },
        { appName: 'GitHub', category: 'Práce / Studium', source: 'local' },
        { appName: 'YouTube', category: 'Zábava / Videa', source: 'local' },
        { appName: 'Discord', category: 'Komunikace', source: 'local' },
        { appName: 'Steam', category: 'Hry', source: 'local' },
      ],
      limits: [
        { id: 1, target_type: 'app', target_name: 'YouTube', daily_limit_minutes: 45, enabled: 1 },
        { id: 2, target_type: 'category', target_name: 'Hry', daily_limit_minutes: 90, enabled: 1 },
      ],
      settings: {
        geminiApiKey: '',
        privacyHideWindowTitles: true,
        afkTimeoutMinutes: 5,
        theme: 'dark',
        distractionAlerts: true,
      },
      aiSummaries: {},
      completedFocusSessions: 0,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = defaultState();
        seedDemoData(fresh, false);
        saveState(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed);
    } catch {
      return defaultState();
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function seedDemoData(targetState, persist = true) {
    const today = toLocalDateStr();
    const sampleApps = [
      { app_name: 'VS Code', is_website: 0, baseMin: 95 },
      { app_name: 'GitHub', is_website: 1, baseMin: 42 },
      { app_name: 'YouTube', is_website: 1, baseMin: 34 },
      { app_name: 'Discord', is_website: 0, baseMin: 22 },
      { app_name: 'Figma', is_website: 1, baseMin: 28 },
      { app_name: 'Steam', is_website: 0, baseMin: 18 },
    ];

    const existingKeys = new Set(targetState.activities.map((a) => `${a.date}::${a.app_name}`));
    for (let offset = 0; offset < 14; offset++) {
      const dateStr = shiftDate(today, -offset);
      for (const app of sampleApps) {
        if (existingKeys.has(`${dateStr}::${app.app_name}`)) continue;
        const factor = offset === 0 ? 1 : 0.6 + ((offset * 37) % 70) / 100;
        targetState.activities.push({
          date: dateStr,
          app_name: app.app_name,
          raw_app: app.app_name,
          window_title: `${app.app_name} — ukázková relace`,
          is_website: app.is_website,
          duration_seconds: Math.round(app.baseMin * 60 * factor),
          updated_at: Date.now(),
        });
      }
    }
    if (!Array.isArray(targetState.timelineSegments)) targetState.timelineSegments = [];
    if (!targetState.timelineSegments.some((s) => s.date === today)) {
      const base = new Date();
      base.setHours(8, 30, 0, 0);
      const demoBlocks = [
        { appName: 'VS Code', category: 'Práce / Studium', mins: 55 },
        { appName: 'YouTube', category: 'Zábava / Videa', mins: 18 },
        { appName: 'GitHub', category: 'Práce / Studium', mins: 40 },
        { appName: 'Discord', category: 'Komunikace', mins: 15 },
        { appName: 'Figma', category: 'Práce / Studium', mins: 32 },
        { appName: 'Steam', category: 'Hry', mins: 20 },
      ];
      let cursor = base.getTime();
      for (const blk of demoBlocks) {
        const end = cursor + blk.mins * 60000;
        targetState.timelineSegments.push({
          date: today,
          startTs: cursor,
          endTs: end,
          appName: blk.appName,
          category: blk.category,
        });
        cursor = end + 120000;
      }
    }
    if (persist) saveState(targetState);
    return targetState;
  }

  function getCategoryForApp(state, appName) {
    const found = state.appCategories.find((c) => c.appName.toLowerCase() === appName.toLowerCase());
    return found ? found : { appName, category: 'Ostatní', source: 'local' };
  }

  function setCategoryForApp(state, appName, category, source = 'manual') {
    const idx = state.appCategories.findIndex((c) => c.appName.toLowerCase() === appName.toLowerCase());
    if (idx >= 0) {
      state.appCategories[idx] = { appName, category, source };
    } else {
      state.appCategories.push({ appName, category, source });
    }
    saveState(state);
  }

  function recordActivity(state, appName, isWebsite, seconds, windowTitle = '') {
    const cleanName = normalizeAppName(appName);
    const date = toLocalDateStr();
    const now = Date.now();
    const existing = state.activities.find(
      (a) => a.date === date && a.app_name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      existing.duration_seconds += seconds;
      existing.window_title = windowTitle || existing.window_title;
      existing.updated_at = now;
    } else {
      state.activities.push({
        date,
        app_name: cleanName,
        raw_app: cleanName,
        window_title: windowTitle,
        is_website: isWebsite ? 1 : 0,
        duration_seconds: seconds,
        updated_at: now,
      });
    }

    // Update timeline segments for today
    if (!Array.isArray(state.timelineSegments)) state.timelineSegments = [];
    const cat = getCategoryForApp(state, cleanName).category;
    const lastSeg = state.timelineSegments[state.timelineSegments.length - 1];
    if (lastSeg && lastSeg.date === date && lastSeg.appName === cleanName && now - lastSeg.endTs <= 12000) {
      lastSeg.endTs = now;
      lastSeg.category = cat;
    } else {
      state.timelineSegments.push({
        date,
        startTs: now - seconds * 1000,
        endTs: now,
        appName: cleanName,
        category: cat,
      });
      // Keep only last 120 segments
      if (state.timelineSegments.length > 120) {
        state.timelineSegments = state.timelineSegments.slice(-120);
      }
    }

    saveState(state);
  }

  function getTodayTimeline(state) {
    const today = toLocalDateStr();
    return (state.timelineSegments || []).filter((s) => s.date === today);
  }

  function computeFocusScore(state, switchesLast3Min = 0) {
    const acts = getDayActivities(state);
    const totalSec = acts.reduce((s, a) => s + a.durationSeconds, 0);
    const prodSec = acts.filter((a) => a.category === 'Práce / Studium').reduce((s, a) => s + a.durationSeconds, 0);
    const prodRatio = totalSec > 0 ? prodSec / totalSec : 0.7;
    const switchPenalty = Math.min(1, switchesLast3Min / 20);
    const score = Math.max(0, Math.min(100, Math.round(prodRatio * 75 + (1 - switchPenalty) * 25)));

    // Streak: consecutive days ending today (or yesterday) with >= 20 min productive time
    const today = toLocalDateStr();
    let streak = 0;
    for (let i = 0; i < 30; i++) {
      const dStr = shiftDate(today, -i);
      const dayProd = getDayActivities(state, dStr)
        .filter((a) => a.category === 'Práce / Studium')
        .reduce((s, a) => s + a.durationSeconds, 0);
      if (dayProd >= 1200) {
        streak++;
      } else if (i === 0) {
        continue; // today might still be in progress
      } else {
        break;
      }
    }
    return { score, streak };
  }

  function getDayActivities(state, dateStr = toLocalDateStr()) {
    return state.activities
      .filter((a) => a.date === dateStr)
      .map((a) => {
        const cleanName = normalizeAppName(a.app_name);
        return {
          appName: cleanName,
          windowTitle: a.window_title || '',
          isWebsite: Number(a.is_website) === 1,
          durationSeconds: Number(a.duration_seconds) || 0,
          category: getCategoryForApp(state, cleanName).category,
          categorySource: getCategoryForApp(state, cleanName).source || 'local',
        };
      })
      .sort((a, b) => b.durationSeconds - a.durationSeconds);
  }

  function getCategoryBreakdown(state, dateStr = toLocalDateStr()) {
    const acts = getDayActivities(state, dateStr);
    const map = new Map();
    for (const a of acts) {
      map.set(a.category, (map.get(a.category) || 0) + a.durationSeconds);
    }
    return Array.from(map.entries())
      .map(([category, durationSeconds]) => ({ category, durationSeconds }))
      .sort((a, b) => b.durationSeconds - a.durationSeconds);
  }

  function getHistoryRange(state, startDate, endDate) {
    const res = [];
    let cursor = startDate;
    let guard = 0;
    while (cursor <= endDate && guard < 366) {
      const acts = getDayActivities(state, cursor);
      let productiveSeconds = 0;
      let unproductiveSeconds = 0;
      let neutralSeconds = 0;
      for (const a of acts) {
        if (a.category === 'Práce / Studium') productiveSeconds += a.durationSeconds;
        else if (a.category === 'Hry' || a.category === 'Zábava / Videa' || a.category === 'Sociální sítě') {
          unproductiveSeconds += a.durationSeconds;
        } else neutralSeconds += a.durationSeconds;
      }
      res.push({
        date: cursor,
        productiveSeconds,
        unproductiveSeconds,
        neutralSeconds,
        totalSeconds: productiveSeconds + unproductiveSeconds + neutralSeconds,
      });
      cursor = shiftDate(cursor, 1);
      guard++;
    }
    return res;
  }

  function exportAllJson(state) {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        activities: state.activities,
        appCategories: state.appCategories,
        limits: state.limits,
      },
      null,
      2
    );
  }

  function importAllJson(state, jsonText) {
    const parsed = JSON.parse(jsonText);
    let count = 0;
    if (Array.isArray(parsed.activities)) {
      for (const a of parsed.activities) {
        if (!a.date || !a.app_name) continue;
        const existing = state.activities.find(
          (x) => x.date === a.date && x.app_name.toLowerCase() === a.app_name.toLowerCase()
        );
        if (existing) {
          existing.duration_seconds = Math.max(existing.duration_seconds, Number(a.duration_seconds) || 0);
        } else {
          state.activities.push({
            date: a.date,
            app_name: a.app_name,
            raw_app: a.raw_app || a.app_name,
            window_title: a.window_title || '',
            is_website: a.is_website ? 1 : 0,
            duration_seconds: Number(a.duration_seconds) || 0,
            updated_at: a.updated_at || Date.now(),
          });
        }
        count++;
      }
    }
    if (Array.isArray(parsed.appCategories)) {
      for (const c of parsed.appCategories) {
        if (c.appName && c.category) setCategoryForApp(state, c.appName, c.category, c.source || 'manual');
      }
    }
    if (Array.isArray(parsed.limits)) {
      for (const l of parsed.limits) {
        if (!l.target_name) continue;
        const exists = state.limits.find(
          (x) => x.target_type === l.target_type && x.target_name.toLowerCase() === l.target_name.toLowerCase()
        );
        if (exists) {
          exists.daily_limit_minutes = l.daily_limit_minutes;
        } else {
          state.limits.push({
            id: Date.now() + Math.floor(Math.random() * 1000),
            target_type: l.target_type === 'category' ? 'category' : 'app',
            target_name: l.target_name,
            daily_limit_minutes: Number(l.daily_limit_minutes) || 30,
            enabled: l.enabled !== 0 ? 1 : 0,
          });
        }
      }
    }
    saveState(state);
    return count;
  }

  global.PulseStorage = {
    CATEGORIES,
    normalizeAppName,
    toLocalDateStr,
    shiftDate,
    loadState,
    saveState,
    seedDemoData,
    getCategoryForApp,
    setCategoryForApp,
    recordActivity,
    getTodayTimeline,
    computeFocusScore,
    getDayActivities,
    getCategoryBreakdown,
    getHistoryRange,
    exportAllJson,
    importAllJson,
  };
})(window);
