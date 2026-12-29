import React, { useEffect, useState } from 'react';
import { Maximize2, Pause, Play } from 'lucide-react';
import { DashboardData, TrackerStatus } from '../types';
import { formatDurationCompact } from '../utils/format';

export const MiniWidget: React.FC = () => {
  const [status, setStatus] = useState<TrackerStatus | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const load = async () => {
      const dash = await window.electronAPI.getDashboardData();
      setData(dash);
      setStatus(dash.status);
    };
    void load();
    const id = setInterval(() => void load(), 4000);
    const unsub = window.electronAPI.onTrackerStatus((st) => setStatus(st));
    return () => {
      clearInterval(id);
      unsub();
    };
  }, []);

  const handleHover = (next: boolean) => {
    setExpanded(next);
    void window.electronAPI.setMiniWidgetExpanded(next);
  };

  const activeApp = status?.currentActivity?.appName ?? 'Čekám na aktivitu…';
  const activeCat = status?.currentActivity?.category ?? '';
  const isPaused = status?.isPaused ?? false;
  const tempo = data?.contextScore?.tempoState ?? 'steady';

  // Find matching limit for active app or category
  const activeLimit = data?.limits.find(
    (l) =>
      l.enabled &&
      ((l.targetType === 'app' && l.targetName.toLowerCase() === activeApp.toLowerCase()) ||
        (l.targetType === 'category' && l.targetName === activeCat))
  );

  const remainingText = activeLimit
    ? `Zbývá ${formatDurationCompact(Math.max(0, activeLimit.dailyLimitMinutes * 60 - activeLimit.usedSecondsToday))}`
    : `Focus ${data?.contextScore?.focusScore ?? 0}/100`;

  const accentLine = isPaused
    ? 'bg-slate-400'
    : tempo === 'fragmented'
      ? 'bg-amber-400'
      : 'bg-sky-400';

  return (
    <div
      onMouseEnter={() => handleHover(true)}
      onMouseLeave={() => handleHover(false)}
      className="h-screen w-screen overflow-hidden select-none p-1"
    >
      <div className="h-full w-full rounded-2xl bg-[#090e1c]/90 backdrop-blur-2xl border border-white/15 shadow-2xl text-white flex flex-col justify-between overflow-hidden transition-all duration-200">
        {/* Colored top status line */}
        <div className={`h-1 w-full ${accentLine} transition-colors duration-500`} />

        {/* Compact bar */}
        <div className="px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isPaused ? 'bg-amber-400' : tempo === 'fragmented' ? 'bg-amber-400 animate-ping' : 'bg-sky-400'
              }`}
            />
            <span className="text-xs font-bold truncate">{activeApp}</span>
          </div>
          <span className="text-[11px] font-mono text-sky-300 shrink-0 tabular-nums">{remainingText}</span>
        </div>

        {/* Expanded controls on hover */}
        {expanded && (
          <div className="px-3.5 pb-3 pt-1 border-t border-white/10 space-y-2 animate-slide-down">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{activeCat || 'Sledování'}</span>
              <span>Přepnutí: {status?.switchesLastHour ?? 0}/hod</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => void window.electronAPI.togglePause()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
              >
                {isPaused ? <Play className="w-3 h-3 text-emerald-400" /> : <Pause className="w-3 h-3 text-amber-400" />}
                {isPaused ? 'Obnovit' : 'Pauza'}
              </button>
              <button
                onClick={() => void window.electronAPI.openMainWindow()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold transition"
              >
                <Maximize2 className="w-3 h-3" />
                Otevřít
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
