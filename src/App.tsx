import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bell, X } from 'lucide-react';
import { Dashboard } from './components/Dashboard';
import { FOCUS_PRESETS, FocusPreset, FocusTimer } from './components/FocusTimer';
import { History } from './components/History';
import { Limits } from './components/Limits';
import { Settings } from './components/Settings';
import { Sidebar } from './components/Sidebar';
import {
  AppCategoryEntry,
  AppSettings,
  Category,
  DailyHistoryItem,
  DashboardData,
  DatabaseStats,
  DayDetails,
  LimitAlertEvent,
  NavTab,
  TrackerStatus,
} from './types';

declare global {
  interface Window {
    electronAPI: {
      getDashboardData: () => Promise<DashboardData>;
      getHistory: (days?: number) => Promise<DailyHistoryItem[]>;
      getHistoryRange: (startDate: string, endDate: string) => Promise<DailyHistoryItem[]>;
      getDayDetails: (date: string) => Promise<DayDetails>;
      getAvailableDates: () => Promise<string[]>;
      getDbStats: () => Promise<DatabaseStats>;
      exportCsv: (startDate: string, endDate: string) => Promise<boolean>;
      notifyFocusComplete: (mode: 'work' | 'break', minutes: number) => Promise<void>;
      upsertLimit: (
        targetType: 'app' | 'category',
        targetName: string,
        dailyLimitMinutes: number
      ) => Promise<DashboardData['limits']>;
      deleteLimit: (id: number) => Promise<DashboardData['limits']>;
      toggleLimit: (id: number, enabled: boolean) => Promise<DashboardData['limits']>;
      snoozeLimit: (id: number, minutes?: number) => Promise<void>;
      getSettings: () => Promise<AppSettings>;
      updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
      getAppCategories: () => Promise<AppCategoryEntry[]>;
      setAppCategory: (appName: string, category: Category) => Promise<AppCategoryEntry[]>;
      generateAiSummary: () => Promise<{ summary: string }>;
      togglePause: () => Promise<boolean>;
      onTrackerStatus: (callback: (status: TrackerStatus) => void) => () => void;
      onLimitAlert: (callback: (alert: LimitAlertEvent) => void) => () => void;
      onDistractionAlert: (callback: (switchesCount: number) => void) => () => void;
    };
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [data, setData] = useState<DashboardData | null>(null);
  const [appCategories, setAppCategories] = useState<AppCategoryEntry[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [activeAlert, setActiveAlert] = useState<LimitAlertEvent | null>(null);
  const [distractionBanner, setDistractionBanner] = useState<number | null>(null);

  const [focusPreset, setFocusPreset] = useState<FocusPreset>(FOCUS_PRESETS[0]);
  const [focusMode, setFocusMode] = useState<'work' | 'break'>('work');
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusSecondsLeft, setFocusSecondsLeft] = useState(FOCUS_PRESETS[0].workMinutes * 60);
  const [completedSessions, setCompletedSessions] = useState(0);

  const focusTotalSeconds =
    (focusMode === 'work' ? focusPreset.workMinutes : focusPreset.breakMinutes) * 60;

  useEffect(() => {
    if (!focusRunning) return;
    const id = setInterval(() => {
      setFocusSecondsLeft((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          const finishedMinutes = focusMode === 'work' ? focusPreset.workMinutes : focusPreset.breakMinutes;
          void window.electronAPI.notifyFocusComplete(focusMode, finishedMinutes);
          if (focusMode === 'work') {
            setCompletedSessions((c) => c + 1);
            setFocusMode('break');
            return focusPreset.breakMinutes * 60;
          } else {
            setFocusMode('work');
            return focusPreset.workMinutes * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [focusRunning, focusMode, focusPreset]);

  const refreshAll = useCallback(async () => {
    const [dash, cats] = await Promise.all([
      window.electronAPI.getDashboardData(),
      window.electronAPI.getAppCategories(),
    ]);
    setData(dash);
    setAppCategories(cats);
  }, []);

  useEffect(() => {
    void refreshAll();
    const timer = setInterval(() => {
      void refreshAll();
    }, 5000);

    const unsubStatus = window.electronAPI.onTrackerStatus((status) => {
      setData((prev) => (prev ? { ...prev, status } : prev));
    });

    const unsubAlert = window.electronAPI.onLimitAlert((alert) => {
      setActiveAlert(alert);
    });

    const unsubDistraction = window.electronAPI.onDistractionAlert((count) => {
      setDistractionBanner(count);
    });

    return () => {
      clearInterval(timer);
      unsubStatus();
      unsubAlert();
      unsubDistraction();
    };
  }, [refreshAll]);

  const theme = data?.settings.theme ?? 'dark';
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const handleToggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    const updated = await window.electronAPI.updateSettings({ theme: next });
    setData((prev) => (prev ? { ...prev, settings: updated } : prev));
  };

  const handleTogglePause = async () => {
    const paused = await window.electronAPI.togglePause();
    setData((prev) => (prev ? { ...prev, status: { ...prev.status, isPaused: paused } } : prev));
  };

  const handleGenerateSummary = async () => {
    setAiLoading(true);
    try {
      const res = await window.electronAPI.generateAiSummary();
      setData((prev) => (prev ? { ...prev, aiSummary: res.summary } : prev));
    } finally {
      setAiLoading(false);
    }
  };

  if (!data) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#060913] text-slate-300 text-sm">
        Načítám PulseFlow…
      </div>
    );
  }

  const focusBadge = focusRunning
    ? `${String(Math.floor(focusSecondsLeft / 60)).padStart(2, '0')}:${String(focusSecondsLeft % 60).padStart(2, '0')}`
    : null;

  return (
    <div className="relative h-screen flex overflow-hidden bg-[#f4f6fb] dark:bg-[#060913] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="animate-float-slow absolute -top-28 -left-24 w-[28rem] h-[28rem] rounded-full bg-blue-600/20 dark:bg-blue-600/20 blur-3xl" />
        <div
          className="animate-float-slow absolute bottom-0 right-10 w-[30rem] h-[30rem] rounded-full bg-sky-500/15 dark:bg-sky-600/15 blur-3xl"
          style={{ animationDelay: '-5s' }}
        />
        <div
          className="animate-float-slow absolute top-1/3 left-1/2 w-80 h-80 rounded-full bg-cyan-500/15 dark:bg-cyan-500/15 blur-3xl"
          style={{ animationDelay: '-9s' }}
        />
      </div>

      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        status={data.status}
        theme={theme}
        onToggleTheme={() => void handleToggleTheme()}
        onTogglePause={() => void handleTogglePause()}
        focusBadge={focusBadge}
      />

      <main className="relative z-10 flex-1 overflow-y-auto p-6 lg:p-8">
        <div className="max-w-6xl mx-auto space-y-5">
          {activeAlert && (
            <div
              className={`animate-slide-down rounded-2xl border backdrop-blur-xl p-4 flex items-center justify-between gap-4 ${
                activeAlert.level === '100'
                  ? 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-200'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <div className="text-sm">
                  <span className="font-semibold">
                    {activeAlert.level === '100'
                      ? `Limit dosažen: ${activeAlert.targetName}`
                      : `Blížíte se k limitu: ${activeAlert.targetName}`}
                  </span>{' '}
                  ({activeAlert.usedMinutes} / {activeAlert.limitMinutes} min). Doporučujeme dát si pauzu.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeAlert.level === '100' && (
                  <button
                    onClick={async () => {
                      await window.electronAPI.snoozeLimit(activeAlert.ruleId, 15);
                      setActiveAlert(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-black/10 dark:bg-white/15 hover:bg-black/20 dark:hover:bg-white/25 text-xs font-medium active:scale-95 transition"
                  >
                    Připomenout za 15 min
                  </button>
                )}
                <button
                  onClick={() => setActiveAlert(null)}
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {distractionBanner !== null && (
            <div className="animate-slide-down rounded-2xl border border-purple-500/40 bg-purple-500/15 backdrop-blur-xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-sm">
                <Bell className="w-5 h-5 text-purple-500 dark:text-purple-300 shrink-0" />
                <span>
                  <strong>Detekována roztěkanost:</strong> Přepnuli jste okno {distractionBanner}× za poslední 3 minuty.
                  Krátká pauza pomůže obnovit soustředění.
                </span>
              </div>
              <button
                onClick={() => setDistractionBanner(null)}
                className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div key={activeTab} className="animate-page-enter">
            {activeTab === 'dashboard' && (
              <Dashboard
                activities={data.activities}
                breakdown={data.breakdown}
                limits={data.limits}
                status={data.status}
                aiSummary={data.aiSummary}
                aiLoading={aiLoading}
                yesterday={data.yesterday}
                onGenerateAiSummary={() => void handleGenerateSummary()}
              />
            )}

            {activeTab === 'focus' && (
              <FocusTimer
                mode={focusMode}
                isRunning={focusRunning}
                secondsLeft={focusSecondsLeft}
                totalSeconds={focusTotalSeconds}
                selectedPresetId={focusPreset.id}
                completedSessions={completedSessions}
                onToggleRun={() => setFocusRunning((r) => !r)}
                onReset={() => {
                  setFocusRunning(false);
                  setFocusSecondsLeft(
                    (focusMode === 'work' ? focusPreset.workMinutes : focusPreset.breakMinutes) * 60
                  );
                }}
                onSelectPreset={(preset) => {
                  setFocusPreset(preset);
                  setFocusRunning(false);
                  setFocusMode('work');
                  setFocusSecondsLeft(preset.workMinutes * 60);
                }}
                onSwitchMode={(nextMode) => {
                  setFocusRunning(false);
                  setFocusMode(nextMode);
                  setFocusSecondsLeft(
                    (nextMode === 'work' ? focusPreset.workMinutes : focusPreset.breakMinutes) * 60
                  );
                }}
              />
            )}

            {activeTab === 'limits' && (
              <Limits
                limits={data.limits}
                activities={data.activities}
                onUpsertLimit={async (t, n, m) => {
                  const updated = await window.electronAPI.upsertLimit(t, n, m);
                  setData((prev) => (prev ? { ...prev, limits: updated } : prev));
                }}
                onDeleteLimit={async (id) => {
                  const updated = await window.electronAPI.deleteLimit(id);
                  setData((prev) => (prev ? { ...prev, limits: updated } : prev));
                }}
                onToggleLimit={async (id, enabled) => {
                  const updated = await window.electronAPI.toggleLimit(id, enabled);
                  setData((prev) => (prev ? { ...prev, limits: updated } : prev));
                }}
              />
            )}

            {activeTab === 'history' && <History />}

            {activeTab === 'settings' && (
              <Settings
                settings={data.settings}
                appCategories={appCategories}
                onSaveSettings={async (partial) => {
                  const updated = await window.electronAPI.updateSettings(partial);
                  setData((prev) => (prev ? { ...prev, settings: updated } : prev));
                }}
                onSetAppCategory={async (appName, category) => {
                  const updated = await window.electronAPI.setAppCategory(appName, category);
                  setAppCategories(updated);
                  await refreshAll();
                }}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
