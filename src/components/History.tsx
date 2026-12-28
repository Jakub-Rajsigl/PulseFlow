import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Calendar, ChevronLeft, ChevronRight, Download, Globe, Monitor, Sparkles } from 'lucide-react';
import { DailyHistoryItem, DayDetails, HistoryReport } from '../types';
import { CATEGORY_BADGE_CLASSES, CATEGORY_COLORS, formatDuration, formatDurationCompact } from '../utils/format';

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateStr(d);
}

type RangePreset = '7' | '14' | '30' | 'custom';

export const History: React.FC = () => {
  const todayStr = toLocalDateStr(new Date());
  const [preset, setPreset] = useState<RangePreset>('7');
  const [startDate, setStartDate] = useState(() => shiftDate(todayStr, -6));
  const [endDate, setEndDate] = useState(todayStr);
  const [rangeHistory, setRangeHistory] = useState<DailyHistoryItem[]>([]);
  const [heatmapData, setHeatmapData] = useState<DailyHistoryItem[]>([]);

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [dayDetails, setDayDetails] = useState<DayDetails | null>(null);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<HistoryReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const loadRange = useCallback(async (start: string, end: string) => {
    const data = await window.electronAPI.getHistoryRange(start, end);
    setRangeHistory(data);
  }, []);

  const loadDay = useCallback(async (date: string) => {
    const details = await window.electronAPI.getDayDetails(date);
    setDayDetails(details);
  }, []);

  useEffect(() => {
    void loadRange(startDate, endDate);
  }, [startDate, endDate, loadRange]);

  useEffect(() => {
    void loadDay(selectedDate);
  }, [selectedDate, loadDay]);

  useEffect(() => {
    const hmStart = shiftDate(todayStr, -34);
    void window.electronAPI.getHistoryRange(hmStart, todayStr).then(setHeatmapData);
    void window.electronAPI.getAvailableDates().then(setAvailableDates);
  }, [todayStr]);

  const handlePresetChange = (next: RangePreset) => {
    setPreset(next);
    if (next !== 'custom') {
      const days = Number(next);
      setEndDate(todayStr);
      setStartDate(shiftDate(todayStr, -(days - 1)));
    }
  };

  const handleExportCsv = async () => {
    const ok = await window.electronAPI.exportCsv(startDate, endDate);
    if (ok) {
      setExportMsg('Exportováno do CSV');
      setTimeout(() => setExportMsg(null), 2500);
    }
  };

  const handleGenerateReport = async () => {
    setReportLoading(true);
    try {
      const report = await window.electronAPI.generateHistoryReport(startDate, endDate, selectedDate);
      setAiReport(report);
    } finally {
      setReportLoading(false);
    }
  };

  const chartData = rangeHistory.map((d) => {
    const dt = new Date(d.date + 'T00:00:00');
    const label = dt.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
    return {
      date: d.date,
      label,
      Produktivní: Math.round(d.productiveSeconds / 60),
      Neproduktivní: Math.round(d.unproductiveSeconds / 60),
      'Komunikace / Ostatní': Math.round(d.neutralSeconds / 60),
    };
  });

  const totalProd = rangeHistory.reduce((s, d) => s + d.productiveSeconds, 0);
  const totalUnprod = rangeHistory.reduce((s, d) => s + d.unproductiveSeconds, 0);
  const totalAll = rangeHistory.reduce((s, d) => s + d.totalSeconds, 0);

  const dayTotalSec = dayDetails?.activities.reduce((s, a) => s + a.durationSeconds, 0) ?? 0;
  const dayProdSec = dayDetails?.breakdown.find((b) => b.category === 'Práce / Studium')?.durationSeconds ?? 0;
  const dayProdPct = dayTotalSec > 0 ? Math.round((dayProdSec / dayTotalSec) * 100) : 0;
  const maxDayAppSec = dayDetails?.activities[0]?.durationSeconds ?? 1;

  const maxHeatmapSec = Math.max(1800, ...heatmapData.map((d) => d.totalSeconds));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest brand-gradient-text">Analytika</span>
          <h2 className="text-3xl font-extrabold tracking-tight mt-0.5">Historie a statistiky</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Prohlížejte libovolné období, starší dny a exportujte své statistiky
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/[0.08]">
            {(
              [
                { id: '7', label: '7 dní' },
                { id: '14', label: '14 dní' },
                { id: '30', label: '30 dní' },
                { id: 'custom', label: 'Vlastní' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => handlePresetChange(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  preset === item.id
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => void handleGenerateReport()}
            disabled={reportLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl brand-gradient-btn disabled:opacity-60 text-xs font-semibold"
          >
            <Sparkles className={`w-3.5 h-3.5 ${reportLoading ? 'animate-spin' : ''}`} />
            {reportLoading ? 'Generuji report…' : 'Shrnout den/týden pomocí AI'}
          </button>

          <button
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold active:scale-95 transition-all"
          >
            <Download className="w-3.5 h-3.5 text-indigo-500" />
            {exportMsg ?? 'Export CSV'}
          </button>
        </div>
      </div>

      {preset === 'custom' && (
        <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center gap-4 animate-slide-down">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Calendar className="w-4 h-4 text-indigo-500" />
            <span>Období od:</span>
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>do:</span>
            <input
              type="date"
              value={endDate}
              min={startDate}
              max={todayStr}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>
      )}

      {aiReport && (
        <div className="rounded-2xl border border-blue-500/30 bg-gradient-to-br from-blue-500/15 via-sky-500/10 to-cyan-500/10 backdrop-blur-xl p-5 space-y-4 animate-slide-down">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-sky-400" />
              <h3 className="font-semibold text-base">AI shrnutí období a dne</h3>
            </div>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                aiReport.mode === 'ai'
                  ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-400/30 bg-slate-500/15 text-slate-300'
              }`}
            >
              {aiReport.mode === 'ai' ? 'Aktivní AI' : 'Offline analýza'}
            </span>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{aiReport.summary}</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-white/70 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/[0.08] p-3">
              <div className="text-slate-400 mb-1">Hlavní žrout času</div>
              <div className="font-semibold text-rose-400">{aiReport.topTimeWaster}</div>
            </div>
            <div className="rounded-xl bg-white/70 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/[0.08] p-3">
              <div className="text-slate-400 mb-1">Nejlepší blok soustředění</div>
              <div className="font-semibold text-emerald-400">{aiReport.bestFocusBlock}</div>
            </div>
            <div className="rounded-xl bg-white/70 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/[0.08] p-3">
              <div className="text-slate-400 mb-1">1 tip na zítra</div>
              <div className="font-semibold text-sky-400">{aiReport.tipForTomorrow}</div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card-hover rounded-2xl p-4 animate-card-1">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Celkem za vybrané období</div>
          <div className="text-2xl font-bold tracking-tight">{formatDurationCompact(totalAll)}</div>
        </div>
        <div className="glass-card-hover rounded-2xl p-4 animate-card-2">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Produktivní čas</div>
          <div className="text-2xl font-bold tracking-tight text-indigo-500">{formatDurationCompact(totalProd)}</div>
        </div>
        <div className="glass-card-hover rounded-2xl p-4 animate-card-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Neproduktivní čas</div>
          <div className="text-2xl font-bold tracking-tight text-rose-500">{formatDurationCompact(totalUnprod)}</div>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5 animate-card-3">
        <h3 className="font-semibold text-base mb-4">Denní rozložení v minutách</h3>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              onClick={(state) => {
                const payload = state?.activePayload?.[0]?.payload as { date?: string } | undefined;
                if (payload?.date) setSelectedDate(payload.date);
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.22} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} unit=" m" />
              <Tooltip
                formatter={(value: number) => `${value} min`}
                contentStyle={{
                  backgroundColor: 'rgba(15, 23, 42, 0.92)',
                  backdropFilter: 'blur(8px)',
                  borderColor: 'rgba(255,255,255,0.1)',
                  borderRadius: '0.85rem',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="Produktivní" stackId="a" fill="#6366f1" animationDuration={650} />
              <Bar dataKey="Komunikace / Ostatní" stackId="a" fill="#10b981" animationDuration={650} />
              <Bar dataKey="Neproduktivní" stackId="a" fill="#ef4444" radius={[5, 5, 0, 0]} animationDuration={650} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5 animate-card-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-sm">Mapa aktivity za posledních 35 dní (kliknutím vyberete den)</h3>
          <span className="text-[11px] text-slate-400">{availableDates.length} zaznamenaných dnů celkem</span>
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-12 md:grid-cols-[repeat(35,minmax(0,1fr))] gap-1.5">
          {heatmapData.map((d) => {
            const ratio = d.totalSeconds / maxHeatmapSec;
            const isSelected = d.date === selectedDate;
            let bgClass = 'bg-slate-200/70 dark:bg-slate-800/70';
            if (d.totalSeconds > 0) {
              if (ratio > 0.7) bgClass = 'bg-indigo-500';
              else if (ratio > 0.4) bgClass = 'bg-indigo-500/70';
              else if (ratio > 0.15) bgClass = 'bg-indigo-500/45';
              else bgClass = 'bg-indigo-500/25';
            }

            return (
              <button
                key={d.date}
                onClick={() => setSelectedDate(d.date)}
                title={`${d.date}: ${formatDurationCompact(d.totalSeconds)}`}
                className={`h-6 rounded-md transition-all duration-200 hover:scale-110 ${bgClass} ${
                  isSelected ? 'ring-2 ring-white dark:ring-indigo-300 scale-110' : ''
                }`}
              />
            );
          })}
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200/70 dark:border-white/[0.06]">
          <div>
            <h3 className="font-semibold text-base">Detail konkrétního dne</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Vyberte libovolné starší datum nebo použijte šipky pro prohlížení po dnech
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 transition"
              title="Předchozí den"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              max={todayStr}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              onClick={() => {
                const next = shiftDate(selectedDate, 1);
                if (next <= todayStr) setSelectedDate(next);
              }}
              disabled={selectedDate >= todayStr}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 active:scale-95 transition"
              title="Následující den"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {dayDetails && dayDetails.activities.length > 0 ? (
          <>
            <div className="flex flex-wrap items-center gap-6 text-sm">
              <div>
                <span className="text-slate-400 text-xs">Celkový čas: </span>
                <span className="font-bold">{formatDuration(dayTotalSec)}</span>
              </div>
              <div>
                <span className="text-slate-400 text-xs">Produktivita: </span>
                <span className="font-bold text-indigo-500">{dayProdPct} %</span>
              </div>
              <div>
                <span className="text-slate-400 text-xs">Počet aplikací/webů: </span>
                <span className="font-bold">{dayDetails.activities.length}</span>
              </div>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {dayDetails.activities.map((act) => {
                const widthPct = Math.max(4, Math.round((act.durationSeconds / maxDayAppSec) * 100));
                return (
                  <div
                    key={act.appName}
                    className="p-2 rounded-xl hover:bg-slate-100/70 dark:hover:bg-white/[0.04] transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {act.isWebsite ? (
                          <Globe className="w-4 h-4 text-sky-400 shrink-0" />
                        ) : (
                          <Monitor className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className="font-medium truncate">{act.appName}</span>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border shrink-0 ${
                            CATEGORY_BADGE_CLASSES[act.category]
                          }`}
                        >
                          {act.category}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                        {formatDuration(act.durationSeconds)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800/90 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${widthPct}%`, backgroundColor: CATEGORY_COLORS[act.category] }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="py-8 text-center text-sm text-slate-400">
            Pro datum <strong>{new Date(selectedDate + 'T00:00:00').toLocaleDateString('cs-CZ')}</strong> nejsou v databázi žádné záznamy.
          </div>
        )}
      </div>
    </div>
  );
};
