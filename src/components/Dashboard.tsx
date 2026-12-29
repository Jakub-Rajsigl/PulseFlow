import React, { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Globe,
  LayoutGrid,
  Lock,
  Monitor,
  Search,
  ShieldCheck,
  ShieldPlus,
  Sparkles,
  Timer,
  TrendingUp,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  ActivitySummaryItem,
  CATEGORIES,
  Category,
  CategoryBreakdownItem,
  CoachInsight,
  ContextScoreResult,
  LimitRule,
  LocalInsightsResult,
  TimelineSegment,
  TrackerStatus,
} from '../types';
import {
  CATEGORY_BADGE_CLASSES,
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  formatDuration,
  formatDurationCompact,
} from '../utils/format';

interface DashboardProps {
  activities: ActivitySummaryItem[];
  breakdown: CategoryBreakdownItem[];
  limits: LimitRule[];
  status: TrackerStatus | null;
  coachInsight: CoachInsight | null;
  aiSummary: string | null;
  aiLoading: boolean;
  hasApiKey: boolean;
  privacyHideWindowTitles: boolean;
  yesterday: { totalSeconds: number; productiveSeconds: number };
  contextScore: ContextScoreResult;
  timeline: TimelineSegment[];
  localInsights: LocalInsightsResult;
  onGenerateAiSummary: () => void;
  onCoachAction: (insight: CoachInsight) => void;
  onQuickChangeCategory: (appName: string, category: Category) => Promise<void>;
  onQuickSuggestCategory: (appName: string, windowTitle: string) => Promise<void>;
  onQuickSetLimit: (appName: string, minutes: number) => Promise<void>;
}

export const Dashboard: React.FC<DashboardProps> = ({
  activities,
  breakdown,
  limits,
  status,
  coachInsight,
  aiSummary,
  aiLoading,
  hasApiKey,
  privacyHideWindowTitles,
  yesterday,
  contextScore,
  timeline,
  localInsights,
  onGenerateAiSummary,
  onCoachAction,
  onQuickChangeCategory,
  onQuickSuggestCategory,
  onQuickSetLimit,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllApps, setShowAllApps] = useState(false);
  const [editingLimitApp, setEditingLimitApp] = useState<string | null>(null);
  const [quickLimitMin, setQuickLimitMin] = useState(30);
  const [suggestingApp, setSuggestingApp] = useState<string | null>(null);
  const [hoveredSeg, setHoveredSeg] = useState<TimelineSegment | null>(null);

  const totalSeconds = activities.reduce((sum, a) => sum + a.durationSeconds, 0);
  const productiveSeconds = breakdown.find((b) => b.category === 'Práce / Studium')?.durationSeconds ?? 0;
  const productivePct = totalSeconds > 0 ? Math.round((productiveSeconds / totalSeconds) * 100) : 0;
  const activeLimitsCount = limits.filter((l) => l.enabled).length;

  const yestProdPct =
    yesterday.totalSeconds > 0 ? Math.round((yesterday.productiveSeconds / yesterday.totalSeconds) * 100) : 0;
  const prodDiff = yesterday.totalSeconds > 0 ? productivePct - yestProdPct : null;

  const filteredActivities = activities.filter((a) =>
    a.appName.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );
  const displayedActivities = showAllApps ? filteredActivities : filteredActivities.slice(0, 7);
  const maxAppSec = filteredActivities[0]?.durationSeconds ?? 1;

  const todayFormatted = new Date().toLocaleDateString('cs-CZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const privacyLabel = !hasApiKey
    ? '100% lokálně (offline)'
    : privacyHideWindowTitles
      ? 'Anonymizováno lokálně'
      : 'AI s kontextem oken';

  const coachMode = aiLoading ? 'loading' : coachInsight?.mode ?? (hasApiKey ? 'ai' : 'offline');

  const totalTimelineMs = timeline.reduce((s, seg) => s + Math.max(1000, seg.endTs - seg.startTs), 0);
  const fmtClock = (ts: number) => new Date(ts).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

  const auraBg =
    status?.isPaused
      ? 'bg-violet-500/15'
      : contextScore.tempoState === 'fragmented'
        ? 'bg-amber-500/20'
        : 'bg-sky-500/20';

  return (
    <div className="relative space-y-6">
      {/* Reactive PulseFlow Aura behind main header */}
      <div
        className={`pointer-events-none absolute -top-10 left-0 w-96 h-40 rounded-full blur-3xl transition-colors duration-1000 ${auraBg}`}
      />

      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest brand-gradient-text">
            {todayFormatted}
          </span>
          <h2 className="text-3xl font-extrabold tracking-tight mt-0.5">Dnešní přehled</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Živé statistiky vaší aktivity na počítači a chytré vyhodnocení dne
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            title="Stav ochrany soukromí při AI analýze"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-card text-[11px] font-semibold text-slate-500 dark:text-slate-300"
          >
            <Lock className="w-3.5 h-3.5 text-emerald-500" />
            <span>{privacyLabel}</span>
          </div>

          {status?.currentActivity && !status.isPaused && !status.isAfk && (
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl glass-card border-cyan-500/30 text-xs font-medium animate-slide-down">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400" />
              </span>
              <span className="text-slate-400">Aktivní:</span>
              <span className="font-bold text-slate-800 dark:text-white">{status.currentActivity.appName}</span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="relative overflow-hidden glass-card-hover rounded-2xl p-4 animate-card-1">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 to-blue-500" />
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2.5 pt-1">
            <span>Celkový čas dnes</span>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-500/20 text-cyan-500 flex items-center justify-center ring-1 ring-cyan-500/20">
              <Timer className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold tracking-tight">{formatDuration(totalSeconds)}</div>
          <div className="text-xs text-slate-400 mt-1">
            {activities.length} sledovaných položek
            {yesterday.totalSeconds > 0 && ` • Včera ${formatDurationCompact(yesterday.totalSeconds)}`}
          </div>
        </div>

        <div className="relative overflow-hidden glass-card-hover rounded-2xl p-4 animate-card-2">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2.5 pt-1">
            <span>Produktivní čas</span>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-500 flex items-center justify-center ring-1 ring-emerald-500/20">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tracking-tight">{productivePct} %</span>
            {prodDiff !== null && prodDiff !== 0 && (
              <span
                className={`inline-flex items-center text-[11px] font-bold ${
                  prodDiff > 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {prodDiff > 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {Math.abs(prodDiff)} % vs včera
              </span>
            )}
          </div>
          <div className="text-xs text-slate-400 mt-1">{formatDurationCompact(productiveSeconds)} práce / studia</div>
        </div>

        <div className="relative overflow-hidden glass-card-hover rounded-2xl p-4 animate-card-3">
          <div
            className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${
              contextScore.tempoState === 'fragmented'
                ? 'from-rose-500 to-orange-500'
                : 'from-amber-400 to-orange-500'
            }`}
          />
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2.5 pt-1">
            <span>Context Switching Score</span>
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ring-1 ${
                contextScore.tempoState === 'fragmented'
                  ? 'bg-rose-500/20 text-rose-500 ring-rose-500/20'
                  : 'bg-amber-500/20 text-amber-500 ring-amber-500/20'
              }`}
            >
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tracking-tight tabular-nums">{contextScore.focusScore}/100</span>
            <span className="text-xs text-slate-400 tabular-nums">({contextScore.switchesPerHour} přep./hod)</span>
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {contextScore.tempoState === 'fragmented'
              ? 'Roztěkané tempo – zkus blok soustředění'
              : contextScore.tempoState === 'deep_flow'
                ? 'Hluboké flow bez rušení'
                : 'Stabilní pracovní tempo'}
          </div>
        </div>

        <div className="relative overflow-hidden glass-card-hover rounded-2xl p-4 animate-card-4">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 to-cyan-400" />
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium mb-2.5 pt-1">
            <span>Aktivní limity</span>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500/20 to-cyan-500/20 text-sky-500 flex items-center justify-center ring-1 ring-sky-500/20">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold tracking-tight">{activeLimitsCount}</div>
          <div className="text-xs text-slate-400 mt-1">Flow Guard aktivní</div>
        </div>
      </div>

      {/* Timeline Heatmap ("Příběh dne") */}
      <div className="glass-card rounded-2xl p-4 animate-card-2">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-sm">Příběh dne (Časová osa)</h3>
            {hoveredSeg && (
              <span className="text-xs px-2.5 py-0.5 rounded-lg bg-slate-800/80 text-sky-300 border border-white/10">
                {fmtClock(hoveredSeg.startTs)}–{fmtClock(hoveredSeg.endTs)} • <strong>{hoveredSeg.appName}</strong> ({hoveredSeg.category})
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-400">
            Modrá = Práce • Oranžová = Zábava • Fialová = Ostatní
          </span>
        </div>

        {timeline.length === 0 ? (
          <div className="text-xs text-slate-400 py-2">Zatím se sbírají dnešní bloky aktivity…</div>
        ) : (
          <div className="flex items-stretch gap-0.5 h-5 w-full rounded-xl p-0.5 bg-slate-200/60 dark:bg-slate-950/70 border border-slate-200/60 dark:border-white/[0.06] overflow-hidden">
            {timeline.map((seg, idx) => {
              const durMs = Math.max(1000, seg.endTs - seg.startTs);
              const grow = Math.max(1, Math.round((durMs / Math.max(1, totalTimelineMs)) * 1000));
              const color =
                seg.kind === 'deep_work'
                  ? '#0ea5e9'
                  : seg.kind === 'distraction'
                    ? '#f59e0b'
                    : '#8b5cf6';
              return (
                <div
                  key={`${seg.startTs}-${idx}`}
                  onMouseEnter={() => setHoveredSeg(seg)}
                  onMouseLeave={() => setHoveredSeg(null)}
                  className="h-full rounded-md min-w-[4px] cursor-pointer transition-transform duration-150 hover:scale-y-125 hover:brightness-110"
                  style={{ flex: `${grow} 1 0%`, backgroundColor: color }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Main Grid: Donut Chart + Top Apps */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 glass-card rounded-2xl p-5 flex flex-col animate-card-2">
          <h3 className="font-semibold text-base mb-4">Rozdělení podle kategorií</h3>
          {breakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400 py-12">
              Zatím žádná data pro dnešní den.
            </div>
          ) : (
            <>
              <div className="relative h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={breakdown}
                      dataKey="durationSeconds"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={86}
                      paddingAngle={4}
                      isAnimationActive={true}
                      animationDuration={650}
                    >
                      {breakdown.map((entry) => (
                        <Cell key={entry.category} fill={CATEGORY_COLORS[entry.category]} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number, name: string) => {
                        const pct = totalSeconds > 0 ? Math.round((value / totalSeconds) * 100) : 0;
                        return [`${formatDuration(value)} (${pct} %)`, name];
                      }}
                      contentStyle={{
                        backgroundColor: 'rgba(15, 23, 42, 0.94)',
                        backdropFilter: 'blur(8px)',
                        borderColor: 'rgba(255,255,255,0.12)',
                        borderRadius: '0.85rem',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Celkem</span>
                  <span className="text-base font-extrabold">{formatDurationCompact(totalSeconds)}</span>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {breakdown.map((item) => {
                  const pct = totalSeconds > 0 ? Math.round((item.durationSeconds / totalSeconds) * 100) : 0;
                  const CatIcon = CATEGORY_ICONS[item.category];
                  return (
                    <div
                      key={item.category}
                      className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl hover:bg-slate-100/70 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm"
                          style={{ backgroundColor: CATEGORY_COLORS[item.category] }}
                        />
                        <CatIcon className="w-3.5 h-3.5 text-slate-400" />
                        <span className="text-slate-700 dark:text-slate-200 font-medium">{item.category}</span>
                      </div>
                      <span className="text-slate-500 dark:text-slate-400 font-semibold">
                        {formatDurationCompact(item.durationSeconds)} ({pct} %)
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="lg:col-span-3 glass-card rounded-2xl p-5 flex flex-col animate-card-3">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="font-semibold text-base">Nejčastější aplikace a weby dnes</h3>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filtrovat…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-36 focus:w-44 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/60 pl-8 pr-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500 transition-all"
                />
              </div>
              {filteredActivities.length > 7 && (
                <button
                  onClick={() => setShowAllApps(!showAllApps)}
                  className="text-xs font-semibold text-cyan-500 hover:text-cyan-400 px-2 py-1 rounded-lg hover:bg-cyan-500/10 transition"
                >
                  {showAllApps ? 'Zobrazit méně' : `Vše (${filteredActivities.length})`}
                </button>
              )}
            </div>
          </div>

          {displayedActivities.length === 0 ? (
            <div className="text-sm text-slate-400 py-12 text-center">
              {activities.length === 0
                ? 'Tracker běží na pozadí. Za pár sekund se zde objeví první záznamy.'
                : 'Žádná aplikace neodpovídá hledání.'}
            </div>
          ) : (
            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
              {displayedActivities.map((act) => {
                const widthPct = Math.max(4, Math.round((act.durationSeconds / maxAppSec) * 100));
                const CatIcon = CATEGORY_ICONS[act.category];
                const isNewTab = /^(nová karta|new tab)$/i.test(act.appName);

                return (
                  <div
                    key={act.appName}
                    className="group p-2 -mx-1 rounded-xl hover:bg-slate-100/70 dark:hover:bg-white/[0.04] transition-all duration-200 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isNewTab ? (
                          <LayoutGrid className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : act.isWebsite ? (
                          <Globe className="w-4 h-4 text-cyan-400 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                        ) : (
                          <Monitor className="w-4 h-4 text-blue-400 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                        )}
                        <span className="font-semibold truncate">{act.appName}</span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border shrink-0 ${
                            CATEGORY_BADGE_CLASSES[act.category]
                          }`}
                        >
                          <CatIcon className="w-3 h-3" />
                          {act.category}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Quick Hover Actions */}
                        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity duration-150">
                          <select
                            title="Rychle změnit kategorii"
                            value={act.category}
                            onChange={(e) => void onQuickChangeCategory(act.appName, e.target.value as Category)}
                            className="rounded-lg border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-slate-900 px-1.5 py-0.5 text-[11px] focus:outline-none"
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>

                          <button
                            title="Navrhnout kategorii pomocí AI / kontextu"
                            disabled={suggestingApp === act.appName}
                            onClick={async () => {
                              setSuggestingApp(act.appName);
                              try {
                                await onQuickSuggestCategory(act.appName, act.windowTitle);
                              } finally {
                                setSuggestingApp(null);
                              }
                            }}
                            className="p-1 rounded-lg text-sky-400 hover:bg-sky-500/15 transition"
                          >
                            <Wand2 className={`w-3.5 h-3.5 ${suggestingApp === act.appName ? 'animate-spin' : ''}`} />
                          </button>

                          <button
                            title="Nastavit denní limit"
                            onClick={() => {
                              setEditingLimitApp(editingLimitApp === act.appName ? null : act.appName);
                              setQuickLimitMin(30);
                            }}
                            className="p-1 rounded-lg text-amber-400 hover:bg-amber-500/15 transition"
                          >
                            <ShieldPlus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums ml-1">
                          {formatDuration(act.durationSeconds)}
                        </span>
                      </div>
                    </div>

                    {editingLimitApp === act.appName && (
                      <div className="flex items-center gap-2 pt-1 animate-slide-down">
                        <span className="text-[11px] text-slate-400">Denní limit (min):</span>
                        <input
                          type="number"
                          min={5}
                          max={600}
                          value={quickLimitMin}
                          onChange={(e) => setQuickLimitMin(Number(e.target.value))}
                          className="w-16 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-950/70 px-2 py-0.5 text-xs"
                        />
                        <button
                          onClick={async () => {
                            await onQuickSetLimit(act.appName, quickLimitMin);
                            setEditingLimitApp(null);
                          }}
                          className="px-2.5 py-0.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold"
                        >
                          Uložit limit
                        </button>
                      </div>
                    )}

                    <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800/90 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700 ease-out"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: CATEGORY_COLORS[act.category],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Local Insights (100% offline) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-card-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 mb-1">Nejlepší okno pro soustředění</div>
          <div className="text-base font-bold text-sky-400">{localInsights.bestFocusWindow}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 mb-1">Nejčastější spouštěč rozptýlení</div>
          <div className="text-base font-bold text-amber-400">{localInsights.topDistractionTrigger}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400 mb-1">Bloky hluboké práce (15m+)</div>
          <div className="text-base font-bold text-emerald-400">{localInsights.deepWorkBlocksCount}</div>
        </div>
      </div>

      {/* Chytrý kouč produktivity */}
      <div className="relative overflow-hidden rounded-2xl border border-blue-500/30 bg-gradient-to-br from-blue-500/15 via-sky-500/10 to-cyan-500/10 backdrop-blur-xl p-5 shadow-lg shadow-blue-500/10 animate-card-4">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 via-sky-500 to-cyan-500 text-white flex items-center justify-center shadow-md shadow-blue-500/25">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="font-semibold text-base">Chytrý kouč produktivity</h3>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    coachMode === 'loading'
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                      : coachMode === 'ai'
                        ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300'
                        : 'border-slate-400/30 bg-slate-500/15 text-slate-300'
                  }`}
                >
                  {coachMode === 'loading'
                    ? 'Načítání…'
                    : coachMode === 'ai'
                      ? 'Aktivní AI'
                      : 'Offline pravidla'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Vyhodnocení produktivity, přepínání oken a limitů s konkrétním doporučením
              </p>
            </div>
          </div>

          <button
            onClick={onGenerateAiSummary}
            disabled={aiLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl brand-gradient-btn disabled:opacity-60 text-sm font-semibold"
          >
            <Sparkles className={`w-4 h-4 ${aiLoading ? 'animate-spin' : ''}`} />
            {aiLoading ? 'Vyhodnocuji dnešní den…' : 'Vygenerovat shrnutí dne'}
          </button>
        </div>

        {(coachInsight?.summary || aiSummary) ? (
          <div className="mt-3 rounded-xl bg-white/80 dark:bg-slate-950/70 backdrop-blur-md border border-slate-200/80 dark:border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-4 animate-slide-down">
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 flex-1 min-w-[240px]">
              {coachInsight?.summary ?? aiSummary}
            </p>
            {coachInsight && coachInsight.actionType !== 'none' && (
              <button
                onClick={() => onCoachAction(coachInsight)}
                className="shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md shadow-blue-500/20 active:scale-95 transition"
              >
                <Zap className="w-3.5 h-3.5" />
                {coachInsight.actionLabel}
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Klikněte na tlačítko výše a získejte stručné doporučení na míru pro zbytek dne.
          </p>
        )}
      </div>
    </div>
  );
};
