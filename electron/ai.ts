import { ActivitySummaryItem, Category, CategoryBreakdownItem, LimitRule } from './database';

const LOCAL_RULES: Array<{ pattern: RegExp; category: Category }> = [
  // Práce / Studium
  {
    pattern:
      /\b(code|vscode|visual studio|cursor|webstorm|intellij|pycharm|idea|sublime|notepad\+\+|terminal|powershell|cmd|wt|iterm|github|gitlab|stackoverflow|chatgpt|claude|gemini|notion|obsidian|figma|linear|jira|confluence|excel|word|powerpoint|winword|soffice|libreoffice|docs\.google|sheets\.google|localhost|127\.0\.0\.1|postman|docker|pgadmin|dbeaver)\b/i,
    category: 'Práce / Studium',
  },
  // Hry
  {
    pattern:
      /\b(steam|epicgames|epic games|riot|valorant|league of legends|cs2|csgo|counter-strike|minecraft|roblox|fortnite|cyberpunk|witcher|dota|overwatch|apex|gta|elden ring|wow|world of warcraft|battle\.net|ubisoft|origin|ea app|gog|playnite|geforce now)\b/i,
    category: 'Hry',
  },
  // Zábava / Videa
  {
    pattern:
      /\b(youtube|netflix|twitch|spotify|vlc|mpv|mpc-hc|disney|hbo|max|prime video|apple tv|oneplay|voyo|ivysilani|seznam zprávy|stream\.cz|tidal|soundcloud|plex|kodi)\b/i,
    category: 'Zábava / Videa',
  },
  // Sociální sítě
  {
    pattern:
      /\b(instagram|facebook|tiktok|twitter|x\.com|reddit|pinterest|linkedin|threads|snapchat|tumblr|mastodon|bluesky)\b/i,
    category: 'Sociální sítě',
  },
  // Komunikace
  {
    pattern:
      /\b(discord|slack|teams|ms-teams|whatsapp|telegram|messenger|signal|zoom|skype|meet\.google|outlook|thunderbird|gmail|seznam email|proton mail)\b/i,
    category: 'Komunikace',
  },
];

export function categorizeLocally(appName: string, windowTitle = ''): Category {
  const combined = `${appName} ${windowTitle}`;
  for (const rule of LOCAL_RULES) {
    if (rule.pattern.test(combined)) {
      return rule.category;
    }
  }
  return 'Ostatní';
}

function formatDurationCs(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

export function generateDailySummary(
  activities: ActivitySummaryItem[],
  breakdown: CategoryBreakdownItem[],
  limits: LimitRule[]
): string {
  const totalSec = activities.reduce((acc, a) => acc + a.durationSeconds, 0);
  if (totalSec < 30) {
    return 'Zatím nemám dostatek dnešních dat pro analýzu. Nechte aplikaci chvíli běžet na pozadí a zkuste to znovu.';
  }

  const productiveSec = breakdown.find((b) => b.category === 'Práce / Studium')?.durationSeconds ?? 0;
  const prodPct = Math.round((productiveSec / totalSec) * 100);

  const top3 = activities
    .slice(0, 3)
    .map((a) => `${a.appName} (${formatDurationCs(a.durationSeconds)})`)
    .join(', ');

  const timeWasters = activities.filter(
    (a) =>
      (a.category === 'Hry' || a.category === 'Zábava / Videa' || a.category === 'Sociální sítě') &&
      a.durationSeconds >= 300
  );

  const exceeded = limits.filter((l) => l.enabled && l.usedSecondsToday >= l.dailyLimitMinutes * 60);

  const moodLine =
    prodPct >= 65
      ? 'Dnešní tempo je velmi produktivní — skvělé soustředění!'
      : prodPct >= 40
        ? 'Vyvážený den mezi prací a odpočinkem.'
        : 'Dnes převažuje zábava nebo volný čas nad prací.';

  const lines: string[] = [
    moodLine,
    `• Celkový čas u PC: ${formatDurationCs(totalSec)} • Produktivita: ${prodPct} % (${formatDurationCs(productiveSec)})`,
    `• Nejčastěji používané: ${top3}`,
  ];

  if (timeWasters.length > 0) {
    lines.push(
      `• Největší žrouti času: ${timeWasters
        .slice(0, 3)
        .map((w) => `${w.appName} (${formatDurationCs(w.durationSeconds)})`)
        .join(', ')}`
    );
  } else {
    lines.push('• Žádní výrazní žrouti času dnes nebyli zaznamenáni.');
  }

  if (exceeded.length > 0) {
    lines.push(
      `• Překročené limity: ${exceeded.map((e) => e.targetName).join(', ')} — doporučuji krátkou pauzu od obrazovky.`
    );
  } else if (timeWasters.length > 0) {
    const topWaster = timeWasters[0];
    const suggestedMin = Math.max(15, Math.round((topWaster.durationSeconds / 60) * 0.75));
    lines.push(`• Doporučení limitu: Zvažte nastavit denní limit pro ${topWaster.appName} na ${suggestedMin} min.`);
  }

  return lines.join('\n');
}
