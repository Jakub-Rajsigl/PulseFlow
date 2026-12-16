import { Briefcase, Gamepad2, Layers, MessageSquare, PlayCircle, Share2 } from 'lucide-react';
import React from 'react';
import { Category } from '../types';

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const remS = s % 60;

  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${remS}s`;
  return `${remS}s`;
}

export function formatDurationCompact(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);

  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min`;
  return `< 1 min`;
}

export const CATEGORY_COLORS: Record<Category, string> = {
  'Práce / Studium': '#06b6d4', // cyan-500
  Hry: '#f43f5e', // rose-500
  'Zábava / Videa': '#f59e0b', // amber-500
  'Sociální sítě': '#d946ef', // fuchsia-500
  Komunikace: '#10b981', // emerald-500
  Ostatní: '#8b5cf6', // violet-500
};

export const CATEGORY_BADGE_CLASSES: Record<Category, string> = {
  'Práce / Studium': 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  Hry: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  'Zábava / Videa': 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  'Sociální sítě': 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-500/30',
  Komunikace: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  Ostatní: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
};

export const CATEGORY_ICONS: Record<Category, React.FC<{ className?: string }>> = {
  'Práce / Studium': Briefcase,
  Hry: Gamepad2,
  'Zábava / Videa': PlayCircle,
  'Sociální sítě': Share2,
  Komunikace: MessageSquare,
  Ostatní: Layers,
};
