import React from 'react';
import {
  Activity,
  BarChart3,
  Flame,
  Moon,
  Pause,
  Play,
  Settings as SettingsIcon,
  ShieldAlert,
  SlidersHorizontal,
  Sprout,
  Sun,
  Sunrise,
} from 'lucide-react';
import { AppSettings, ContextScoreResult, FlowStreakResult, NavTab, TrackerStatus } from '../types';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  status: TrackerStatus | null;
  themeMode: AppSettings['themeMode'];
  onCycleThemeMode: () => void;
  onOpenAppearance: () => void;
  onTogglePause: () => void;
  focusBadge?: string | null;
  contextScore?: ContextScoreResult;
  flowStreak?: FlowStreakResult;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Přehled', icon: Activity },
  { id: 'focus', label: 'Soustředění', icon: Flame },
  { id: 'limits', label: 'Limity a pravidla', icon: ShieldAlert },
  { id: 'history', label: 'Historie a statistiky', icon: BarChart3 },
  { id: 'settings', label: 'Nastavení', icon: SettingsIcon },
];

const THEME_LABELS: Record<AppSettings['themeMode'], string> = {
  auto: 'Režim: Auto (denní doba)',
  dark: 'Režim: Hluboký tmavý (OLED)',
  warm: 'Režim: Teplejší odpolední',
  light: 'Režim: Světlý denní',
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  status,
  themeMode,
  onCycleThemeMode,
  onOpenAppearance,
  onTogglePause,
  focusBadge,
  contextScore,
  flowStreak,
}) => {
  const isPaused = status?.isPaused ?? false;
  const isAfk = status?.isAfk ?? false;
  const tempo = contextScore?.tempoState ?? 'steady';

  const waveClass = isPaused
    ? ''
    : tempo === 'fragmented'
      ? 'pulse-wave-fast'
      : 'pulse-wave-calm';

  const stageEmoji =
    flowStreak?.stage === 'flourish'
      ? '🌳'
      : flowStreak?.stage === 'bloom'
        ? '🌸'
        : flowStreak?.stage === 'sprout'
          ? '🌿'
          : '🌱';

  return (
    <aside className="relative z-10 w-64 shrink-0 border-r border-slate-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-[#070a14]/85 backdrop-blur-2xl flex flex-col justify-between p-4 select-none">
      <div>
        <div className="flex items-center justify-between px-1.5 mb-7">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-lg ring-1 ring-white/25 transition-all duration-500 ${
                isPaused
                  ? 'bg-slate-600 shadow-slate-500/20'
                  : tempo === 'fragmented'
                    ? 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-500/30'
                    : 'bg-gradient-to-br from-blue-600 via-sky-500 to-cyan-400 shadow-blue-500/30'
              }`}
            >
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline className={waveClass} points="2 12 6 12 9 4 15 20 18 12 22 12" />
              </svg>
            </div>
            <div>
              <h1 className="font-extrabold text-lg tracking-tight leading-none brand-gradient-text">
                PulseFlow
              </h1>
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                Focus & Flow
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={onOpenAppearance}
              title="Přizpůsobit vzhled aplikace"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 active:scale-95 transition-all duration-200"
            >
              <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            </button>
            <button
              onClick={onCycleThemeMode}
              title={THEME_LABELS[themeMode]}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 active:scale-95 transition-all duration-200"
            >
              {themeMode === 'light' ? (
                <Sun className="w-4 h-4 text-amber-500" />
              ) : themeMode === 'warm' ? (
                <Sunrise className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-sky-400" />
              )}
            </button>
          </div>
        </div>

        <nav className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`group relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 active:scale-[0.98] ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 text-white shadow-lg shadow-blue-500/25 ring-1 ring-white/20'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] hover:translate-x-0.5'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                    active ? 'scale-110 text-white' : 'group-hover:scale-110 group-hover:text-cyan-400'
                  }`}
                />
                <span>{item.label}</span>
                {item.id === 'focus' && focusBadge && (
                  <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/25 tabular-nums">
                    {focusBadge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2.5">
        {/* Flow Streak & Focus Score Mini Reward */}
        {flowStreak && (
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-100/70 dark:bg-slate-950/60 px-3.5 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-base" title={flowStreak.label}>
                {stageEmoji}
              </span>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Flow Streak</div>
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {flowStreak.streakDays} {flowStreak.streakDays === 1 ? 'den' : flowStreak.streakDays >= 2 && flowStreak.streakDays <= 4 ? 'dny' : 'dnů'}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 justify-end">
                <Sprout className="w-3 h-3 text-emerald-400" /> Score
              </div>
              <div className="text-sm font-extrabold text-sky-500 tabular-nums">
                {contextScore?.focusScore ?? 0}/100
              </div>
            </div>
          </div>
        )}

        {/* Live Tracker Card */}
        <div className="rounded-2xl border border-blue-500/20 dark:border-sky-500/20 bg-gradient-to-br from-slate-100/80 to-white/60 dark:from-slate-900/90 dark:to-slate-950/80 backdrop-blur-md p-3.5 space-y-2.5 shadow-sm transition-all duration-300 hover:border-sky-400/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                {!isPaused && !isAfk && (
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      tempo === 'fragmented' ? 'bg-amber-400' : 'bg-sky-400'
                    }`}
                  />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    isPaused
                      ? 'bg-slate-400'
                      : isAfk
                        ? 'bg-slate-400'
                        : tempo === 'fragmented'
                          ? 'bg-amber-400'
                          : 'bg-sky-400'
                  }`}
                />
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {isPaused ? 'Pozastaveno' : isAfk ? 'AFK' : tempo === 'fragmented' ? 'Roztěkano' : 'Hluboké flow'}
              </span>
            </div>
            <button
              onClick={onTogglePause}
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-white/90 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 shadow-sm active:scale-95 transition-all duration-200"
            >
              {isPaused ? (
                <>
                  <Play className="w-3 h-3 text-emerald-500" /> Obnovit
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3 text-amber-500" /> Pauza
                </>
              )}
            </button>
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
            {status?.currentActivity ? (
              <>
                <div className="font-semibold truncate">{status.currentActivity.appName}</div>
                <div className="text-[11px] text-sky-600 dark:text-sky-400 truncate font-medium">
                  {status.currentActivity.category}
                </div>
              </>
            ) : (
              <span className="text-slate-400">Čekám na aktivní okno…</span>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
