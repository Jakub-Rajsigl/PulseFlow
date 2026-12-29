import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import { classifySegmentKind, TimelineSegment } from './analytics';

export const CATEGORIES = [
  'Práce / Studium',
  'Hry',
  'Zábava / Videa',
  'Sociální sítě',
  'Komunikace',
  'Ostatní',
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface ActivitySummaryItem {
  appName: string;
  rawApp: string;
  windowTitle: string;
  isWebsite: boolean;
  durationSeconds: number;
  category: Category;
  categorySource: 'local' | 'ai' | 'manual';
}

export interface CategoryBreakdownItem {
  category: Category;
  durationSeconds: number;
}

export interface LimitRule {
  id: number;
  targetType: 'app' | 'category';
  targetName: string;
  dailyLimitMinutes: number;
  enabled: boolean;
  usedSecondsToday: number;
}

export interface DailyHistoryItem {
  date: string;
  productiveSeconds: number;
  unproductiveSeconds: number;
  neutralSeconds: number;
  totalSeconds: number;
}

export interface AppSettings {
  geminiApiKey: string;
  privacyHideWindowTitles: boolean;
  afkTimeoutMinutes: number;
  autoLaunch: boolean;
  theme: 'dark' | 'light';
  themeMode: 'auto' | 'dark' | 'warm' | 'light';
  miniWidgetEnabled: boolean;
  distractionAlerts: boolean;
}

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class TrackerDatabase {
  private db!: SqlJsDatabase;
  private dbPath: string;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    const newPath = path.join(app.getPath('userData'), 'pulseflow.sqlite');
    const oldPath = path.join(app.getPath('userData'), 'chronos-tracker.sqlite');
    if (!fs.existsSync(newPath) && fs.existsSync(oldPath)) {
      try {
        fs.copyFileSync(oldPath, newPath);
      } catch {
        // ignore copy error and use oldPath if needed
      }
    }
    this.dbPath = newPath;
  }

  async init(): Promise<void> {
    const wasmPath = path.join(path.dirname(require.resolve('sql.js')), 'sql-wasm.wasm');
    const SQL = await initSqlJs({
      locateFile: () => wasmPath,
    });

    if (fs.existsSync(this.dbPath)) {
      try {
        const fileBuffer = fs.readFileSync(this.dbPath);
        if (fileBuffer.length > 0) {
          this.db = new SQL.Database(fileBuffer);
          this.createTables();
        } else {
          throw new Error('Empty database file');
        }
      } catch (err) {
        console.warn('[Database] Corrupted database detected, creating fresh DB:', err);
        try {
          fs.renameSync(this.dbPath, `${this.dbPath}.corrupt-${Date.now()}`);
        } catch {
          // ignore backup error
        }
        this.db = new SQL.Database();
        this.createTables();
      }
    } else {
      this.db = new SQL.Database();
      this.createTables();
    }

    this.seedDefaults();
    this.saveNow();
  }

  private createTables(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        app_name TEXT NOT NULL,
        raw_app TEXT NOT NULL,
        window_title TEXT NOT NULL DEFAULT '',
        is_website INTEGER NOT NULL DEFAULT 0,
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_activity_date_app ON activity_logs(date, app_name);

      CREATE TABLE IF NOT EXISTS app_categories (
        app_name TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'local',
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS limits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        target_type TEXT NOT NULL,
        target_name TEXT NOT NULL,
        daily_limit_minutes INTEGER NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_limits_target ON limits(target_type, target_name);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_summaries (
        date TEXT PRIMARY KEY,
        summary TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS timeline_segments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        start_ts INTEGER NOT NULL,
        end_ts INTEGER NOT NULL,
        app_name TEXT NOT NULL,
        category TEXT NOT NULL,
        kind TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_timeline_date ON timeline_segments(date);
    `);
  }

  private seedDefaults(): void {
    const defaults: Record<string, string> = {
      geminiApiKey: '',
      privacyHideWindowTitles: 'true',
      afkTimeoutMinutes: '5',
      autoLaunch: 'false',
      theme: 'dark',
      themeMode: 'auto',
      miniWidgetEnabled: 'true',
      distractionAlerts: 'true',
    };
    const stmt = this.db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(defaults)) {
      stmt.run([k, v]);
    }
    stmt.free();
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, 2000);
  }

  saveNow(): void {
    if (!this.db) return;
    const data = this.db.export();
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, this.dbPath);
  }

  recordActivity(
    appName: string,
    rawApp: string,
    windowTitle: string,
    isWebsite: boolean,
    seconds: number
  ): void {
    const date = getLocalDateString();
    const now = Date.now();
    this.db.run(
      `INSERT INTO activity_logs (date, app_name, raw_app, window_title, is_website, duration_seconds, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(date, app_name) DO UPDATE SET
         duration_seconds = duration_seconds + excluded.duration_seconds,
         raw_app = excluded.raw_app,
         window_title = excluded.window_title,
         is_website = excluded.is_website,
         updated_at = excluded.updated_at`,
      [date, appName, rawApp, windowTitle, isWebsite ? 1 : 0, seconds, now]
    );
    this.scheduleSave();
  }

  recordTimelineTick(appName: string, category: Category, seconds: number): void {
    const date = getLocalDateString();
    const now = Date.now();
    const kind = classifySegmentKind(category);

    const stmt = this.db.prepare(
      'SELECT id, app_name, end_ts FROM timeline_segments WHERE date = ? ORDER BY id DESC LIMIT 1'
    );
    stmt.bind([date]);
    let lastId: number | null = null;
    let lastApp = '';
    let lastEnd = 0;
    if (stmt.step()) {
      const r = stmt.getAsObject();
      lastId = Number(r.id);
      lastApp = String(r.app_name);
      lastEnd = Number(r.end_ts);
    }
    stmt.free();

    if (lastId !== null && lastApp === appName && now - lastEnd <= 12000) {
      this.db.run('UPDATE timeline_segments SET end_ts = ?, category = ?, kind = ? WHERE id = ?', [
        now,
        category,
        kind,
        lastId,
      ]);
    } else {
      this.db.run(
        'INSERT INTO timeline_segments (date, start_ts, end_ts, app_name, category, kind) VALUES (?, ?, ?, ?, ?, ?)',
        [date, now - seconds * 1000, now, appName, category, kind]
      );
    }
    this.scheduleSave();
  }

  getTodayTimeline(date = getLocalDateString()): TimelineSegment[] {
    const stmt = this.db.prepare(
      'SELECT date, start_ts, end_ts, app_name, category, kind FROM timeline_segments WHERE date = ? ORDER BY id ASC LIMIT 200'
    );
    stmt.bind([date]);
    const list: TimelineSegment[] = [];
    while (stmt.step()) {
      const r = stmt.getAsObject();
      list.push({
        date: String(r.date),
        startTs: Number(r.start_ts),
        endTs: Number(r.end_ts),
        appName: String(r.app_name),
        category: String(r.category),
        kind: r.kind as TimelineSegment['kind'],
      });
    }
    stmt.free();
    return list;
  }

  getCategory(appName: string): { category: Category; source: 'local' | 'ai' | 'manual' } | null {
    const stmt = this.db.prepare('SELECT category, source FROM app_categories WHERE app_name = ?');
    stmt.bind([appName]);
    let result: { category: Category; source: 'local' | 'ai' | 'manual' } | null = null;
    if (stmt.step()) {
      const row = stmt.getAsObject();
      result = {
        category: row.category as Category,
        source: row.source as 'local' | 'ai' | 'manual',
      };
    }
    stmt.free();
    return result;
  }

  setCategory(appName: string, category: Category, source: 'local' | 'ai' | 'manual'): void {
    this.db.run(
      `INSERT INTO app_categories (app_name, category, source, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(app_name) DO UPDATE SET
         category = excluded.category,
         source = excluded.source,
         updated_at = excluded.updated_at`,
      [appName, category, source, Date.now()]
    );
    this.scheduleSave();
  }

  getAllAppCategories(): Array<{ appName: string; category: Category; source: 'local' | 'ai' | 'manual' }> {
    const stmt = this.db.prepare('SELECT app_name, category, source FROM app_categories ORDER BY app_name ASC');
    const list: Array<{ appName: string; category: Category; source: 'local' | 'ai' | 'manual' }> = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      list.push({
        appName: String(row.app_name),
        category: row.category as Category,
        source: row.source as 'local' | 'ai' | 'manual',
      });
    }
    stmt.free();
    return list;
  }

  getTodayActivities(date = getLocalDateString()): ActivitySummaryItem[] {
    const stmt = this.db.prepare(`
      SELECT
        a.app_name,
        a.raw_app,
        a.window_title,
        a.is_website,
        a.duration_seconds,
        COALESCE(c.category, 'Ostatní') AS category,
        COALESCE(c.source, 'local') AS category_source
      FROM activity_logs a
      LEFT JOIN app_categories c ON a.app_name = c.app_name
      WHERE a.date = ?
      ORDER BY a.duration_seconds DESC
    `);
    stmt.bind([date]);
    const items: ActivitySummaryItem[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      items.push({
        appName: String(row.app_name),
        rawApp: String(row.raw_app),
        windowTitle: String(row.window_title ?? ''),
        isWebsite: Number(row.is_website) === 1,
        durationSeconds: Number(row.duration_seconds),
        category: row.category as Category,
        categorySource: row.category_source as 'local' | 'ai' | 'manual',
      });
    }
    stmt.free();
    return items;
  }

  getCategoryBreakdown(date = getLocalDateString()): CategoryBreakdownItem[] {
    const activities = this.getTodayActivities(date);
    const map = new Map<Category, number>();
    for (const item of activities) {
      map.set(item.category, (map.get(item.category) ?? 0) + item.durationSeconds);
    }
    return Array.from(map.entries())
      .map(([category, durationSeconds]) => ({ category, durationSeconds }))
      .sort((a, b) => b.durationSeconds - a.durationSeconds);
  }

  getHistory(days = 7): DailyHistoryItem[] {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    return this.getHistoryRange(getLocalDateString(start), getLocalDateString(end));
  }

  getHistoryRange(startDate: string, endDate: string): DailyHistoryItem[] {
    const result: DailyHistoryItem[] = [];
    const start = new Date(startDate + 'T00:00:00');
    const end = new Date(endDate + 'T00:00:00');
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
      return result;
    }

    const cursor = new Date(start);
    let safety = 0;
    while (cursor <= end && safety < 366) {
      const dateStr = getLocalDateString(cursor);
      const activities = this.getTodayActivities(dateStr);

      let productiveSeconds = 0;
      let unproductiveSeconds = 0;
      let neutralSeconds = 0;

      for (const act of activities) {
        if (act.category === 'Práce / Studium') {
          productiveSeconds += act.durationSeconds;
        } else if (act.category === 'Hry' || act.category === 'Zábava / Videa' || act.category === 'Sociální sítě') {
          unproductiveSeconds += act.durationSeconds;
        } else {
          neutralSeconds += act.durationSeconds;
        }
      }

      result.push({
        date: dateStr,
        productiveSeconds,
        unproductiveSeconds,
        neutralSeconds,
        totalSeconds: productiveSeconds + unproductiveSeconds + neutralSeconds,
      });

      cursor.setDate(cursor.getDate() + 1);
      safety++;
    }
    return result;
  }

  getDayDetails(date: string): {
    date: string;
    activities: ActivitySummaryItem[];
    breakdown: CategoryBreakdownItem[];
  } {
    return {
      date,
      activities: this.getTodayActivities(date),
      breakdown: this.getCategoryBreakdown(date),
    };
  }

  getAvailableDates(): string[] {
    const stmt = this.db.prepare('SELECT DISTINCT date FROM activity_logs ORDER BY date DESC');
    const dates: string[] = [];
    while (stmt.step()) {
      dates.push(String(stmt.getAsObject().date));
    }
    stmt.free();
    return dates;
  }

  getYesterdayStats(): { totalSeconds: number; productiveSeconds: number } {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterdayStr = getLocalDateString(d);
    const activities = this.getTodayActivities(yesterdayStr);
    let totalSeconds = 0;
    let productiveSeconds = 0;
    for (const act of activities) {
      totalSeconds += act.durationSeconds;
      if (act.category === 'Práce / Studium') {
        productiveSeconds += act.durationSeconds;
      }
    }
    return { totalSeconds, productiveSeconds };
  }

  getDatabaseStats(): { totalDays: number; totalApps: number; totalSecondsAllTime: number } {
    const stmt = this.db.prepare(
      'SELECT COUNT(DISTINCT date) AS days, COUNT(DISTINCT app_name) AS apps, COALESCE(SUM(duration_seconds), 0) AS total FROM activity_logs'
    );
    let stats = { totalDays: 0, totalApps: 0, totalSecondsAllTime: 0 };
    if (stmt.step()) {
      const row = stmt.getAsObject();
      stats = {
        totalDays: Number(row.days ?? 0),
        totalApps: Number(row.apps ?? 0),
        totalSecondsAllTime: Number(row.total ?? 0),
      };
    }
    stmt.free();
    return stats;
  }

  exportHistoryCsv(startDate: string, endDate: string): string {
    const stmt = this.db.prepare(`
      SELECT
        a.date,
        a.app_name,
        COALESCE(c.category, 'Ostatní') AS category,
        a.is_website,
        a.duration_seconds
      FROM activity_logs a
      LEFT JOIN app_categories c ON a.app_name = c.app_name
      WHERE a.date >= ? AND a.date <= ?
      ORDER BY a.date DESC, a.duration_seconds DESC
    `);
    stmt.bind([startDate, endDate]);
    const rows = ['Datum;Aplikace / Web;Kategorie;Typ;Doba (sekundy);Doba (minuty)'];
    while (stmt.step()) {
      const r = stmt.getAsObject();
      const name = String(r.app_name).replace(/;/g, ',');
      const cat = String(r.category);
      const typ = Number(r.is_website) === 1 ? 'Web' : 'Aplikace';
      const sec = Number(r.duration_seconds);
      const min = (sec / 60).toFixed(1);
      rows.push(`${r.date};${name};${cat};${typ};${sec};${min}`);
    }
    stmt.free();
    return '\uFEFF' + rows.join('\n');
  }

  exportAllJson(): string {
    const activitiesStmt = this.db.prepare(
      'SELECT date, app_name, raw_app, window_title, is_website, duration_seconds, updated_at FROM activity_logs'
    );
    const activities: Array<Record<string, unknown>> = [];
    while (activitiesStmt.step()) {
      activities.push(activitiesStmt.getAsObject());
    }
    activitiesStmt.free();

    const limitsStmt = this.db.prepare('SELECT target_type, target_name, daily_limit_minutes, enabled FROM limits');
    const limits: Array<Record<string, unknown>> = [];
    while (limitsStmt.step()) {
      limits.push(limitsStmt.getAsObject());
    }
    limitsStmt.free();

    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        activities,
        appCategories: this.getAllAppCategories(),
        limits,
      },
      null,
      2
    );
  }

  importAllJson(jsonText: string): { importedActivities: number; importedCategories: number; importedLimits: number } {
    const parsed = JSON.parse(jsonText) as {
      activities?: Array<{
        date: string;
        app_name: string;
        raw_app?: string;
        window_title?: string;
        is_website?: number;
        duration_seconds: number;
        updated_at?: number;
      }>;
      appCategories?: Array<{ appName: string; category: Category; source?: 'local' | 'ai' | 'manual' }>;
      limits?: Array<{ target_type: string; target_name: string; daily_limit_minutes: number; enabled?: number }>;
    };

    let importedActivities = 0;
    let importedCategories = 0;
    let importedLimits = 0;

    if (Array.isArray(parsed.activities)) {
      for (const a of parsed.activities) {
        if (!a.date || !a.app_name || typeof a.duration_seconds !== 'number') continue;
        this.db.run(
          `INSERT INTO activity_logs (date, app_name, raw_app, window_title, is_website, duration_seconds, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(date, app_name) DO UPDATE SET
             duration_seconds = MAX(activity_logs.duration_seconds, excluded.duration_seconds),
             updated_at = excluded.updated_at`,
          [
            a.date,
            a.app_name,
            a.raw_app ?? a.app_name,
            a.window_title ?? '',
            a.is_website ? 1 : 0,
            Math.max(0, Math.round(a.duration_seconds)),
            a.updated_at ?? Date.now(),
          ]
        );
        importedActivities++;
      }
    }

    if (Array.isArray(parsed.appCategories)) {
      for (const c of parsed.appCategories) {
        if (!c.appName || !c.category) continue;
        this.setCategory(c.appName, c.category, c.source ?? 'manual');
        importedCategories++;
      }
    }

    if (Array.isArray(parsed.limits)) {
      for (const l of parsed.limits) {
        if (!l.target_name || typeof l.daily_limit_minutes !== 'number') continue;
        const t = l.target_type === 'category' ? 'category' : 'app';
        this.upsertLimit(t, l.target_name, l.daily_limit_minutes, l.enabled !== 0);
        importedLimits++;
      }
    }

    this.saveNow();
    return { importedActivities, importedCategories, importedLimits };
  }

  getLimits(): LimitRule[] {
    const todayActivities = this.getTodayActivities();
    const appUsage = new Map<string, number>();
    const catUsage = new Map<string, number>();

    for (const act of todayActivities) {
      appUsage.set(act.appName.toLowerCase(), (appUsage.get(act.appName.toLowerCase()) ?? 0) + act.durationSeconds);
      catUsage.set(act.category, (catUsage.get(act.category) ?? 0) + act.durationSeconds);
    }

    const stmt = this.db.prepare('SELECT id, target_type, target_name, daily_limit_minutes, enabled FROM limits ORDER BY id DESC');
    const rules: LimitRule[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      const targetType = row.target_type as 'app' | 'category';
      const targetName = String(row.target_name);
      const usedSecondsToday =
        targetType === 'app'
          ? appUsage.get(targetName.toLowerCase()) ?? 0
          : catUsage.get(targetName) ?? 0;

      rules.push({
        id: Number(row.id),
        targetType,
        targetName,
        dailyLimitMinutes: Number(row.daily_limit_minutes),
        enabled: Number(row.enabled) === 1,
        usedSecondsToday,
      });
    }
    stmt.free();
    return rules;
  }

  upsertLimit(targetType: 'app' | 'category', targetName: string, dailyLimitMinutes: number, enabled = true): void {
    this.db.run(
      `INSERT INTO limits (target_type, target_name, daily_limit_minutes, enabled)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(target_type, target_name) DO UPDATE SET
         daily_limit_minutes = excluded.daily_limit_minutes,
         enabled = excluded.enabled`,
      [targetType, targetName.trim(), Math.max(1, Math.round(dailyLimitMinutes)), enabled ? 1 : 0]
    );
    this.saveNow();
  }

  deleteLimit(id: number): void {
    this.db.run('DELETE FROM limits WHERE id = ?', [id]);
    this.saveNow();
  }

  toggleLimit(id: number, enabled: boolean): void {
    this.db.run('UPDATE limits SET enabled = ? WHERE id = ?', [enabled ? 1 : 0, id]);
    this.saveNow();
  }

  getSettings(): AppSettings {
    const stmt = this.db.prepare('SELECT key, value FROM settings');
    const map: Record<string, string> = {};
    while (stmt.step()) {
      const row = stmt.getAsObject();
      map[String(row.key)] = String(row.value);
    }
    stmt.free();
    const themeMode = (map.themeMode as AppSettings['themeMode']) || (map.theme === 'light' ? 'light' : 'auto');
    return {
      geminiApiKey: map.geminiApiKey ?? '',
      privacyHideWindowTitles: map.privacyHideWindowTitles !== 'false',
      afkTimeoutMinutes: Math.max(1, Number(map.afkTimeoutMinutes ?? '5')),
      autoLaunch: map.autoLaunch === 'true',
      theme: map.theme === 'light' ? 'light' : 'dark',
      themeMode: ['auto', 'dark', 'warm', 'light'].includes(themeMode) ? themeMode : 'auto',
      miniWidgetEnabled: map.miniWidgetEnabled !== 'false',
      distractionAlerts: map.distractionAlerts !== 'false',
    };
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const stmt = this.db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    for (const [k, v] of Object.entries(partial)) {
      if (v !== undefined) {
        stmt.run([k, String(v)]);
      }
    }
    stmt.free();
    this.saveNow();
    return this.getSettings();
  }

  getAiSummary(date = getLocalDateString()): string | null {
    const stmt = this.db.prepare('SELECT summary FROM ai_summaries WHERE date = ?');
    stmt.bind([date]);
    let summary: string | null = null;
    if (stmt.step()) {
      summary = String(stmt.getAsObject().summary);
    }
    stmt.free();
    return summary;
  }

  saveAiSummary(summary: string, date = getLocalDateString()): void {
    this.db.run(
      `INSERT INTO ai_summaries (date, summary, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET summary = excluded.summary, created_at = excluded.created_at`,
      [date, summary, Date.now()]
    );
    this.saveNow();
  }

  close(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.saveNow();
    if (this.db) {
      this.db.close();
    }
  }
}
