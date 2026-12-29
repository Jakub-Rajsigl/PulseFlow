import React, { useRef, useState } from 'react';
import { AlertTriangle, Check, Download, RotateCcw, SlidersHorizontal, Upload, X } from 'lucide-react';
import {
  AppearanceConfig,
  BG_PRESETS,
  FONT_PRESETS,
  getContrastRatio,
  LayoutDensity,
  ResolvedThemeKey,
  validateAppearanceConfig,
} from '../utils/appearance';

interface AppearanceDrawerProps {
  isOpen: boolean;
  resolvedTheme: ResolvedThemeKey;
  config: AppearanceConfig;
  defaultConfig: AppearanceConfig;
  onChange: (next: AppearanceConfig) => void;
  onReset: () => void;
  onClose: () => void;
}

export const AppearanceDrawer: React.FC<AppearanceDrawerProps> = ({
  isOpen,
  resolvedTheme,
  config,
  defaultConfig,
  onChange,
  onReset,
  onClose,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const contrast = getContrastRatio(config.bgColor, config.textColor);
  const lowContrast = contrast < 4.5;

  const update = (patch: Partial<AppearanceConfig>) => {
    onChange({ ...config, ...patch });
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulseflow-motiv-${resolvedTheme}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const validated = validateAppearanceConfig(parsed, defaultConfig);
        onChange(validated);
        setImportMsg('Motiv načten');
      } catch {
        setImportMsg('Neplatný JSON');
      }
      setTimeout(() => setImportMsg(null), 2500);
    };
    reader.readAsText(file);
  };

  const themeTitle = resolvedTheme === 'light' ? 'Světlý' : resolvedTheme === 'warm' ? 'Teplý' : 'Tmavý';

  return (
    <aside
      aria-label="Přizpůsobení vzhledu"
      className="fixed right-0 top-0 bottom-0 z-40 w-80 sm:w-96 border-l border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#090e1c]/95 backdrop-blur-2xl shadow-2xl flex flex-col animate-slide-down"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="w-4 h-4 text-sky-500" />
          <div>
            <h3 className="font-bold text-sm leading-tight">Vzhled aplikace</h3>
            <span className="text-[11px] text-slate-400">Upravujete režim: {themeTitle}</span>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition"
          title="Zavřít panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Controls */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
        {/* Quick Presets */}
        <div>
          <div className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] mb-2">
            Rychlé presety pozadí
          </div>
          <div className="flex flex-wrap gap-1.5">
            {BG_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => update({ bgColor: p.bgColor, surfaceColor: p.surfaceColor, textColor: p.textColor })}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:border-sky-400/50 bg-slate-100/70 dark:bg-white/[0.04] transition"
              >
                <span className="w-3 h-3 rounded-full border border-white/20" style={{ backgroundColor: p.bgColor }} />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Colors */}
        <div className="space-y-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
          <div className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
            Barvy
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]">
              <span>Pozadí</span>
              <input
                type="color"
                value={config.bgColor}
                onChange={(e) => update({ bgColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]">
              <span>Karty</span>
              <input
                type="color"
                value={config.surfaceColor}
                onChange={(e) => update({ surfaceColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]">
              <span>Akcent</span>
              <input
                type="color"
                value={config.accentColor}
                onChange={(e) => update({ accentColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03]">
              <span>Text</span>
              <input
                type="color"
                value={config.textColor}
                onChange={(e) => update({ textColor: e.target.value })}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </label>
          </div>

          {/* Contrast Warning */}
          <div
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
              lowContrast
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
            }`}
          >
            {lowContrast ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
            <span>
              Kontrast textu: <strong>{contrast}:1</strong>{' '}
              {lowContrast ? '(nízký – text může být hůře čitelný)' : '(dobře čitelné)'}
            </span>
          </div>
        </div>

        {/* Typography */}
        <div className="space-y-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
          <div className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
            Písmo a velikost
          </div>

          <select
            value={config.fontPreset}
            onChange={(e) => update({ fontPreset: e.target.value })}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
          >
            {FONT_PRESETS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>

          {config.fontPreset === 'custom' && (
            <div className="space-y-2">
              <input
                type="text"
                placeholder="Název fontu (např. Poppins)"
                value={config.customFontName}
                onChange={(e) => update({ customFontName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Volitelná URL Google Fontu / CSS"
                value={config.customFontUrl}
                onChange={(e) => update({ customFontUrl: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
              />
            </div>
          )}

          <div>
            <div className="flex justify-between mb-1">
              <span>Velikost písma</span>
              <span className="font-mono font-semibold">{config.fontScale} %</span>
            </div>
            <input
              type="range"
              min={85}
              max={120}
              value={config.fontScale}
              onChange={(e) => update({ fontScale: Number(e.target.value) })}
              className="w-full accent-blue-500"
            />
          </div>
        </div>

        {/* Shape & Density */}
        <div className="space-y-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
          <div className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
            Tvar a hustota
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span>Zaoblení rohů</span>
              <span className="font-mono font-semibold">{config.borderRadius} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              value={config.borderRadius}
              onChange={(e) => update({ borderRadius: Number(e.target.value) })}
              className="w-full accent-blue-500"
            />
          </div>

          <div>
            <div className="mb-1.5">Hustota rozložení</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'compact', label: 'Kompaktní' },
                  { id: 'normal', label: 'Běžná' },
                  { id: 'spacious', label: 'Vzdušná' },
                ] as Array<{ id: LayoutDensity; label: string }>
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => update({ density: d.id })}
                  className={`py-1.5 rounded-lg border font-medium transition ${
                    config.density === d.id
                      ? 'bg-blue-600 text-white border-blue-500'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Glass & Depth */}
        <div className="space-y-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
          <div className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
            Efekt skla, okraje a stíny
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span>Průhlednost povrchů</span>
              <span className="font-mono font-semibold">{Math.round(config.glassOpacity * 100)} %</span>
            </div>
            <input
              type="range"
              min={35}
              max={100}
              value={Math.round(config.glassOpacity * 100)}
              onChange={(e) => update({ glassOpacity: Number(e.target.value) / 100 })}
              className="w-full accent-blue-500"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span>Rozmazání skla (Blur)</span>
              <span className="font-mono font-semibold">{config.glassBlur} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={28}
              value={config.glassBlur}
              onChange={(e) => update({ glassBlur: Number(e.target.value) })}
              className="w-full accent-blue-500"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span>Síla okrajů</span>
              <span className="font-mono font-semibold">{Math.round(config.borderStrength * 100)} %</span>
            </div>
            <input
              type="range"
              min={0}
              max={35}
              value={Math.round(config.borderStrength * 100)}
              onChange={(e) => update({ borderStrength: Number(e.target.value) / 100 })}
              className="w-full accent-blue-500"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span>Síla stínů</span>
              <span className="font-mono font-semibold">{Math.round(config.shadowStrength * 100)} %</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              value={Math.round(config.shadowStrength * 100)}
              onChange={(e) => update({ shadowStrength: Number(e.target.value) / 100 })}
              className="w-full accent-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2 text-xs">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 font-medium transition"
          >
            <Download className="w-3.5 h-3.5 text-sky-500" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 font-medium transition"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-500" />
            Import JSON
          </button>
          <input ref={fileRef} type="file" accept=".json" onChange={handleImport} className="hidden" />
        </div>

        <button
          type="button"
          onClick={onReset}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-semibold transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Obnovit výchozí vzhled
        </button>

        {importMsg && <div className="text-center text-emerald-400 font-medium">{importMsg}</div>}
      </div>
    </aside>
  );
};
