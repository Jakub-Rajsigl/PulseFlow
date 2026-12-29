export type LayoutDensity = 'compact' | 'normal' | 'spacious';
export type ResolvedThemeKey = 'dark' | 'warm' | 'light';

export interface AppearanceConfig {
  bgColor: string;
  surfaceColor: string;
  accentColor: string;
  textColor: string;
  fontPreset: string;
  customFontName: string;
  customFontUrl: string;
  fontScale: number; // 85 - 120 (%)
  borderRadius: number; // 0 - 24 (px)
  density: LayoutDensity;
  glassOpacity: number; // 0.35 - 1.0
  glassBlur: number; // 0 - 28 (px)
  borderStrength: number; // 0 - 0.35
  shadowStrength: number; // 0 - 0.6
}

export type AppearanceStore = Record<ResolvedThemeKey, AppearanceConfig>;

const STORAGE_KEY = 'pulseflow_appearance_v1';

export const FONT_PRESETS: Array<{ id: string; label: string; stack: string }> = [
  { id: 'inter', label: 'Inter (Výchozí)', stack: "Inter, 'Segoe UI', system-ui, sans-serif" },
  { id: 'jakarta', label: 'Plus Jakarta Sans', stack: "'Plus Jakarta Sans', Inter, system-ui, sans-serif" },
  { id: 'jetbrains', label: 'JetBrains Mono', stack: "'JetBrains Mono', Consolas, monospace" },
  { id: 'system', label: 'Systémový font', stack: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { id: 'custom', label: 'Vlastní font…', stack: '' },
];

export const BG_PRESETS: Array<{ label: string; bgColor: string; surfaceColor: string; textColor: string }> = [
  { label: 'Obsidian', bgColor: '#060913', surfaceColor: '#0d1324', textColor: '#f1f5f9' },
  { label: 'Midnight', bgColor: '#0b1120', surfaceColor: '#131c31', textColor: '#f8fafc' },
  { label: 'OLED Black', bgColor: '#020307', surfaceColor: '#0a0d14', textColor: '#f1f5f9' },
  { label: 'Espresso', bgColor: '#120e0b', surfaceColor: '#1c1510', textColor: '#f5efe6' },
  { label: 'Snow Day', bgColor: '#f4f6fb', surfaceColor: '#ffffff', textColor: '#0f172a' },
];

export const DEFAULT_APPEARANCE: AppearanceStore = {
  dark: {
    bgColor: '#060913',
    surfaceColor: '#0d1324',
    accentColor: '#2563eb',
    textColor: '#f1f5f9',
    fontPreset: 'inter',
    customFontName: '',
    customFontUrl: '',
    fontScale: 100,
    borderRadius: 16,
    density: 'normal',
    glassOpacity: 0.78,
    glassBlur: 20,
    borderStrength: 0.08,
    shadowStrength: 0.35,
  },
  warm: {
    bgColor: '#120e0b',
    surfaceColor: '#1c1510',
    accentColor: '#d97706',
    textColor: '#f5efe6',
    fontPreset: 'inter',
    customFontName: '',
    customFontUrl: '',
    fontScale: 100,
    borderRadius: 16,
    density: 'normal',
    glassOpacity: 0.82,
    glassBlur: 18,
    borderStrength: 0.14,
    shadowStrength: 0.35,
  },
  light: {
    bgColor: '#f4f6fb',
    surfaceColor: '#ffffff',
    accentColor: '#2563eb',
    textColor: '#0f172a',
    fontPreset: 'inter',
    customFontName: '',
    customFontUrl: '',
    fontScale: 100,
    borderRadius: 16,
    density: 'normal',
    glassOpacity: 0.88,
    glassBlur: 16,
    borderStrength: 0.14,
    shadowStrength: 0.08,
  },
};

function isHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function validateAppearanceConfig(raw: unknown, fallback: AppearanceConfig): AppearanceConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  const density: LayoutDensity =
    obj.density === 'compact' || obj.density === 'spacious' ? obj.density : 'normal';

  return {
    bgColor: isHexColor(obj.bgColor) ? obj.bgColor : fallback.bgColor,
    surfaceColor: isHexColor(obj.surfaceColor) ? obj.surfaceColor : fallback.surfaceColor,
    accentColor: isHexColor(obj.accentColor) ? obj.accentColor : fallback.accentColor,
    textColor: isHexColor(obj.textColor) ? obj.textColor : fallback.textColor,
    fontPreset: typeof obj.fontPreset === 'string' ? obj.fontPreset : fallback.fontPreset,
    customFontName: typeof obj.customFontName === 'string' ? obj.customFontName.slice(0, 80) : '',
    customFontUrl: typeof obj.customFontUrl === 'string' ? obj.customFontUrl.slice(0, 300) : '',
    fontScale: clamp(obj.fontScale, 85, 120, fallback.fontScale),
    borderRadius: clamp(obj.borderRadius, 0, 24, fallback.borderRadius),
    density,
    glassOpacity: clamp(obj.glassOpacity, 0.35, 1, fallback.glassOpacity),
    glassBlur: clamp(obj.glassBlur, 0, 28, fallback.glassBlur),
    borderStrength: clamp(obj.borderStrength, 0, 0.35, fallback.borderStrength),
    shadowStrength: clamp(obj.shadowStrength, 0, 0.6, fallback.shadowStrength),
  };
}

export function loadAppearanceStore(): AppearanceStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_APPEARANCE);
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      dark: validateAppearanceConfig(parsed.dark, DEFAULT_APPEARANCE.dark),
      warm: validateAppearanceConfig(parsed.warm, DEFAULT_APPEARANCE.warm),
      light: validateAppearanceConfig(parsed.light, DEFAULT_APPEARANCE.light),
    };
  } catch {
    return structuredClone(DEFAULT_APPEARANCE);
  }
}

export function saveAppearanceStore(store: AppearanceStore): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function applyAppearanceToRoot(config: AppearanceConfig, isLightMode: boolean): void {
  const root = document.documentElement;
  const [sr, sg, sb] = hexToRgb(config.surfaceColor);
  const [ar, ag, ab] = hexToRgb(config.accentColor);

  const fontEntry = FONT_PRESETS.find((f) => f.id === config.fontPreset);
  const resolvedFont =
    config.fontPreset === 'custom' && config.customFontName.trim()
      ? `'${config.customFontName.trim()}', Inter, system-ui, sans-serif`
      : fontEntry?.stack || FONT_PRESETS[0].stack;

  // Inject optional custom font stylesheet if URL is provided
  const existingLink = document.getElementById('pf-custom-font-link') as HTMLLinkElement | null;
  if (config.customFontUrl.trim()) {
    const link = existingLink ?? document.createElement('link');
    link.id = 'pf-custom-font-link';
    link.rel = 'stylesheet';
    link.href = config.customFontUrl.trim();
    if (!existingLink) document.head.appendChild(link);
  } else if (existingLink) {
    existingLink.remove();
  }

  const cardPad = config.density === 'compact' ? '0.85rem' : config.density === 'spacious' ? '1.6rem' : '1.25rem';
  const gridGap = config.density === 'compact' ? '0.75rem' : config.density === 'spacious' ? '1.75rem' : '1.25rem';

  root.style.fontSize = `${(16 * config.fontScale) / 100}px`;
  root.style.setProperty('--pf-bg', config.bgColor);
  root.style.setProperty('--pf-surface', `rgba(${sr}, ${sg}, ${sb}, ${config.glassOpacity})`);
  root.style.setProperty('--pf-accent', config.accentColor);
  root.style.setProperty('--pf-accent-rgb', `${ar}, ${ag}, ${ab}`);
  root.style.setProperty('--pf-text', config.textColor);
  root.style.setProperty('--pf-font', resolvedFont);
  root.style.setProperty('--pf-radius', `${config.borderRadius}px`);
  root.style.setProperty('--pf-card-pad', cardPad);
  root.style.setProperty('--pf-gap', gridGap);
  root.style.setProperty('--pf-glass-blur', `${config.glassBlur}px`);
  root.style.setProperty(
    '--pf-border-color',
    isLightMode
      ? `rgba(15, 23, 42, ${config.borderStrength})`
      : `rgba(255, 255, 255, ${config.borderStrength})`
  );
  root.style.setProperty('--pf-shadow', `0 12px 32px rgba(0, 0, 0, ${config.shadowStrength})`);
}
