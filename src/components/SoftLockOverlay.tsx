import React, { useEffect, useState } from 'react';
import { Coffee, Clock, Wind } from 'lucide-react';
import { LimitAlertEvent } from '../types';

interface SoftLockOverlayProps {
  alert: LimitAlertEvent;
  onSnooze: () => void;
  onTakeBreak: () => void;
  onDismiss: () => void;
}

export const SoftLockOverlay: React.FC<SoftLockOverlayProps> = ({
  alert,
  onSnooze,
  onTakeBreak,
  onDismiss,
}) => {
  const [phaseIdx, setPhaseIdx] = useState(0);
  const phases = ['Nádech (4 s)', 'Zadržet (4 s)', 'Výdech (4 s)'];

  useEffect(() => {
    const id = setInterval(() => {
      setPhaseIdx((p) => (p + 1) % 3);
    }, 4000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xl grayscale-[40%] p-6 animate-page-enter">
      <div className="max-w-md w-full rounded-3xl border border-white/15 bg-slate-900/90 p-7 text-center shadow-2xl space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-semibold">
          <Wind className="w-3.5 h-3.5" />
          Soft Lock • Denní limit dosažen
        </div>

        <div>
          <h3 className="text-xl font-bold text-white">{alert.targetName}</h3>
          <p className="text-sm text-slate-300 mt-1">
            Strávil jsi zde {alert.usedMinutes} z {alert.limitMinutes} minut. Než budeš pokračovat, zkus krátký nádech a výdech.
          </p>
        </div>

        {/* Interactive 4-4-4 Breathing Circle */}
        <div className="py-4 flex flex-col items-center justify-center">
          <div className="relative w-32 h-32 flex items-center justify-center">
            <div className="animate-breath absolute inset-0 rounded-full bg-gradient-to-br from-sky-500/30 to-cyan-400/20 border border-sky-400/40" />
            <span className="relative z-10 text-xs font-semibold text-sky-200">{phases[phaseIdx]}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={onTakeBreak}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition"
          >
            <Coffee className="w-4 h-4" />
            Dát si 5m pauzu
          </button>
          <button
            onClick={onSnooze}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-sm font-medium transition"
          >
            <Clock className="w-4 h-4" />
            Odložit o 15 min
          </button>
        </div>

        <button
          onClick={onDismiss}
          className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4 transition"
        >
          Rozumím, vrátit se k přehledu
        </button>
      </div>
    </div>
  );
};
