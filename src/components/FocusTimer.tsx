import React from 'react';
import { Award, Coffee, Flame, Pause, Play, Rocket, RotateCcw, Zap } from 'lucide-react';

export interface FocusPreset {
  id: string;
  label: string;
  workMinutes: number;
  breakMinutes: number;
}

export const FOCUS_PRESETS: FocusPreset[] = [
  { id: 'pomodoro', label: 'Pomodoro', workMinutes: 25, breakMinutes: 5 },
  { id: 'deep', label: 'Hluboká práce', workMinutes: 50, breakMinutes: 10 },
  { id: 'sprint', label: 'Rychlý sprint', workMinutes: 15, breakMinutes: 3 },
  { id: 'ultra', label: 'Maraton', workMinutes: 90, breakMinutes: 15 },
];

const PRESET_ICONS: Record<string, React.FC<{ className?: string }>> = {
  pomodoro: Flame,
  deep: Zap,
  sprint: Rocket,
  ultra: Award,
};

interface FocusTimerProps {
  mode: 'work' | 'break';
  isRunning: boolean;
  secondsLeft: number;
  totalSeconds: number;
  selectedPresetId: string;
  completedSessions: number;
  onToggleRun: () => void;
  onReset: () => void;
  onSelectPreset: (preset: FocusPreset) => void;
  onSwitchMode: (mode: 'work' | 'break') => void;
}

export const FocusTimer: React.FC<FocusTimerProps> = ({
  mode,
  isRunning,
  secondsLeft,
  totalSeconds,
  selectedPresetId,
  completedSessions,
  onToggleRun,
  onReset,
  onSelectPreset,
  onSwitchMode,
}) => {
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const progress = totalSeconds > 0 ? (totalSeconds - secondsLeft) / totalSeconds : 0;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest brand-gradient-text">Pomodoro Studio</span>
        <h2 className="text-3xl font-extrabold tracking-tight mt-0.5">Režim soustředění</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Časovač hluboké práce pro maximální výkon bez rozptylování
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="relative overflow-hidden lg:col-span-2 glass-card rounded-3xl p-8 flex flex-col items-center justify-center animate-card-1">
          <div
            className={`pointer-events-none absolute w-64 h-64 rounded-full blur-3xl opacity-20 ${
              mode === 'work' ? 'bg-blue-500' : 'bg-emerald-500'
            }`}
          />

          <div className="relative z-10 inline-flex p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-950/70 border border-slate-200/60 dark:border-white/[0.08] mb-8">
            <button
              onClick={() => onSwitchMode('work')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 ${
                mode === 'work'
                  ? 'brand-gradient-btn'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Soustředění
            </button>
            <button
              onClick={() => onSwitchMode('break')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 ${
                mode === 'break'
                  ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-white shadow-md shadow-emerald-500/25'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Coffee className="w-3.5 h-3.5" />
              Přestávka
            </button>
          </div>

          <div className="relative z-10 w-64 h-64 flex items-center justify-center mb-8">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 260 260">
              <circle
                cx="130"
                cy="130"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                className="text-slate-200/70 dark:text-slate-800/80"
              />
              <circle
                cx="130"
                cy="130"
                r={radius}
                fill="none"
                stroke={mode === 'work' ? 'url(#focusWorkGrad)' : 'url(#focusBreakGrad)'}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-700 ease-out"
              />
              <defs>
                <linearGradient id="focusWorkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#2563eb" />
                  <stop offset="50%" stopColor="#0ea5e9" />
                  <stop offset="100%" stopColor="#06b6d4" />
                </linearGradient>
                <linearGradient id="focusBreakGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#06b6d4" />
                </linearGradient>
              </defs>
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-5xl font-extrabold tracking-tight tabular-nums">{timeStr}</span>
              <span className="text-xs font-semibold uppercase tracking-widest text-slate-400 mt-2">
                {mode === 'work' ? (isRunning ? 'Hluboká práce' : 'Připraveno') : isRunning ? 'Odpočinek' : 'Pauza'}
              </span>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-3">
            <button
              onClick={onToggleRun}
              className={`inline-flex items-center gap-2.5 px-7 py-3 rounded-2xl text-white text-sm font-semibold shadow-lg active:scale-95 transition-all duration-200 ${
                mode === 'work'
                  ? 'brand-gradient-btn'
                  : 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 shadow-emerald-500/25'
              }`}
            >
              {isRunning ? (
                <>
                  <Pause className="w-4 h-4" /> Pozastavit
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" /> Spustit
                </>
              )}
            </button>

            <button
              onClick={onReset}
              title="Resetovat časovač"
              className="p-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/10 active:scale-95 transition-all duration-200"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="relative overflow-hidden glass-card rounded-2xl p-5 animate-card-2">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400" />
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 pt-1">Dokončené bloky dnes</div>
            <div className="text-3xl font-extrabold tracking-tight brand-gradient-text">{completedSessions}</div>
            <p className="text-xs text-slate-400 mt-1">
              Každý dokončený blok vás přibližuje ke stabilnímu návyku soustředění.
            </p>
          </div>

          <div className="glass-card rounded-2xl p-5 space-y-2.5 animate-card-3">
            <h3 className="font-semibold text-sm mb-2">Přednastavené režimy</h3>
            {FOCUS_PRESETS.map((preset) => {
              const active = selectedPresetId === preset.id;
              const Icon = PRESET_ICONS[preset.id] ?? Flame;
              return (
                <button
                  key={preset.id}
                  onClick={() => onSelectPreset(preset)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left text-sm transition-all duration-200 active:scale-[0.98] ${
                    active
                      ? 'bg-gradient-to-r from-blue-500/20 to-cyan-500/20 border border-sky-400/40 text-slate-900 dark:text-white font-semibold'
                      : 'border border-transparent hover:bg-slate-100/70 dark:hover:bg-white/[0.04] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                    {preset.label}
                  </span>
                  <span className="text-xs text-slate-400">
                    {preset.workMinutes} / {preset.breakMinutes} min
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
