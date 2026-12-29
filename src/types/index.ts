export const CATEGORIES = [
  'Práce / Studium',
  'Hry',
  'Zábava / Videa',
  'Sociální sítě',
  'Komunikace',
  'Ostatní',
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface ActivitySummaryItem {
  appName: string;
  rawApp: string;
  windowTitle: string;
  isWebsite: boolean;
  durationSeconds: number;
  category: Category;
  categorySource: 'local' | 'ai' | 'manual';
}

export interface CategoryBreakdownItem {
  category: Category;
  durationSeconds: number;
}

export interface LimitRule {
  id: number;
  targetType: 'app' | 'category';
  targetName: string;
  dailyLimitMinutes: number;
  enabled: boolean;
  usedSecondsToday: number;
}

export interface DailyHistoryItem {
  date: string;
  productiveSeconds: number;
  unproductiveSeconds: number;
  neutralSeconds: number;
  totalSeconds: number;
}

export interface AppSettings {
  geminiApiKey: string;
  privacyHideWindowTitles: boolean;
  afkTimeoutMinutes: number;
  autoLaunch: boolean;
  theme: 'dark' | 'light';
  themeMode: 'auto' | 'dark' | 'warm' | 'light';
  miniWidgetEnabled: boolean;
  distractionAlerts: boolean;
}

export type TempoState = 'deep_flow' | 'steady' | 'fragmented' | 'paused';
export type SegmentKind = 'deep_work' | 'distraction' | 'neutral' | 'break';
export type StreakStage = 'seed' | 'sprout' | 'bloom' | 'flourish';

export interface TimelineSegment {
  date: string;
  startTs: number;
  endTs: number;
  appName: string;
  category: string;
  kind: SegmentKind;
}

export interface ContextScoreResult {
  focusScore: number;
  switchesPerHour: number;
  tempoState: TempoState;
}

export interface LocalInsightsResult {
  bestFocusWindow: string;
  topDistractionTrigger: string;
  deepWorkBlocksCount: number;
}

export interface FlowStreakResult {
  streakDays: number;
  stage: StreakStage;
  label: string;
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

export interface FlowGuardAlert {
  reason: 'switches' | 'short_visits';
  message: string;
  targetApp?: string;
  count: number;
}

export interface TrackerStatus {
  isPaused: boolean;
  isAfk: boolean;
  idleSeconds: number;
  currentActivity: {
    rawApp: string;
    appName: string;
    windowTitle: string;
    isWebsite: boolean;
    category: Category;
  } | null;
  switchesLast3Min: number;
  switchesLastHour: number;
}

export interface DashboardData {
  activities: ActivitySummaryItem[];
  breakdown: CategoryBreakdownItem[];
  limits: LimitRule[];
  status: TrackerStatus;
  aiSummary: string | null;
  settings: AppSettings;
  yesterday: {
    totalSeconds: number;
    productiveSeconds: number;
  };
  contextScore: ContextScoreResult;
  timeline: TimelineSegment[];
  localInsights: LocalInsightsResult;
  flowStreak: FlowStreakResult;
}

export interface DayDetails {
  date: string;
  activities: ActivitySummaryItem[];
  breakdown: CategoryBreakdownItem[];
}

export interface DatabaseStats {
  totalDays: number;
  totalApps: number;
  totalSecondsAllTime: number;
}

export interface LimitAlertEvent {
  ruleId: number;
  targetName: string;
  targetType: 'app' | 'category';
  level: '80' | '100';
  usedMinutes: number;
  limitMinutes: number;
}

export interface AppCategoryEntry {
  appName: string;
  category: Category;
  source: 'local' | 'ai' | 'manual';
}

export type NavTab = 'dashboard' | 'focus' | 'limits' | 'history' | 'settings';
