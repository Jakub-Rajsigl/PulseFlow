import React, { useEffect, useState } from 'react';
import { Check, Database, Download, Eye, EyeOff, Key, Lock, Save, Sliders, Upload } from 'lucide-react';
import { AppCategoryEntry, AppSettings, CATEGORIES, Category, DatabaseStats } from '../types';
import { formatDurationCompact } from '../utils/format';

interface SettingsProps {
  settings: AppSettings;
  appCategories: AppCategoryEntry[];
  onSaveSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onSetAppCategory: (appName: string, category: Category) => Promise<void>;
}

const ToggleSwitch: React.FC<{ checked: boolean; onChange: (val: boolean) => void }> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 ease-in-out focus:outline-none ${
      checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
    }`}
  >
    <span
      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-300 ease-in-out ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

export const Settings: React.FC<SettingsProps> = ({
  settings,
  appCategories,
  onSaveSettings,
  onSetAppCategory,
}) => {
  const [apiKey, setApiKey] = useState(settings.geminiApiKey);
  const [showKey, setShowKey] = useState(false);
  const [hideWindowTitles, setHideWindowTitles] = useState(settings.privacyHideWindowTitles);
  const [themeMode, setThemeMode] = useState<AppSettings['themeMode']>(settings.themeMode || 'auto');
  const [miniWidgetEnabled, setMiniWidgetEnabled] = useState(settings.miniWidgetEnabled ?? true);
  const [afkMinutes, setAfkMinutes] = useState(settings.afkTimeoutMinutes);
  const [autoLaunch, setAutoLaunch] = useState(settings.autoLaunch);
  const [distractionAlerts, setDistractionAlerts] = useState(settings.distractionAlerts);
  const [savedToast, setSavedToast] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [dbStats, setDbStats] = useState<DatabaseStats | null>(null);

  useEffect(() => {
    void window.electronAPI.getDbStats().then(setDbStats);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      geminiApiKey: apiKey.trim(),
      privacyHideWindowTitles: hideWindowTitles,
      themeMode,
      miniWidgetEnabled,
      afkTimeoutMinutes: Math.max(1, afkMinutes),
      autoLaunch,
      distractionAlerts,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest brand-gradient-text">Konfigurace</span>
        <h2 className="text-3xl font-extrabold tracking-tight mt-0.5">Nastavení</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Konfigurace sledování nečinnosti, spouštění po startu a ruční správa kategorií aplikací
        </p>
      </div>

      <form onSubmit={handleSave} className="glass-card rounded-2xl p-5 space-y-5 animate-card-1">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/70 dark:border-white/[0.06]">
          <Sliders className="w-4 h-4 text-indigo-500" />
          <h3 className="font-semibold text-base">Chování sledování</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold mb-1">Doba AFK nečinnosti (minuty)</label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Po jaké době bez pohybu myši nebo psaní se počítání času automaticky pozastaví.
            </p>
            <input
              type="number"
              min={1}
              max={60}
              value={afkMinutes}
              onChange={(e) => setAfkMinutes(Number(e.target.value))}
              className="w-32 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold">Plovoucí mini-panel</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Kompaktní widget v rohu obrazovky (rozbalí se po najetí)
                </div>
              </div>
              <ToggleSwitch checked={miniWidgetEnabled} onChange={setMiniWidgetEnabled} />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1">Barevný režim</label>
              <select
                value={themeMode}
                onChange={(e) => setThemeMode(e.target.value as AppSettings['themeMode'])}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="auto">Automaticky podle denní doby</option>
                <option value="dark">Hluboký tmavý (OLED)</option>
                <option value="warm">Teplejší odpolední</option>
                <option value="light">Světlý denní</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold">Spustit po startu systému</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Automaticky spustí tracker na pozadí</div>
              </div>
              <ToggleSwitch checked={autoLaunch} onChange={setAutoLaunch} />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold">Plovoucí mini-panel</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Kompaktní widget v rohu obrazovky (rozbalí se po najetí)
                </div>
              </div>
              <ToggleSwitch checked={miniWidgetEnabled} onChange={setMiniWidgetEnabled} />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1">Barevný režim</label>
              <select
                value={themeMode}
                onChange={(e) => setThemeMode(e.target.value as AppSettings['themeMode'])}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="auto">Automaticky podle denní doby</option>
                <option value="dark">Hluboký tmavý (OLED)</option>
                <option value="warm">Teplejší odpolední</option>
                <option value="light">Světlý denní</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold">Detekce roztěkanosti</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Upozorní při více než 15 přepnutích oken za 3 minuty
                </div>
              </div>
              <ToggleSwitch checked={distractionAlerts} onChange={setDistractionAlerts} />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.06] space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-500" />
              <div>
                <div className="text-sm font-semibold">Skrýt citlivé názvy oken před AI (anonymizace)</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Do AI se posílá jen název aplikace/domény, nikoliv konkrétní titulek okna
                </div>
              </div>
            </div>
            <ToggleSwitch checked={hideWindowTitles} onChange={setHideWindowTitles} />
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-semibold mb-1">
              <Key className="w-4 h-4 text-sky-500" />
              Volitelný Gemini API klíč (pro LLM AI vrstvu)
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Pokud pole necháte prázdné, veškerá AI analýza, kouč i kategorizace běží bezpečně v offline režimu s lokálními pravidly.
            </p>
            <div className="relative max-w-md">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy... (volitelné)"
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 pl-3.5 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl brand-gradient-btn text-sm font-semibold"
          >
            <Save className="w-4 h-4" />
            Uložit nastavení
          </button>
          {savedToast && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500 animate-slide-down">
              <Check className="w-4 h-4" /> Uloženo
            </span>
          )}
        </div>
      </form>

      {dbStats && (
        <div className="glass-card rounded-2xl p-5 animate-card-2">
          <div className="flex items-center gap-2.5 mb-3">
            <Database className="w-4 h-4 text-indigo-500" />
            <h3 className="font-semibold text-base">Statistiky lokální databáze</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm mb-4">
            <div className="rounded-xl bg-slate-100/70 dark:bg-white/[0.04] p-3">
              <div className="text-xs text-slate-400">Zaznamenaných dnů</div>
              <div className="text-lg font-bold mt-0.5">{dbStats.totalDays}</div>
            </div>
            <div className="rounded-xl bg-slate-100/70 dark:bg-white/[0.04] p-3">
              <div className="text-xs text-slate-400">Sledovaných aplikací / webů</div>
              <div className="text-lg font-bold mt-0.5">{dbStats.totalApps}</div>
            </div>
            <div className="rounded-xl bg-slate-100/70 dark:bg-white/[0.04] p-3">
              <div className="text-xs text-slate-400">Celkový čas v historii</div>
              <div className="text-lg font-bold mt-0.5">{formatDurationCompact(dbStats.totalSecondsAllTime)}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={async () => {
                const ok = await window.electronAPI.exportJson();
                if (ok) {
                  setSyncMsg('Záloha exportována do JSON');
                  setTimeout(() => setSyncMsg(null), 3000);
                }
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5 text-sky-500" />
              Exportovat data (JSON pro školu)
            </button>

            <button
              type="button"
              onClick={async () => {
                const res = await window.electronAPI.importJson();
                if (res) {
                  setSyncMsg(`Importováno: ${res.importedActivities} záznamů, ${res.importedLimits} limitů`);
                  void window.electronAPI.getDbStats().then(setDbStats);
                  setTimeout(() => setSyncMsg(null), 4000);
                }
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold transition"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-500" />
              Importovat data (JSON)
            </button>

            {syncMsg && <span className="text-xs font-medium text-emerald-500">{syncMsg}</span>}
          </div>
        </div>
      )}

      <div className="glass-card rounded-2xl p-5 animate-card-2">
        <h3 className="font-semibold text-base mb-1">Ruční úprava kategorií aplikací a webů</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Zde můžete kdykoliv změnit přiřazenou kategorii libovolné aplikace nebo webu.
        </p>

        {appCategories.length === 0 ? (
          <div className="text-sm text-slate-400 py-6 text-center">Zatím nebyly zaznamenány žádné aplikace.</div>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-200/60 dark:divide-white/[0.06]">
            {appCategories.map((entry) => (
              <div
                key={entry.appName}
                className="flex items-center justify-between gap-4 py-2.5 px-2 rounded-lg hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{entry.appName}</div>
                  <div className="text-[11px] text-slate-400">
                    {entry.source === 'manual' ? 'Ruční nastavení' : 'Automatické pravidlo'}
                  </div>
                </div>
                <select
                  value={entry.category}
                  onChange={(e) => void onSetAppCategory(entry.appName, e.target.value as Category)}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
