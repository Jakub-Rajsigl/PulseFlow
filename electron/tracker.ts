import { Notification, powerMonitor } from 'electron';
import { ChildProcessWithoutNullStreams, execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { categorizeLocally } from './ai';
import { Category, TrackerDatabase } from './database';
import { LimitMonitor } from './limits';

const execFileAsync = promisify(execFile);

export interface ActiveWindowInfo {
  rawApp: string;
  appName: string;
  windowTitle: string;
  isWebsite: boolean;
  category: Category;
}

export interface TrackerStatus {
  isPaused: boolean;
  isAfk: boolean;
  idleSeconds: number;
  currentActivity: ActiveWindowInfo | null;
  switchesLast3Min: number;
}

const BROWSER_PROCESSES = new Set([
  'chrome',
  'google chrome',
  'msedge',
  'microsoft edge',
  'brave',
  'brave browser',
  'firefox',
  'opera',
  'opera gx',
  'vivaldi',
  'arc',
  'safari',
]);

const KNOWN_SITES: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /\byoutube\b/i, name: 'YouTube' },
  { pattern: /\bgithub\b/i, name: 'GitHub' },
  { pattern: /\bgitlab\b/i, name: 'GitLab' },
  { pattern: /\bchatgpt\b/i, name: 'ChatGPT' },
  { pattern: /\bclaude\b/i, name: 'Claude' },
  { pattern: /\bgemini\b/i, name: 'Gemini' },
  { pattern: /\binstagram\b/i, name: 'Instagram' },
  { pattern: /\bfacebook\b/i, name: 'Facebook' },
  { pattern: /\breddit\b/i, name: 'Reddit' },
  { pattern: /\btiktok\b/i, name: 'TikTok' },
  { pattern: /\btwitch\b/i, name: 'Twitch' },
  { pattern: /\bnetflix\b/i, name: 'Netflix' },
  { pattern: /\bspotify\b/i, name: 'Spotify' },
  { pattern: /\bdiscord\b/i, name: 'Discord' },
  { pattern: /\bstackoverflow\b/i, name: 'Stack Overflow' },
  { pattern: /\bnotion\b/i, name: 'Notion' },
  { pattern: /\bfigma\b/i, name: 'Figma' },
  { pattern: /\bgmail\b/i, name: 'Gmail' },
  { pattern: /\bgoogle docs|dokumenty google\b/i, name: 'Google Docs' },
  { pattern: /\bgoogle sheets|tabulky google\b/i, name: 'Google Sheets' },
  { pattern: /\blinkedin\b/i, name: 'LinkedIn' },
  { pattern: /\bwhatsapp\b/i, name: 'WhatsApp Web' },
  { pattern: /\bseznam\.cz\b/i, name: 'Seznam.cz' },
  { pattern: /\bwikipedia|wikipedie\b/i, name: 'Wikipedia' },
  { pattern: /\blocalhost\b/i, name: 'Localhost Dev' },
  { pattern: /\b(twitter|\/ x)\b/i, name: 'X (Twitter)' },
];

const APP_DISPLAY_NAMES: Record<string, string> = {
  code: 'Visual Studio Code',
  cursor: 'Cursor',
  msedge: 'Microsoft Edge',
  chrome: 'Google Chrome',
  firefox: 'Mozilla Firefox',
  brave: 'Brave Browser',
  opera: 'Opera',
  explorer: 'Průzkumník Windows',
  windowsterminal: 'Windows Terminal',
  powershell: 'PowerShell',
  winword: 'Microsoft Word',
  excel: 'Microsoft Excel',
  powerpnt: 'Microsoft PowerPoint',
  outlook: 'Microsoft Outlook',
  teams: 'Microsoft Teams',
  'ms-teams': 'Microsoft Teams',
  discord: 'Discord',
  slack: 'Slack',
  spotify: 'Spotify',
  steam: 'Steam',
  steamwebhelper: 'Steam',
};

export function extractSiteFromTitle(rawApp: string, title: string): { appName: string; isWebsite: boolean } {
  const normalizedRaw = rawApp.toLowerCase().replace(/\.exe$/i, '').trim();

  if (BROWSER_PROCESSES.has(normalizedRaw) && title.trim().length > 0) {
    // Strip trailing browser name like " - Google Chrome", " - Personal - Microsoft Edge", " — Mozilla Firefox"
    const cleanedTitle = title
      .replace(/\s[-–—]\s*(Google Chrome|Microsoft\s*Edge|Brave|Mozilla Firefox|Opera|Vivaldi|Arc|Safari)(\s*\(.*\))?$/i, '')
      .replace(/\s[-–—]\s*(Osobní|Personal|Profil \d+|Profile \d+|InPrivate|Anonymní režim)$/i, '')
      .trim();

    for (const site of KNOWN_SITES) {
      if (site.pattern.test(cleanedTitle)) {
        return { appName: site.name, isWebsite: true };
      }
    }

    // Fallback: take the last segment after " - " or " | " if reasonable, otherwise first meaningful part
    const parts = cleanedTitle.split(/\s[-–—|]\s/).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1) {
      const candidate = parts[parts.length - 1];
      if (candidate.length >= 2 && candidate.length <= 40) {
        return { appName: candidate, isWebsite: true };
      }
    }

    if (cleanedTitle.length > 0 && cleanedTitle !== 'Nová karta' && cleanedTitle !== 'New Tab') {
      return {
        appName: cleanedTitle.slice(0, 36),
        isWebsite: true,
      };
    }
  }

  const prettyApp = APP_DISPLAY_NAMES[normalizedRaw] ?? rawApp.replace(/\.exe$/i, '');
  return { appName: prettyApp, isWebsite: false };
}

class WindowsActiveWindowReader {
  private ps: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private pendingResolve: ((val: { processName: string; title: string } | null) => void) | null = null;

  private ensureProcess(): void {
    if (this.ps && !this.ps.killed) return;

    const initScript = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class Win32ActiveWindow {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
"@
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $hwnd = [Win32ActiveWindow]::GetForegroundWindow()
  if ($hwnd -eq [IntPtr]::Zero) {
    Write-Output '{"processName":"","title":""}'
    continue
  }
  $sb = New-Object System.Text.StringBuilder 512
  [void][Win32ActiveWindow]::GetWindowText($hwnd, $sb, 512)
  [uint32]$pidVal = 0
  [void][Win32ActiveWindow]::GetWindowThreadProcessId($hwnd, [ref]$pidVal)
  $proc = Get-Process -Id $pidVal -ErrorAction SilentlyContinue
  $pname = if ($proc) { $proc.ProcessName } else { "" }
  $obj = @{ processName = $pname; title = $sb.ToString() }
  Write-Output ($obj | ConvertTo-Json -Compress)
}
`;

    this.ps = spawn('powershell.exe', ['-NoProfile', '-NoLogo', '-NonInteractive', '-Command', '-'], {
      windowsHide: true,
    });

    this.ps.stdout.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString('utf8');
      const idx = this.buffer.indexOf('\n');
      if (idx !== -1) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        const resolve = this.pendingResolve;
        this.pendingResolve = null;
        if (resolve) {
          try {
            const parsed = JSON.parse(line) as { processName?: string; title?: string };
            if (parsed.processName) {
              resolve({ processName: parsed.processName, title: parsed.title ?? '' });
            } else {
              resolve(null);
            }
          } catch {
            resolve(null);
          }
        }
      }
    });

    this.ps.on('exit', () => {
      this.ps = null;
      if (this.pendingResolve) {
        const r = this.pendingResolve;
        this.pendingResolve = null;
        r(null);
      }
    });

    this.ps.stdin.write(initScript + '\n');
  }

  async getActiveWindow(): Promise<{ processName: string; title: string } | null> {
    this.ensureProcess();
    if (!this.ps) return null;

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        if (this.pendingResolve === resolve) {
          this.pendingResolve = null;
          resolve(null);
        }
      }, 2000);

      this.pendingResolve = (val) => {
        clearTimeout(timeout);
        resolve(val);
      };

      try {
        this.ps!.stdin.write('get\n');
      } catch {
        clearTimeout(timeout);
        this.pendingResolve = null;
        resolve(null);
      }
    });
  }

  dispose(): void {
    if (this.ps && !this.ps.killed) {
      this.ps.kill();
      this.ps = null;
    }
  }
}

export class ActivityTracker {
  private interval: NodeJS.Timeout | null = null;
  private isPaused = false;
  private isAfk = false;
  private currentActivity: ActiveWindowInfo | null = null;
  private lastAppName: string | null = null;
  private switchTimestamps: number[] = [];
  private lastDistractionAlert = 0;
  private winReader = process.platform === 'win32' ? new WindowsActiveWindowReader() : null;
  private onStatusChangeCb?: (status: TrackerStatus) => void;
  private onDistractionCb?: (switchesCount: number) => void;

  private readonly POLL_SECONDS = 3;

  constructor(
    private db: TrackerDatabase,
    private limitMonitor: LimitMonitor
  ) {}

  onStatusChange(cb: (status: TrackerStatus) => void): void {
    this.onStatusChangeCb = cb;
  }

  onDistraction(cb: (switchesCount: number) => void): void {
    this.onDistractionCb = cb;
  }

  start(): void {
    if (this.interval) return;
    void this.tick();
    this.interval = setInterval(() => {
      void this.tick();
    }, this.POLL_SECONDS * 1000);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    this.winReader?.dispose();
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
    this.emitStatus();
  }

  getPaused(): boolean {
    return this.isPaused;
  }

  getStatus(): TrackerStatus {
    const now = Date.now();
    this.switchTimestamps = this.switchTimestamps.filter((t) => now - t <= 3 * 60 * 1000);
    return {
      isPaused: this.isPaused,
      isAfk: this.isAfk,
      idleSeconds: powerMonitor.getSystemIdleTime(),
      currentActivity: this.currentActivity,
      switchesLast3Min: this.switchTimestamps.length,
    };
  }

  private emitStatus(): void {
    this.onStatusChangeCb?.(this.getStatus());
  }

  private async detectActiveWindow(): Promise<{ processName: string; title: string } | null> {
    if (process.platform === 'win32' && this.winReader) {
      return this.winReader.getActiveWindow();
    }

    if (process.platform === 'darwin') {
      try {
        const script = `
          tell application "System Events"
            set frontApp to name of first application process whose frontmost is true
          end tell
          set winTitle to ""
          try
            tell application frontApp to set winTitle to name of front window
          end try
          return frontApp & "|||" & winTitle
        `;
        const { stdout } = await execFileAsync('osascript', ['-e', script]);
        const [processName, title] = stdout.trim().split('|||');
        if (processName) return { processName, title: title ?? '' };
      } catch {
        return null;
      }
    }

    return null;
  }

  private async ensureCategory(appName: string, windowTitle: string): Promise<Category> {
    const existing = this.db.getCategory(appName);
    if (existing) return existing.category;

    const category = categorizeLocally(appName, windowTitle);
    this.db.setCategory(appName, category, 'local');
    return category;
  }

  private checkDistraction(appName: string): void {
    const now = Date.now();
    if (this.lastAppName && this.lastAppName !== appName) {
      this.switchTimestamps.push(now);
    }
    this.lastAppName = appName;

    // Keep only last 3 minutes
    this.switchTimestamps = this.switchTimestamps.filter((t) => now - t <= 3 * 60 * 1000);

    const settings = this.db.getSettings();
    if (
      settings.distractionAlerts &&
      this.switchTimestamps.length > 15 &&
      now - this.lastDistractionAlert > 10 * 60 * 1000
    ) {
      this.lastDistractionAlert = now;
      if (Notification.isSupported()) {
        new Notification({
          title: 'Detekována roztěkanost',
          body: `Přepnuli jste okno ${this.switchTimestamps.length}× během posledních 3 minut. Možná je čas na krátkou pauzu!`,
        }).show();
      }
      this.onDistractionCb?.(this.switchTimestamps.length);
    }
  }

  private async tick(): Promise<void> {
    const settings = this.db.getSettings();
    const idleSeconds = powerMonitor.getSystemIdleTime();
    const afkThresholdSec = settings.afkTimeoutMinutes * 60;

    if (this.isPaused) {
      this.isAfk = false;
      this.emitStatus();
      return;
    }

    if (idleSeconds >= afkThresholdSec) {
      this.isAfk = true;
      this.emitStatus();
      return;
    }

    this.isAfk = false;
    const raw = await this.detectActiveWindow();
    if (!raw || !raw.processName) {
      this.emitStatus();
      return;
    }

    const { appName, isWebsite } = extractSiteFromTitle(raw.processName, raw.title);
    const category = await this.ensureCategory(appName, raw.title);

    this.currentActivity = {
      rawApp: raw.processName,
      appName,
      windowTitle: raw.title,
      isWebsite,
      category,
    };

    this.db.recordActivity(appName, raw.processName, raw.title, isWebsite, this.POLL_SECONDS);
    this.checkDistraction(appName);
    this.limitMonitor.checkLimits(appName, category);
    this.emitStatus();
  }
}
