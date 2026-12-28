(function (global) {
  const { CATEGORIES } = global.PulseStorage;

  const EDU_RE = /\b(tutorial|kurz|přednáška|lecture|documentation|docs|guide|python|typescript|javascript|react|sql|math|matematika|programování|learn|studium|učení|škola)\b/i;
  const ENT_RE = /\b(gameplay|stream|twitch|tiktok|shorts|reels|meme|funny|trailer|vlog|netflix)\b/i;

  const RULES = [
    { re: /\b(code|vscode|cursor|webstorm|intellij|pycharm|terminal|powershell|github|gitlab|stackoverflow|chatgpt|claude|gemini|notion|obsidian|figma|excel|word|docs\.google|localhost)\b/i, cat: 'Práce / Studium' },
    { re: /\b(steam|epic|valorant|league of legends|cs2|minecraft|roblox|fortnite|cyberpunk|dota|gta)\b/i, cat: 'Hry' },
    { re: /\b(youtube|netflix|twitch|spotify|vlc|disney|hbo|oneplay|voyo)\b/i, cat: 'Zábava / Videa' },
    { re: /\b(instagram|facebook|tiktok|twitter|x\.com|reddit|pinterest|linkedin)\b/i, cat: 'Sociální sítě' },
    { re: /\b(discord|slack|teams|whatsapp|telegram|messenger|zoom|outlook|gmail)\b/i, cat: 'Komunikace' },
  ];

  const categoryCache = new Map();
  const apiTimestamps = [];

  function canCallApi() {
    const now = Date.now();
    while (apiTimestamps.length > 0 && now - apiTimestamps[0] > 60000) apiTimestamps.shift();
    if (apiTimestamps.length >= 15) return false;
    const last = apiTimestamps[apiTimestamps.length - 1] || 0;
    return now - last >= 2500;
  }

  function sanitizeTitle(title, hide) {
    if (hide) return '[anonymizováno]';
    return String(title || '')
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]')
      .replace(/[A-Za-z]:\\[^\s]+/g, '[cesta]')
      .slice(0, 100);
  }

  async function callGeminiJson(prompt, apiKey) {
    if (!apiKey || !apiKey.trim() || !canCallApi()) return null;
    apiTimestamps.push(Date.now());
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 320, responseMimeType: 'application/json' },
          }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = raw.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
      const s = cleaned.indexOf('{');
      const e = cleaned.lastIndexOf('}');
      if (s === -1 || e <= s) return null;
      return JSON.parse(cleaned.slice(s, e + 1));
    } catch {
      return null;
    }
  }

  function categorizeLocally(appName, windowTitle = '') {
    if (EDU_RE.test(windowTitle) && !ENT_RE.test(windowTitle)) {
      return { category: 'Práce / Studium', source: 'local', reason: 'Výukový/pracovní kontext v titulku' };
    }
    const text = `${appName} ${windowTitle}`;
    for (const r of RULES) {
      if (r.re.test(text)) return { category: r.cat, source: 'local', reason: 'Lokální pravidlo aplikace/domény' };
    }
    return { category: 'Ostatní', source: 'local', reason: 'Výchozí kategorie' };
  }

  async function categorizeWithContext({ appName, windowTitle, knownCategories, apiKey, hideWindowTitles }) {
    const key = `${appName}::${hideWindowTitles ? 'anon' : String(windowTitle || '').slice(0, 40)}`;
    const cached = categoryCache.get(key);
    if (cached && Date.now() - cached.ts < 1800000) return cached;

    const fallback = categorizeLocally(appName, hideWindowTitles ? '' : windowTitle);
    if (!apiKey || !apiKey.trim()) {
      categoryCache.set(key, { ...fallback, ts: Date.now() });
      return fallback;
    }

    const sample = knownCategories.slice(0, 10).map((k) => `${k.appName} -> ${k.category}`).join(', ');
    const prompt = `Zařaď aplikaci/web do JEDNÉ kategorie (${CATEGORIES.join(', ')}).
Aplikace: "${appName}", Kontext: "${sanitizeTitle(windowTitle, hideWindowTitles)}", Historie: ${sample}.
Vrať JSON: {"category":"...","reason":"..."}`;

    const parsed = await callGeminiJson(prompt, apiKey);
    if (parsed && typeof parsed.category === 'string') {
      const matched = CATEGORIES.find((c) => c.toLowerCase() === parsed.category.trim().toLowerCase());
      if (matched) {
        const res = { category: matched, source: 'ai', reason: parsed.reason || 'Návrh AI', ts: Date.now() };
        categoryCache.set(key, res);
        return res;
      }
    }
    categoryCache.set(key, { ...fallback, ts: Date.now() });
    return fallback;
  }

  function fmtMin(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return h > 0 ? `${h} h ${m} min` : `${m} min`;
  }

  async function generateCoachInsight({ activities, breakdown, limits, switchesLast3Min, apiKey }) {
    const totalSec = activities.reduce((s, a) => s + a.durationSeconds, 0);
    const prodSec = (breakdown.find((b) => b.category === 'Práce / Studium') || {}).durationSeconds || 0;
    const prodPct = totalSec > 0 ? Math.round((prodSec / totalSec) * 100) : 0;
    const exceeded = limits.filter((l) => l.enabled && l.usedSecondsToday >= l.daily_limit_minutes * 60);
    const wasters = activities.filter(
      (a) => (a.category === 'Hry' || a.category === 'Zábava / Videa' || a.category === 'Sociální sítě') && a.durationSeconds >= 300
    );

    let offline;
    if (totalSec < 30) {
      offline = { summary: 'Zatím nemám dost dnešních dat. Spusť sledování nebo načti ukázková data v Nastavení.', actionType: 'start_focus', actionLabel: 'Zapnout 25m focus', mode: 'offline' };
    } else if (exceeded.length > 0) {
      offline = { summary: `Překročil jsi limit u ${exceeded[0].target_name} a produktivita je ${prodPct} %. Dej si krátkou pauzu a pak pokračuj v práci.`, actionType: 'take_break', actionLabel: 'Dát si 5m pauzu', mode: 'offline' };
    } else if (switchesLast3Min > 15) {
      offline = { summary: `Vysoká frekvence přepínání (${switchesLast3Min}× / 3 min) značí roztěkanost. Pomůže jeden 25minutový blok soustředění.`, actionType: 'start_focus', actionLabel: 'Zapnout 25m focus', mode: 'offline' };
    } else if (prodPct < 45 && wasters.length > 0) {
      offline = { summary: `Produktivita je ${prodPct} %, nejvíce času bere ${wasters[0].appName} (${fmtMin(wasters[0].durationSeconds)}). Nastav si limit nebo zapni focus blok.`, actionType: 'set_limit', actionLabel: `Nastavit limit pro ${wasters[0].appName}`, mode: 'offline' };
    } else {
      offline = { summary: `Skvělé tempo! Produktivní čas tvoří ${prodPct} % z celkových ${fmtMin(totalSec)}. Udrž si flow pomocí 25m Pomodoro bloku.`, actionType: 'start_focus', actionLabel: 'Zapnout 25m focus', mode: 'offline' };
    }

    if (!apiKey || !apiKey.trim() || totalSec < 30) return offline;

    const prompt = `Jsi stručný AI kouč produktivity česky. Napiš max 2-3 věty a 1 akci.
Celkem: ${fmtMin(totalSec)}, Produktivita: ${prodPct} %, Přepnutí: ${switchesLast3Min}, Top: ${activities.slice(0, 5).map((a) => `${a.appName} (${fmtMin(a.durationSeconds)})`).join(', ')}.
JSON: {"summary":"...","actionType":"start_focus|take_break|set_limit|none","actionLabel":"..."}`;

    const parsed = await callGeminiJson(prompt, apiKey);
    if (parsed && typeof parsed.summary === 'string' && parsed.summary.trim()) {
      return {
        summary: parsed.summary.trim(),
        actionType: ['start_focus', 'take_break', 'set_limit', 'none'].includes(parsed.actionType) ? parsed.actionType : 'start_focus',
        actionLabel: parsed.actionLabel || 'Zapnout 25m focus',
        mode: 'ai',
      };
    }
    return offline;
  }

  async function generateHistoryReport({ history, dayActivities, selectedDate, apiKey }) {
    const nonProd = dayActivities.filter((a) => a.category === 'Hry' || a.category === 'Zábava / Videa' || a.category === 'Sociální sítě');
    const topWaster = nonProd[0] ? `${nonProd[0].appName} (${fmtMin(nonProd[0].durationSeconds)})` : 'Žádný výrazný žrout času';
    const bestDay = [...history].sort((a, b) => b.productiveSeconds - a.productiveSeconds)[0];
    const bestFocusBlock = bestDay && bestDay.productiveSeconds > 0
      ? `${new Date(bestDay.date + 'T00:00:00').toLocaleDateString('cs-CZ')} (${fmtMin(bestDay.productiveSeconds)})`
      : 'Nedostatek dat';

    const totalProd = history.reduce((s, d) => s + d.productiveSeconds, 0);
    const totalAll = history.reduce((s, d) => s + d.totalSeconds, 0);
    const pct = totalAll > 0 ? Math.round((totalProd / totalAll) * 100) : 0;

    const offline = {
      summary: `Za vybrané období tvoří produktivní čas ${pct} % z celkových ${fmtMin(totalAll)}.`,
      topTimeWaster: topWaster,
      bestFocusBlock,
      tipForTomorrow: nonProd[0] ? `Omez zítra ${nonProd[0].appName} a začni den 25m focus blokem.` : 'Začni zítra prvním 25m Pomodoro blokem.',
      mode: 'offline',
    };

    if (!apiKey || !apiKey.trim() || totalAll < 60) return offline;

    const prompt = `Shrň období (${history.length} dní, ${fmtMin(totalAll)}, produktivita ${pct} %) a den ${selectedDate}. Žrout: ${topWaster}, Nejlepší den: ${bestFocusBlock}.
JSON česky: {"summary":"...","topTimeWaster":"...","bestFocusBlock":"...","tipForTomorrow":"..."}`;
    const parsed = await callGeminiJson(prompt, apiKey);
    if (parsed && typeof parsed.summary === 'string' && parsed.summary.trim()) {
      return {
        summary: parsed.summary.trim(),
        topTimeWaster: parsed.topTimeWaster || offline.topTimeWaster,
        bestFocusBlock: parsed.bestFocusBlock || offline.bestFocusBlock,
        tipForTomorrow: parsed.tipForTomorrow || offline.tipForTomorrow,
        mode: 'ai',
      };
    }
    return offline;
  }

  global.PulseAI = {
    categorizeLocally,
    categorizeWithContext,
    generateCoachInsight,
    generateHistoryReport,
  };
})(window);
