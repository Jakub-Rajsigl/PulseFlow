import React, { useState } from 'react';
import { Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { ActivitySummaryItem, CATEGORIES, LimitRule } from '../types';
import { formatDurationCompact } from '../utils/format';

interface LimitsProps {
  limits: LimitRule[];
  activities: ActivitySummaryItem[];
  onUpsertLimit: (targetType: 'app' | 'category', targetName: string, dailyLimitMinutes: number) => Promise<void>;
  onDeleteLimit: (id: number) => Promise<void>;
  onToggleLimit: (id: number, enabled: boolean) => Promise<void>;
}

export const Limits: React.FC<LimitsProps> = ({
  limits,
  activities,
  onUpsertLimit,
  onDeleteLimit,
  onToggleLimit,
}) => {
  const [targetType, setTargetType] = useState<'app' | 'category'>('app');
  const [targetName, setTargetName] = useState('');
  const [minutes, setMinutes] = useState(45);
  const [saving, setSaving] = useState(false);

  const knownApps = Array.from(new Set(activities.map((a) => a.appName)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = targetType === 'category' ? targetName || CATEGORIES[1] : targetName.trim();
    if (!finalName || minutes < 1) return;

    setSaving(true);
    try {
      await onUpsertLimit(targetType, finalName, minutes);
      if (targetType === 'app') setTargetName('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest brand-gradient-text">Ochrana času</span>
        <h2 className="text-3xl font-extrabold tracking-tight mt-0.5">Limity a pravidla</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Nastavte si denní limity pro konkrétní aplikace, weby nebo celé kategorie. Při 80 % a 100 % obdržíte upozornění.
        </p>
      </div>

      {/* Add / Edit Limit Form */}
      <form onSubmit={handleSubmit} className="glass-card rounded-2xl p-5 animate-card-1">
        <h3 className="font-semibold text-base mb-4">Přidat nebo upravit denní limit</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Typ cíle</label>
            <select
              value={targetType}
              onChange={(e) => {
                const nextType = e.target.value as 'app' | 'category';
                setTargetType(nextType);
                setTargetName(nextType === 'category' ? 'Hry' : '');
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
            >
              <option value="app">Aplikace / Web</option>
              <option value="category">Celá kategorie</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              {targetType === 'app' ? 'Název aplikace nebo webu (např. YouTube)' : 'Kategorie'}
            </label>
            {targetType === 'category' ? (
              <select
                value={targetName || 'Hry'}
                onChange={(e) => setTargetName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  type="text"
                  list="known-apps-list"
                  placeholder="např. YouTube, Instagram, Steam…"
                  value={targetName}
                  onChange={(e) => setTargetName(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                />
                <datalist id="known-apps-list">
                  {knownApps.map((app) => (
                    <option key={app} value={app} />
                  ))}
                </datalist>
              </>
            )}
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Limit (min)</label>
              <input
                type="number"
                min={1}
                max={1440}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                required
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="self-end inline-flex items-center gap-1.5 px-4 py-2 rounded-xl brand-gradient-btn text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Uložit
            </button>
          </div>
        </div>
      </form>

      {/* Active Limits List */}
      <div className="space-y-3">
        {limits.length === 0 ? (
          <div className="glass-card rounded-2xl border-dashed p-10 text-center text-sm text-slate-400 animate-card-2">
            <ShieldAlert className="w-8 h-8 mx-auto mb-2 opacity-50" />
            Zatím nemáte nastavené žádné denní limity.
          </div>
        ) : (
          limits.map((rule) => {
            const limitSec = rule.dailyLimitMinutes * 60;
            const pct = Math.min(100, Math.round((rule.usedSecondsToday / limitSec) * 100));
            const remainingSec = Math.max(0, limitSec - rule.usedSecondsToday);
            const barColor =
              pct >= 100
                ? 'bg-gradient-to-r from-red-500 to-rose-500'
                : pct >= 80
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-500';

            return (
              <div
                key={rule.id}
                className={`glass-card-hover rounded-2xl p-4 ${!rule.enabled ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center justify-between gap-4 mb-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-base">{rule.targetName}</span>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                      {rule.targetType === 'app' ? 'Aplikace / Web' : 'Kategorie'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {formatDurationCompact(rule.usedSecondsToday)} / {rule.dailyLimitMinutes} min ({pct} %)
                    </span>
                    <button
                      onClick={() => void onToggleLimit(rule.id, !rule.enabled)}
                      className={`text-xs px-2.5 py-1 rounded-lg font-medium active:scale-95 transition-all duration-200 ${
                        rule.enabled
                          ? 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {rule.enabled ? 'Aktivní' : 'Vypnuto'}
                    </button>
                    <button
                      onClick={() => void onDeleteLimit(rule.id)}
                      title="Smazat limit"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 active:scale-90 transition-all duration-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800/90 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ease-out ${barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="mt-1.5 text-xs text-slate-400">
                  {pct >= 100
                    ? 'Denní limit byl dosažen!'
                    : `Zbývá ${formatDurationCompact(remainingSec)}`}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
