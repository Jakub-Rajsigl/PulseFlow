import { app, BrowserWindow, dialog, ipcMain, Menu, Notification, screen, Tray } from 'electron';
import fs from 'fs';
import path from 'path';
import {
  categorizeWithContext,
  generateCoachInsight,
  generateDailySummary,
  generateHistoryReport,
} from './ai';
import {
  computeContextSwitchingScore,
  computeFlowStreak,
  computeLocalInsights,
} from './analytics';
import { AppSettings, Category, TrackerDatabase } from './database';
import { LimitMonitor } from './limits';
import { ActivityTracker } from './tracker';
import { createAppIcon } from './trayIcon';

let mainWindow: BrowserWindow | null = null;
let miniWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;

let db: TrackerDatabase;
let limitMonitor: LimitMonitor;
let tracker: ActivityTracker;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });
}

function showMainWindow(): void {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function updateTrayMenu(): void {
  if (!tray || !tracker) return;
  const paused = tracker.getPaused();
  tray.setImage(createAppIcon(32, paused));
  tray.setToolTip(paused ? 'PulseFlow (Pozastaveno)' : 'PulseFlow (Aktivní)');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Otevřít PulseFlow',
      click: () => showMainWindow(),
    },
    {
      label: miniWindow?.isVisible() ? 'Skrýt plovoucí mini-panel' : 'Zobrazit plovoucí mini-panel',
      click: () => toggleMiniWidget(),
    },
    {
      label: paused ? 'Obnovit sledování' : 'Pozastavit sledování',
      click: () => {
        tracker.setPaused(!paused);
        updateTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Ukončit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray(): void {
  tray = new Tray(createAppIcon(32, false));
  tray.on('double-click', () => showMainWindow());
  tray.on('click', () => {
    if (process.platform !== 'darwin') {
      showMainWindow();
    }
  });
  updateTrayMenu();
}

function getWindowIcon() {
  const icoPath = path.join(__dirname, '../build/icon.ico');
  if (require('fs').existsSync(icoPath)) {
    return icoPath;
  }
  return createAppIcon(256, false);
}

function createWindow(): void {
  const windowIcon = getWindowIcon();
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 940,
    minHeight: 640,
    icon: windowIcon,
    title: 'PulseFlow',
    autoHideMenuBar: true,
    backgroundColor: '#060913',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.setIcon(windowIcon);

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function createMiniWindow(): void {
  if (miniWindow && !miniWindow.isDestroyed()) return;
  const { workArea } = screen.getPrimaryDisplay();
  const width = 310;
  const height = 54;
  miniWindow = new BrowserWindow({
    width,
    height,
    x: workArea.x + workArea.width - width - 16,
    y: workArea.y + 16,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  miniWindow.on('closed', () => {
    miniWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void miniWindow.loadURL(`${devUrl}#widget`);
  } else {
    void miniWindow.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'widget' });
  }
}

function toggleMiniWidget(forceState?: boolean): void {
  const shouldShow = forceState !== undefined ? forceState : !(miniWindow && miniWindow.isVisible());
  if (shouldShow) {
    if (!miniWindow || miniWindow.isDestroyed()) {
      createMiniWindow();
    } else {
      miniWindow.showInactive();
    }
  } else {
    miniWindow?.hide();
  }
  updateTrayMenu();
}

function registerIpcHandlers(): void {
  ipcMain.handle('get-dashboard-data', () => {
    const activities = db.getTodayActivities();
    const breakdown = db.getCategoryBreakdown();
    const limits = db.getLimits();
    const status = tracker.getStatus();
    const timeline = db.getTodayTimeline();
    const history = db.getHistory(30);

    const totalSeconds = activities.reduce((s, a) => s + a.durationSeconds, 0);
    const productiveSeconds = breakdown.find((b) => b.category === 'Práce / Studium')?.durationSeconds ?? 0;

    return {
      activities,
      breakdown,
      limits,
      status,
      aiSummary: db.getAiSummary(),
      settings: db.getSettings(),
      yesterday: db.getYesterdayStats(),
      contextScore: computeContextSwitchingScore(
        status.switchesLastHour,
        productiveSeconds,
        totalSeconds,
        status.isPaused
      ),
      timeline,
      localInsights: computeLocalInsights(timeline, activities),
      flowStreak: computeFlowStreak(history),
    };
  });

  ipcMain.handle('get-history', (_event, days: number) => {
    return db.getHistory(days);
  });

  ipcMain.handle('get-history-range', (_event, startDate: string, endDate: string) => {
    return db.getHistoryRange(startDate, endDate);
  });

  ipcMain.handle('get-day-details', (_event, date: string) => {
    return db.getDayDetails(date);
  });

  ipcMain.handle('get-available-dates', () => {
    return db.getAvailableDates();
  });

  ipcMain.handle('get-db-stats', () => {
    return db.getDatabaseStats();
  });

  ipcMain.handle('export-csv', async (_event, startDate: string, endDate: string) => {
    const csv = db.exportHistoryCsv(startDate, endDate);
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Exportovat statistiky do CSV',
      defaultPath: `pulseflow-statistiky-${startDate}-az-${endDate}.csv`,
      filters: [{ name: 'CSV soubor', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return false;
    fs.writeFileSync(filePath, csv, 'utf8');
    return true;
  });

  ipcMain.handle('export-json', async () => {
    const json = db.exportAllJson();
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Exportovat zálohu PulseFlow (JSON)',
      defaultPath: `pulseflow-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON soubor', extensions: ['json'] }],
    });
    if (canceled || !filePath) return false;
    fs.writeFileSync(filePath, json, 'utf8');
    return true;
  });

  ipcMain.handle('import-json', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Importovat zálohu PulseFlow (JSON)',
      filters: [{ name: 'JSON soubor', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (canceled || filePaths.length === 0) return null;
    const content = fs.readFileSync(filePaths[0], 'utf8');
    return db.importAllJson(content);
  });

  ipcMain.handle('notify-focus-complete', (_event, mode: 'work' | 'break', minutes: number) => {
    if (!Notification.isSupported()) return;
    new Notification({
      title: mode === 'work' ? 'Blok soustředění dokončen!' : 'Pauza skončila!',
      body:
        mode === 'work'
          ? `Skvělá práce! Odcvičili jste ${minutes} minut hluboké práce. Dejte si krátkou pauzu.`
          : 'Přestávka je u konce, můžete se vrátit k práci.',
    }).show();
  });

  ipcMain.handle(
    'upsert-limit',
    (_event, targetType: 'app' | 'category', targetName: string, dailyLimitMinutes: number) => {
      db.upsertLimit(targetType, targetName, dailyLimitMinutes, true);
      return db.getLimits();
    }
  );

  ipcMain.handle('delete-limit', (_event, id: number) => {
    db.deleteLimit(id);
    return db.getLimits();
  });

  ipcMain.handle('toggle-limit', (_event, id: number, enabled: boolean) => {
    db.toggleLimit(id, enabled);
    return db.getLimits();
  });

  ipcMain.handle('snooze-limit', (_event, id: number, minutes = 15) => {
    limitMonitor.snoozeLimit(id, minutes);
  });

  ipcMain.handle('get-settings', () => {
    return db.getSettings();
  });

  ipcMain.handle('update-settings', (_event, partial: Partial<AppSettings>) => {
    const updated = db.updateSettings(partial);
    if (partial.autoLaunch !== undefined) {
      try {
        app.setLoginItemSettings({ openAtLogin: updated.autoLaunch });
      } catch (err) {
        console.warn('[App] Failed to update login item settings:', err);
      }
    }
    if (partial.miniWidgetEnabled !== undefined) {
      toggleMiniWidget(updated.miniWidgetEnabled);
    }
    return updated;
  });

  ipcMain.handle('set-mini-widget-expanded', (_event, expanded: boolean) => {
    if (!miniWindow || miniWindow.isDestroyed()) return;
    const bounds = miniWindow.getBounds();
    const targetH = expanded ? 148 : 54;
    miniWindow.setBounds({ x: bounds.x, y: bounds.y, width: 310, height: targetH }, true);
  });

  ipcMain.handle('open-main-window', () => {
    showMainWindow();
  });

  ipcMain.handle('toggle-mini-widget', (_event, show?: boolean) => {
    toggleMiniWidget(show);
    return Boolean(miniWindow && miniWindow.isVisible());
  });

  ipcMain.handle('get-app-categories', () => {
    return db.getAllAppCategories();
  });

  ipcMain.handle('set-app-category', (_event, appName: string, category: Category) => {
    db.setCategory(appName, category, 'manual');
    return db.getAllAppCategories();
  });

  ipcMain.handle('generate-ai-summary', () => {
    const activities = db.getTodayActivities();
    const breakdown = db.getCategoryBreakdown();
    const limits = db.getLimits();
    const summary = generateDailySummary(activities, breakdown, limits);
    db.saveAiSummary(summary);
    return { summary };
  });

  ipcMain.handle('generate-coach-insight', async () => {
    const activities = db.getTodayActivities();
    const breakdown = db.getCategoryBreakdown();
    const limits = db.getLimits();
    const settings = db.getSettings();
    const status = tracker.getStatus();
    const insight = await generateCoachInsight({
      activities,
      breakdown,
      limits,
      switchesLast3Min: status.switchesLast3Min,
      apiKey: settings.geminiApiKey,
    });
    db.saveAiSummary(insight.summary);
    return insight;
  });

  ipcMain.handle('suggest-app-category', async (_event, appName: string, windowTitle = '') => {
    const settings = db.getSettings();
    const knownCategories = db.getAllAppCategories().map((c) => ({
      appName: c.appName,
      category: c.category,
    }));
    const suggestion = await categorizeWithContext({
      appName,
      windowTitle,
      knownCategories,
      apiKey: settings.geminiApiKey,
      hideWindowTitles: settings.privacyHideWindowTitles,
      forceRefresh: true,
    });
    db.setCategory(appName, suggestion.category, suggestion.source);
    return suggestion;
  });

  ipcMain.handle(
    'generate-history-report',
    async (_event, startDate: string, endDate: string, selectedDate: string) => {
      const settings = db.getSettings();
      const history = db.getHistoryRange(startDate, endDate);
      const dayDetails = db.getDayDetails(selectedDate);
      return generateHistoryReport({
        history,
        dayActivities: dayDetails.activities,
        selectedDate,
        apiKey: settings.geminiApiKey,
      });
    }
  );

  ipcMain.handle('snooze-flow-guard', (_event, minutes = 15) => {
    tracker.snoozeFlowGuard(minutes);
  });

  ipcMain.handle('toggle-pause', () => {
    const next = !tracker.getPaused();
    tracker.setPaused(next);
    updateTrayMenu();
    return next;
  });
}

app.whenReady().then(async () => {
  try {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.pulseflow.tracker');
    }

    db = new TrackerDatabase();
    await db.init();

    limitMonitor = new LimitMonitor(db);
    tracker = new ActivityTracker(db, limitMonitor);

    tracker.onStatusChange((status) => {
      mainWindow?.webContents.send('tracker-status', status);
      miniWindow?.webContents.send('tracker-status', status);
    });

    tracker.onDistraction((switchesCount) => {
      mainWindow?.webContents.send('distraction-alert', switchesCount);
    });

    tracker.onFlowGuard((alert) => {
      mainWindow?.webContents.send('flow-guard-alert', alert);
    });

    limitMonitor.onAlert((alert) => {
      mainWindow?.webContents.send('limit-alert', alert);
    });

    registerIpcHandlers();
    createTray();
    createWindow();
    if (db.getSettings().miniWidgetEnabled) {
      createMiniWindow();
    }
    tracker.start();
  } catch (err) {
    console.error('[App] Fatal startup error:', err);
    dialog.showErrorBox('Chyba při spuštění PulseFlow', String(err));
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  tracker?.stop();
  db?.close();
});

app.on('window-all-closed', () => {
  // Keep running in System Tray on Windows/Linux/macOS
});

app.on('activate', () => {
  showMainWindow();
});
