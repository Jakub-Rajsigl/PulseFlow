import { contextBridge, ipcRenderer } from 'electron';

export interface ElectronAPI {
  getDashboardData: () => Promise<unknown>;
  getHistory: (days?: number) => Promise<unknown>;
  getHistoryRange: (startDate: string, endDate: string) => Promise<unknown>;
  getDayDetails: (date: string) => Promise<unknown>;
  getAvailableDates: () => Promise<string[]>;
  getDbStats: () => Promise<unknown>;
  exportCsv: (startDate: string, endDate: string) => Promise<boolean>;
  exportJson: () => Promise<boolean>;
  importJson: () => Promise<{ importedActivities: number; importedCategories: number; importedLimits: number } | null>;
  notifyFocusComplete: (mode: 'work' | 'break', minutes: number) => Promise<void>;
  upsertLimit: (targetType: 'app' | 'category', targetName: string, dailyLimitMinutes: number) => Promise<unknown>;
  deleteLimit: (id: number) => Promise<unknown>;
  toggleLimit: (id: number, enabled: boolean) => Promise<unknown>;
  snoozeLimit: (id: number, minutes?: number) => Promise<void>;
  getSettings: () => Promise<unknown>;
  updateSettings: (partial: Record<string, unknown>) => Promise<unknown>;
  getAppCategories: () => Promise<unknown>;
  setAppCategory: (appName: string, category: string) => Promise<unknown>;
  generateAiSummary: () => Promise<{ summary: string }>;
  generateCoachInsight: () => Promise<unknown>;
  suggestAppCategory: (appName: string, windowTitle?: string) => Promise<unknown>;
  generateHistoryReport: (startDate: string, endDate: string, selectedDate: string) => Promise<unknown>;
  snoozeFlowGuard: (minutes?: number) => Promise<void>;
  setMiniWidgetExpanded: (expanded: boolean) => Promise<void>;
  openMainWindow: () => Promise<void>;
  toggleMiniWidget: (show?: boolean) => Promise<boolean>;
  togglePause: () => Promise<boolean>;
  onTrackerStatus: (callback: (status: unknown) => void) => () => void;
  onLimitAlert: (callback: (alert: unknown) => void) => () => void;
  onDistractionAlert: (callback: (switchesCount: number) => void) => () => void;
  onFlowGuardAlert: (callback: (alert: unknown) => void) => () => void;
}

const api: ElectronAPI = {
  getDashboardData: () => ipcRenderer.invoke('get-dashboard-data'),
  getHistory: (days = 7) => ipcRenderer.invoke('get-history', days),
  getHistoryRange: (startDate, endDate) => ipcRenderer.invoke('get-history-range', startDate, endDate),
  getDayDetails: (date) => ipcRenderer.invoke('get-day-details', date),
  getAvailableDates: () => ipcRenderer.invoke('get-available-dates'),
  getDbStats: () => ipcRenderer.invoke('get-db-stats'),
  exportCsv: (startDate, endDate) => ipcRenderer.invoke('export-csv', startDate, endDate),
  exportJson: () => ipcRenderer.invoke('export-json'),
  importJson: () => ipcRenderer.invoke('import-json'),
  notifyFocusComplete: (mode, minutes) => ipcRenderer.invoke('notify-focus-complete', mode, minutes),
  upsertLimit: (targetType, targetName, dailyLimitMinutes) =>
    ipcRenderer.invoke('upsert-limit', targetType, targetName, dailyLimitMinutes),
  deleteLimit: (id) => ipcRenderer.invoke('delete-limit', id),
  toggleLimit: (id, enabled) => ipcRenderer.invoke('toggle-limit', id, enabled),
  snoozeLimit: (id, minutes = 15) => ipcRenderer.invoke('snooze-limit', id, minutes),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (partial) => ipcRenderer.invoke('update-settings', partial),
  getAppCategories: () => ipcRenderer.invoke('get-app-categories'),
  setAppCategory: (appName, category) => ipcRenderer.invoke('set-app-category', appName, category),
  generateAiSummary: () => ipcRenderer.invoke('generate-ai-summary'),
  generateCoachInsight: () => ipcRenderer.invoke('generate-coach-insight'),
  suggestAppCategory: (appName, windowTitle = '') =>
    ipcRenderer.invoke('suggest-app-category', appName, windowTitle),
  generateHistoryReport: (startDate, endDate, selectedDate) =>
    ipcRenderer.invoke('generate-history-report', startDate, endDate, selectedDate),
  snoozeFlowGuard: (minutes = 15) => ipcRenderer.invoke('snooze-flow-guard', minutes),
  setMiniWidgetExpanded: (expanded) => ipcRenderer.invoke('set-mini-widget-expanded', expanded),
  openMainWindow: () => ipcRenderer.invoke('open-main-window'),
  toggleMiniWidget: (show) => ipcRenderer.invoke('toggle-mini-widget', show),
  togglePause: () => ipcRenderer.invoke('toggle-pause'),
  onTrackerStatus: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: unknown) => callback(data);
    ipcRenderer.on('tracker-status', handler);
    return () => ipcRenderer.removeListener('tracker-status', handler);
  },
  onLimitAlert: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: unknown) => callback(data);
    ipcRenderer.on('limit-alert', handler);
    return () => ipcRenderer.removeListener('limit-alert', handler);
  },
  onDistractionAlert: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, count: number) => callback(count);
    ipcRenderer.on('distraction-alert', handler);
    return () => ipcRenderer.removeListener('distraction-alert', handler);
  },
  onFlowGuardAlert: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: unknown) => callback(data);
    ipcRenderer.on('flow-guard-alert', handler);
    return () => ipcRenderer.removeListener('flow-guard-alert', handler);
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);
