import {
  ActivitySummaryItem,
  CATEGORIES,
  Category,
  CategoryBreakdownItem,
  DailyHistoryItem,
  LimitRule,
} from './database';

export interface CategorySuggestion {
  category: Category;
  source: 'ai' | 'local';
  reason: string;
}

export interface CoachInsight {
  summary: string;
  actionType: 'start_focus' | 'take_break' | 'set_limit' | 'none';
  actionLabel: string;
  actionTarget?: string;
  mode: 'ai' | 'offline';
}

export interface HistoryReport {
  summary: string;
  topTimeWaster: string;
  bestFocusBlock: string;
  tipForTomorrow: string;
  mode: 'ai' | 'offline';
}

// Context-aware local rules (educational/work vs entertainment)
const EDUCATIONAL_CONTEXT_REGEX =
  /\b(tutorial|kurz|přednáška|lecture|documentation|docs|guide|how to|python|typescript|javascript|react|electron|sql|math|matematika|fyzika|programování|coding|learn|studium|učení|škola|seminář|bakalářka|diplomka)\b/i;

const ENTERTAINMENT_CONTEXT_REGEX =
  /\b(gameplay|let's play|stream|twitch|tiktok|shorts|reels|meme|funny|prank|trailer|vlog|music video|podcast|film|seriál|netflix)\b/i;

const LOCAL_RULES: Array<{ pattern: RegExp; category: Category }> = [
  {
    pattern:
      /\b(code|vscode|visual studio|cursor|webstorm|intellij|pycharm|idea|sublime|notepad\+\+|terminal|powershell|cmd|wt|iterm|github|gitlab|stackoverflow|chatgpt|claude|gemini|notion|obsidian|figma|linear|jira|confluence|excel|word|powerpoint|winword|soffice|libreoffice|docs\.google|sheets\.google|localhost|127\.0\.0\.1|postman|docker|pgadmin|dbeaver)\b/i,
    category: 'Práce / Studium',
  },
  {
    pattern:
      /\b(steam|epicgames|epic games|riot|valorant|league of legends|cs2|csgo|counter-strike|minecraft|roblox|fortnite|cyberpunk|witcher|dota|overwatch|apex|gta|elden ring|wow|world of warcraft|battle\.net|ubisoft|origin|ea app|gog|playnite|geforce now)\b/i,
    category: 'Hry',
  },
  {
    pattern:
      /\b(youtube|netflix|twitch|spotify|vlc|mpv|mpc-hc|disney|hbo|max|prime video|apple tv|oneplay|voyo|ivysilani|seznam zprávy|stream\.cz|tidal|soundcloud|plex|kodi)\b/i,
    category: 'Zábava / Videa',
  },
  {
    pattern:
      /\b(instagram|facebook|tiktok|twitter|x\.com|reddit|pinterest|linkedin|threads|snapchat|tumblr|mastodon|bluesky)\b/i,
    category: 'Sociální sítě',
  },
  {
    pattern:
      /\b(discord|slack|teams|ms-teams|whatsapp|telegram|messenger|signal|zoom|skype|meet\.google|outlook|thunderbird|gmail|seznam email|proton mail)\b/i,
    category: 'Komunikace',
  },
];

// Rate limiting & in-memory cache
const categoryCache = new Map<string, CategorySuggestion & { ts: number }>();
const apiCallTimestamps: number[] = [];
const MIN_INTERVAL_MS = 2500;
const MAX_CALLS_PER_MIN = 15;
const CATEGORY_CACHE_TTL_MS = 30 * 60 * 1000;

function canCallApi(): boolean {
  const now = Date.now();
  while (apiCallTimestamps.length > 0 && now - apiCallTimestamps[0] > 60_000) {
    apiCallTimestamps.shift();
  }
  if (apiCallTimestamps.length >= MAX_CALLS_PER_MIN) return false;
  const last = apiCallTimestamps[apiCallTimestamps.length - 1] ?? 0;
  if (now - last < MIN_INTERVAL_MS) return false;
  return true;
}

export function sanitizeWindowTitle(title: string, hideSensitive: boolean): string {
  if (hideSensitive) return '[anonymizováno]';
  return title
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]')
    .replace(/[A-Za-z]:\\[^\s]+/g, '[cesta]')
    .replace(/\/Users\/[^\s]+/g, '[cesta]')
    .slice(0, 100)
    .trim();
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  try {
    const cleaned = text.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function callGeminiJson(prompt: string, apiKey: string): Promise<Record<string, unknown> | null> {
  if (!apiKey.trim() || !canCallApi()) return null;
  apiCallTimestamps.push(Date.now());

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 350,
            responseMimeType: 'application/json',
          },
        }),
      }
    );
    clearTimeout(timeout);
    if (!response.ok) return null;
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    return extractJsonObject(raw);
  } catch {
    return null;
  }
}

export function categorizeLocally(appName: string, windowTitle = ''): CategorySuggestion {
  // Context-aware override: educational video/article vs pure entertainment
  if (EDUCATIONAL_CONTEXT_REGEX.test(windowTitle) && !ENTERTAINMENT_CONTEXT_REGEX.test(windowTitle)) {
    return {
      category: 'Práce / Studium',
      source: 'local',
      reason: 'Rozpoznán výukový nebo pracovní kontext v titulku okna',
    };
  }

  const combined = `${appName} ${windowTitle}`;
  for (const rule of LOCAL_RULES) {
    if (rule.pattern.test(combined)) {
      return {
        category: rule.category,
        source: 'local',
        reason: 'Zařazeno podle lokálního pravidla aplikace/domény',
      };
    }
  }

  return {
    category: 'Ostatní',
    source: 'local',
    reason: 'Výchozí kategorie (bez shody s pravidly)',
  };
}

export async function categorizeWithContext(params: {
  appName: string;
  windowTitle: string;
  knownCategories: Array<{ appName: string; category: Category }>;
  apiKey: string;
  hideWindowTitles: boolean;
  forceRefresh?: boolean;
}): Promise<CategorySuggestion> {
  const { appName, windowTitle, knownCategories, apiKey, hideWindowTitles, forceRefresh } = params;
  const cacheKey = `${appName}::${hideWindowTitles ? 'anon' : windowTitle.slice(0, 40)}`;
  const cached = categoryCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < CATEGORY_CACHE_TTL_MS) {
    return { category: cached.category, source: cached.source, reason: cached.reason };
  }

  const localFallback = categorizeLocally(appName, hideWindowTitles ? '' : windowTitle);
  if (!apiKey.trim()) {
    categoryCache.set(cacheKey, { ...localFallback, ts: Date.now() });
    return localFallback;
  }

  const safeTitle = sanitizeWindowTitle(windowTitle, hideWindowTitles);
  const historySample = knownCategories
    .slice(0, 12)
    .map((k) => `${k.appName} -> ${k.category}`)
    .join(', ');

  const prompt = `Jsi klasifikátor aktivity na PC. Zařaď aplikaci/web do JEDNÉ z kategorií:
${CATEGORIES.join(', ')}.

Aplikace/Doména: "${appName}"
Kontext titulku: "${safeTitle}"
Uživatelova historie kategorií: ${historySample || 'zatím prázdná'}

Rozlišuj výukový/pracovní obsah (např. tutoriál, dokumentace, programování -> Práce / Studium) od zábavy.
Vrať STRICTNĚ JSON objekt:
{"category": "<přesný název kategorie>", "reason": "<krátké zdůvodnění česky do 12 slov>"}`;

  const parsed = await callGeminiJson(prompt, apiKey);
  if (parsed && typeof parsed.category === 'string') {
    const matched = CATEGORIES.find((c) => c.toLowerCase() === String(parsed.category).trim().toLowerCase());
    if (matched) {
      const suggestion: CategorySuggestion = {
        category: matched,
        source: 'ai',
        reason: typeof parsed.reason === 'string' && parsed.reason.trim() ? parsed.reason.trim() : 'Návrh AI podle kontextu',
      };
      categoryCache.set(cacheKey, { ...suggestion, ts: Date.now() });
      return suggestion;
    }
  }

  categoryCache.set(cacheKey, { ...localFallback, ts: Date.now() });
  return localFallback;
}

function formatDurationCs(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

export function generateOfflineCoachInsight(
  activities: ActivitySummaryItem[],
  breakdown: CategoryBreakdownItem[],
  limits: LimitRule[],
  switchesLast3Min: number
): CoachInsight {
  const totalSec = activities.reduce((acc, a) => acc + a.durationSeconds, 0);
  if (totalSec < 30) {
    return {
      summary: 'Zatím sbírám první dnešní data. Nech PulseFlow chvíli běžet na pozadí a pak vyhodnotím tvé tempo.',
      actionType: 'start_focus',
      actionLabel: 'Zapnout 25m focus',
      mode: 'offline',
    };
  }

  const productiveSec = breakdown.find((b) => b.category === 'Práce / Studium')?.durationSeconds ?? 0;
  const prodPct = Math.round((productiveSec / totalSec) * 100);
  const exceeded = limits.filter((l) => l.enabled && l.usedSecondsToday >= l.dailyLimitMinutes * 60);
  const timeWasters = activities.filter(
    (a) =>
      (a.category === 'Hry' || a.category === 'Zábava / Videa' || a.category === 'Sociální sítě') &&
      a.durationSeconds >= 300
  );

  if (exceeded.length > 0) {
    return {
      summary: `Překročil jsi denní limit u ${exceeded[0].targetName} a produktivita je dnes ${prodPct} %. Dej si krátkou pauzu od obrazovky a pak naskoč zpět do soustředění.`,
      actionType: 'take_break',
      actionLabel: 'Dát si 5m pauzu',
      mode: 'offline',
    };
  }

  if (switchesLast3Min > 15) {
    return {
      summary: `Pozoruji časté přepínání oken (${switchesLast3Min}× za 3 min), což značí únavu nebo roztěkanost. Pomůže jeden nerušený 25minutový blok na jediný úkol.`,
      actionType: 'start_focus',
      actionLabel: 'Zapnout 25m focus',
      mode: 'offline',
    };
  }

  if (prodPct < 45 && timeWasters.length > 0) {
    const topWaster = timeWasters[0];
    return {
      summary: `Dnešní produktivita je ${prodPct} %, hodně času bere ${topWaster.appName} (${formatDurationCs(
        topWaster.durationSeconds
      )}). Zkus si nastavit denní limit nebo spustit blok soustředění.`,
      actionType: 'set_limit',
      actionLabel: `Nastavit limit pro ${topWaster.appName}`,
      actionTarget: topWaster.appName,
      mode: 'offline',
    };
  }

  return {
    summary: `Skvělé tempo — produktivní čas tvoří ${prodPct} % z celkových ${formatDurationCs(
      totalSec
    )}. Udrž si flow pomocí 25minutového Pomodoro bloku.`,
    actionType: 'start_focus',
    actionLabel: 'Zapnout 25m focus',
    mode: 'offline',
  };
}

export async function generateCoachInsight(params: {
  activities: ActivitySummaryItem[];
  breakdown: CategoryBreakdownItem[];
  limits: LimitRule[];
  switchesLast3Min: number;
  apiKey: string;
}): Promise<CoachInsight> {
  const { activities, breakdown, limits, switchesLast3Min, apiKey } = params;
  const offline = generateOfflineCoachInsight(activities, breakdown, limits, switchesLast3Min);

  const totalSec = activities.reduce((acc, a) => acc + a.durationSeconds, 0);
  if (!apiKey.trim() || totalSec < 30) {
    return offline;
  }

  const productiveSec = breakdown.find((b) => b.category === 'Práce / Studium')?.durationSeconds ?? 0;
  const prodPct = Math.round((productiveSec / totalSec) * 100);
  const topApps = activities.slice(0, 6).map((a) => `${a.appName} (${a.category}: ${formatDurationCs(a.durationSeconds)})`);
  const exceeded = limits
    .filter((l) => l.enabled && l.usedSecondsToday >= l.dailyLimitMinutes * 60)
    .map((l) => l.targetName);

  const prompt = `Jsi stručný AI kouč produktivity v češtině. Na základě statistik napiš MAXIMÁLNĚ 2–3 krátké věty a navrhni 1 konkrétní akci.
Statistiky dnes:
- Celkem: ${formatDurationCs(totalSec)}, produktivní podíl: ${prodPct} %
- Přepnutí oken za poslední 3 min: ${switchesLast3Min}
- Top aplikace: ${topApps.join(', ')}
- Překročené limity: ${exceeded.join(', ') || 'žádné'}

Vrať STRICTNĚ JSON:
{
  "summary": "<max 2-3 věty česky>",
  "actionType": "start_focus" | "take_break" | "set_limit" | "none",
  "actionLabel": "<krátký popisek tlačítka, např. Zapnout 25m focus>",
  "actionTarget": "<volitelný název aplikace pro limit>"
}`;

  const parsed = await callGeminiJson(prompt, apiKey);
  if (parsed && typeof parsed.summary === 'string' && parsed.summary.trim()) {
    const validActions = new Set(['start_focus', 'take_break', 'set_limit', 'none']);
    const actionType = validActions.has(String(parsed.actionType))
      ? (String(parsed.actionType) as CoachInsight['actionType'])
      : 'start_focus';

    return {
      summary: parsed.summary.trim(),
      actionType,
      actionLabel:
        typeof parsed.actionLabel === 'string' && parsed.actionLabel.trim()
          ? parsed.actionLabel.trim()
          : 'Zapnout 25m focus',
      actionTarget: typeof parsed.actionTarget === 'string' ? parsed.actionTarget : undefined,
      mode: 'ai',
    };
  }

  return offline;
}

export async function generateHistoryReport(params: {
  history: DailyHistoryItem[];
  dayActivities: ActivitySummaryItem[];
  selectedDate: string;
  apiKey: string;
}): Promise<HistoryReport> {
  const { history, dayActivities, selectedDate, apiKey } = params;

  const nonProductive = dayActivities.filter(
    (a) => a.category === 'Hry' || a.category === 'Zábava / Videa' || a.category === 'Sociální sítě'
  );
  const topWaster = nonProductive[0]
    ? `${nonProductive[0].appName} (${formatDurationCs(nonProductive[0].durationSeconds)})`
    : 'Žádný výrazný žrout času';

  const bestDay = [...history].sort((a, b) => b.productiveSeconds - a.productiveSeconds)[0];
  const bestBlock =
    bestDay && bestDay.productiveSeconds > 0
      ? `${new Date(bestDay.date + 'T00:00:00').toLocaleDateString('cs-CZ')} (${formatDurationCs(
          bestDay.productiveSeconds
        )} práce)`
      : 'Zatím nedostatek dat';

  const totalWeekProd = history.reduce((s, d) => s + d.productiveSeconds, 0);
  const totalWeekAll = history.reduce((s, d) => s + d.totalSeconds, 0);
  const weekPct = totalWeekAll > 0 ? Math.round((totalWeekProd / totalWeekAll) * 100) : 0;

  const offlineReport: HistoryReport = {
    summary: `Za vybrané období tvoří produktivní čas ${weekPct} % z celkových ${formatDurationCs(
      totalWeekAll
    )}. Detail dne ${new Date(selectedDate + 'T00:00:00').toLocaleDateString('cs-CZ')} ukazuje ${dayActivities.length} sledovaných položek.`,
    topTimeWaster: topWaster,
    bestFocusBlock: bestBlock,
    tipForTomorrow: nonProductive[0]
      ? `Zkus zítra omezit ${nonProductive[0].appName} pomocí denního limitu a začni den jedním 25m focus blokem.`
      : 'Začni zítra prvním 25m Pomodoro blokem hned po zapnutí počítače.',
    mode: 'offline',
  };

  if (!apiKey.trim() || totalWeekAll < 60) {
    return offlineReport;
  }

  const prompt = `Jsi analytik produktivity. Shrň vybrané období (${history.length} dní, celkem ${formatDurationCs(
    totalWeekAll
  )}, produktivita ${weekPct} %) a detail dne ${selectedDate}.
Hlavní neproduktivní aplikace dne: ${topWaster}
Nejlepší den v období: ${bestBlock}

Vrať STRICTNĚ JSON v češtině:
{
  "summary": "<1-2 stručné věty shrnutí>",
  "topTimeWaster": "<hlavní žrout času>",
  "bestFocusBlock": "<nejlepší den/blok soustředění>",
  "tipForTomorrow": "<1 konkrétní tip na zítra>"
}`;

  const parsed = await callGeminiJson(prompt, apiKey);
  if (parsed && typeof parsed.summary === 'string' && parsed.summary.trim()) {
    return {
      summary: parsed.summary.trim(),
      topTimeWaster: typeof parsed.topTimeWaster === 'string' ? parsed.topTimeWaster : offlineReport.topTimeWaster,
      bestFocusBlock: typeof parsed.bestFocusBlock === 'string' ? parsed.bestFocusBlock : offlineReport.bestFocusBlock,
      tipForTomorrow: typeof parsed.tipForTomorrow === 'string' ? parsed.tipForTomorrow : offlineReport.tipForTomorrow,
      mode: 'ai',
    };
  }

  return offlineReport;
}

// Backwards-compatible helper used by database/main if needed
export function generateDailySummary(
  activities: ActivitySummaryItem[],
  breakdown: CategoryBreakdownItem[],
  limits: LimitRule[]
): string {
  return generateOfflineCoachInsight(activities, breakdown, limits, 0).summary;
}
