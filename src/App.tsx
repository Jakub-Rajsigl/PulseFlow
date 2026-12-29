import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bell, Lock, Settings as GearIcon, X } from 'lucide-react';
import { AppearanceDrawer } from './components/AppearanceDrawer';
import { Dashboard } from './components/Dashboard';
import { FOCUS_PRESETS, FocusPreset, FocusTimer } from './components/FocusTimer';
import { History } from './components/History';
import { Limits } from './components/Limits';
import { MiniWidget } from './components/MiniWidget';
import { Settings } from './components/Settings';
import { Sidebar } from './components/Sidebar';
import {
  applyAppearanceToRoot,
  DEFAULT_APPEARANCE,
  loadAppearanceStore,
  ResolvedThemeKey,
  saveAppearanceStore,
} from './utils/appearance';
import { SoftLockOverlay } from './components/SoftLockOverlay';
import {
  AppCategoryEntry,
  AppSettings,
  Category,
  CoachInsight,
  DailyHistoryItem,
  DashboardData,
  DatabaseStats,
  DayDetails,
  FlowGuardAlert,
  HistoryReport,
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
      exportJson: () => Promise<boolean>;
      importJson: () => Promise<{ importedActivities: number; importedCategories: number; importedLimits: number } | null>;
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
      generateCoachInsight: () => Promise<CoachInsight>;
      suggestAppCategory: (
        appName: string,
        windowTitle?: string
      ) => Promise<{ category: Category; source: 'ai' | 'local'; reason: string }>;
      generateHistoryReport: (startDate: string, endDate: string, selectedDate: string) => Promise<HistoryReport>;
      snoozeFlowGuard: (minutes?: number) => Promise<void>;
      togglePause: () => Promise<boolean>;
      onTrackerStatus: (callback: (status: TrackerStatus) => void) => () => void;
      onLimitAlert: (callback: (alert: LimitAlertEvent) => void) => () => void;
      onDistractionAlert: (callback: (switchesCount: number) => void) => () => void;
      onFlowGuardAlert: (callback: (alert: FlowGuardAlert) => void) => () => void;
    };
  }
}

export function App() {
  if (typeof window !== 'undefined' && window.location.hash === '#widget') {
    return <MiniWidget />;
  }

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [data, setData] = useState<DashboardData | null>(null);
  const [appCategories, setAppCategories] = useState<AppCategoryEntry[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [coachInsight, setCoachInsight] = useState<CoachInsight | null>(null);
  const [activeAlert, setActiveAlert] = useState<LimitAlertEvent | null>(null);
  const [flowGuardAlert, setFlowGuardAlert] = useState<FlowGuardAlert | null>(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [appearanceStore, setAppearanceStore] = useState(() => loadAppearanceStore());
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedThemeKey>('dark');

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

    const unsubFlowGuard = window.electronAPI.onFlowGuardAlert((alert) => {
      setFlowGuardAlert(alert);
    });

    return () => {
      clearInterval(timer);
      unsubStatus();
      unsubAlert();
      unsubFlowGuard();
    };
  }, [refreshAll]);

  const themeMode = data?.settings.themeMode ?? 'auto';
  useEffect(() => {
    const applyThemeMode = () => {
      const root = document.documentElement;
      root.classList.remove('dark', 'warm');
      let resolved: ResolvedThemeKey = 'dark';
      if (themeMode === 'auto') {
        const h = new Date().getHours();
        if (h >= 6 && h < 15) resolved = 'light';
        else if (h >= 15 && h < 20) resolved = 'warm';
        else resolved = 'dark';
      } else {
        resolved = themeMode;
      }
      setResolvedTheme(resolved);
      if (resolved === 'dark') root.classList.add('dark');
      else if (resolved === 'warm') root.classList.add('dark', 'warm');
      applyAppearanceToRoot(appearanceStore[resolved], resolved === 'light');
    };
    applyThemeMode();
    const id = setInterval(applyThemeMode, 60000);
    return () => clearInterval(id);
  }, [themeMode, appearanceStore]);

  const handleCycleThemeMode = async () => {
    const order: Array<AppSettings['themeMode']> = ['auto', 'dark', 'warm', 'light'];
    const next = order[(order.indexOf(themeMode) + 1) % order.length];
    const updated = await window.electronAPI.updateSettings({ themeMode: next });
    setData((prev) => (prev ? { ...prev, settings: updated } : prev));
  };

  const handleTogglePause = async () => {
    const paused = await window.electronAPI.togglePause();
    setData((prev) => (prev ? { ...prev, status: { ...prev.status, isPaused: paused } } : prev));
  };

  const handleGenerateSummary = async () => {
    setAiLoading(true);
    try {
      const insight = await window.electronAPI.generateCoachInsight();
      setCoachInsight(insight);
      setData((prev) => (prev ? { ...prev, aiSummary: insight.summary } : prev));
    } finally {
      setAiLoading(false);
    }
  };

  const startFocusMinutes = (minutes: number, mode: 'work' | 'break' = 'work') => {
    setFocusMode(mode);
    setFocusSecondsLeft(minutes * 60);
    setFocusRunning(true);
    setActiveTab('focus');
  };

  const handleCoachAction = (insight: CoachInsight) => {
    if (insight.actionType === 'start_focus') {
      startFocusMinutes(25, 'work');
    } else if (insight.actionType === 'take_break') {
      startFocusMinutes(5, 'break');
    } else if (insight.actionType === 'set_limit') {
      setActiveTab('limits');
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
    <div className="relative h-screen flex overflow-hidden pf-app-bg transition-colors duration-300">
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
        themeMode={themeMode}
        onCycleThemeMode={() => void handleCycleThemeMode()}
        onOpenAppearance={() => setAppearanceOpen((o) => !o)}
        onTogglePause={() => void handleTogglePause()}
        focusBadge={focusBadge}
        contextScore={data.contextScore}
        flowStreak={data.flowStreak}
      />

      <main className="relative z-10 flex-1 overflow-y-auto p-6 lg:p-8">
        <button
          onClick={() => setAppearanceOpen((o) => !o)}
          title="Přizpůsobit vzhled (barvy, písmo, zaoblení, sklo)"
          className="fixed top-5 right-6 z-30 p-2.5 rounded-xl glass-card hover:scale-105 active:scale-95 transition-all"
        >
          <GearIcon className="w-4 h-4 text-sky-400" />
        </button>
        <div className="max-w-6xl mx-auto pf-main-stack">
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

          {/* Flow Guard Banner */}
          {flowGuardAlert && (
            <div className="animate-slide-down rounded-2xl border border-amber-500/40 bg-amber-500/15 backdrop-blur-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-sm">
                <Bell className="w-5 h-5 text-amber-400 shrink-0" />
                <span>
                  <strong>Flow Guard:</strong> {flowGuardAlert.message} Chceš se vrátit do soustředění?
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={async () => {
                    await window.electronAPI.snoozeFlowGuard(15);
                    setFlowGuardAlert(null);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-black/10 dark:bg-white/15 hover:bg-white/25 text-xs font-medium transition"
                >
                  Odložit o 15 min
                </button>
                <button
                  onClick={async () => {
                    await window.electronAPI.snoozeFlowGuard(25);
                    setFlowGuardAlert(null);
                    startFocusMinutes(25, 'work');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Zamknout na 25 min
                </button>
                <button
                  onClick={() => setFlowGuardAlert(null)}
                  className="p-1 rounded-lg hover:bg-white/10 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div key={activeTab} className="animate-page-enter">
            {activeTab === 'dashboard' && (
              <Dashboard
                activities={data.activities}
                breakdown={data.breakdown}
                limits={data.limits}
                status={data.status}
                coachInsight={coachInsight}
                aiSummary={data.aiSummary}
                aiLoading={aiLoading}
                hasApiKey={Boolean(data.settings.geminiApiKey)}
                privacyHideWindowTitles={data.settings.privacyHideWindowTitles}
                yesterday={data.yesterday}
                contextScore={data.contextScore}
                timeline={data.timeline}
                localInsights={data.localInsights}
                onGenerateAiSummary={() => void handleGenerateSummary()}
                onCoachAction={handleCoachAction}
                onQuickChangeCategory={async (appName, category) => {
                  const updated = await window.electronAPI.setAppCategory(appName, category);
                  setAppCategories(updated);
                  await refreshAll();
                }}
                onQuickSuggestCategory={async (appName, windowTitle) => {
                  await window.electronAPI.suggestAppCategory(appName, windowTitle);
                  await refreshAll();
                }}
                onQuickSetLimit={async (appName, minutes) => {
                  const updated = await window.electronAPI.upsertLimit('app', appName, minutes);
                  setData((prev) => (prev ? { ...prev, limits: updated } : prev));
                }}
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

      {/* Live Appearance Customizer Drawer */}
      <AppearanceDrawer
        isOpen={appearanceOpen}
        resolvedTheme={resolvedTheme}
        config={appearanceStore[resolvedTheme]}
        defaultConfig={DEFAULT_APPEARANCE[resolvedTheme]}
        onChange={(nextCfg) => {
          const nextStore = { ...appearanceStore, [resolvedTheme]: nextCfg };
          setAppearanceStore(nextStore);
          saveAppearanceStore(nextStore);
        }}
        onReset={() => {
          const nextStore = { ...appearanceStore, [resolvedTheme]: { ...DEFAULT_APPEARANCE[resolvedTheme] } };
          setAppearanceStore(nextStore);
          saveAppearanceStore(nextStore);
        }}
        onClose={() => setAppearanceOpen(false)}
      />

      {/* Soft Lock Breathing Overlay when daily limit reaches 100% */}
      {activeAlert && activeAlert.level === '100' && (
        <SoftLockOverlay
          alert={activeAlert}
          onSnooze={async () => {
            await window.electronAPI.snoozeLimit(activeAlert.ruleId, 15);
            setActiveAlert(null);
          }}
          onTakeBreak={() => {
            setActiveAlert(null);
            startFocusMinutes(5, 'break');
          }}
          onDismiss={() => setActiveAlert(null)}
        />
      )}
    </div>
  );
}

export default App;
