import { DayMood, EnergyLevel, ThemeMode } from '@/types/models';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfacePressed: string;
  border: string;
  borderSubtle: string;

  text: string;
  textSecondary: string;
  textMuted: string;

  emerald: string;
  emeraldSoft: string;
  emeraldBorder: string;

  amber: string;
  amberSoft: string;
  amberBorder: string;

  coral: string;
  coralSoft: string;
  coralBorder: string;

  indigo: string;
  indigoSoft: string;
  indigoBorder: string;

  violet: string;
  violetSoft: string;

  cyan: string;
  cyanSoft: string;
  cyanBorder: string;

  pink: string;
  white: string;
  black: string;
  overlay: string;
}

/** Obsidian Focus — OLED-friendly matte anthracite (#111216) to avoid black smearing */
export const ObsidianPalette: ThemePalette = {
  mode: 'obsidian',
  bg: '#111216',
  surface: '#1A1C22',
  surfaceElevated: '#22252E',
  surfacePressed: '#2A2E3A',
  border: '#272A34',
  borderSubtle: '#1F222B',

  text: '#F3F5F8',
  textSecondary: '#9CA6B8',
  textMuted: '#687387',

  emerald: '#10B981',
  emeraldSoft: 'rgba(16, 185, 129, 0.14)',
  emeraldBorder: 'rgba(16, 185, 129, 0.36)',

  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.14)',
  amberBorder: 'rgba(245, 158, 11, 0.36)',

  coral: '#EF4444',
  coralSoft: 'rgba(239, 68, 68, 0.14)',
  coralBorder: 'rgba(239, 68, 68, 0.36)',

  indigo: '#6366F1',
  indigoSoft: 'rgba(99, 102, 241, 0.16)',
  indigoBorder: 'rgba(99, 102, 241, 0.4)',

  violet: '#8B5CF6',
  violetSoft: 'rgba(139, 92, 246, 0.15)',

  cyan: '#06B6D4',
  cyanSoft: 'rgba(6, 182, 212, 0.14)',
  cyanBorder: 'rgba(6, 182, 212, 0.38)',

  pink: '#EC4899',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.75)',
};

/** Warm Paper — Calm physical notebook daylight aesthetic (#F8F7F4) */
export const WarmPaperPalette: ThemePalette = {
  mode: 'paper',
  bg: '#F8F7F4',
  surface: '#FFFFFF',
  surfaceElevated: '#F1EFE9',
  surfacePressed: '#E8E4DA',
  border: '#E4DFD5',
  borderSubtle: '#EDE9E0',

  text: '#1E293B',
  textSecondary: '#526075',
  textMuted: '#8894A6',

  emerald: '#059669',
  emeraldSoft: 'rgba(5, 150, 105, 0.11)',
  emeraldBorder: 'rgba(5, 150, 105, 0.32)',

  amber: '#D97706',
  amberSoft: 'rgba(217, 119, 6, 0.12)',
  amberBorder: 'rgba(217, 119, 6, 0.32)',

  coral: '#DC2626',
  coralSoft: 'rgba(220, 38, 38, 0.10)',
  coralBorder: 'rgba(220, 38, 38, 0.30)',

  indigo: '#4F46E5',
  indigoSoft: 'rgba(79, 70, 229, 0.10)',
  indigoBorder: 'rgba(79, 70, 229, 0.30)',

  violet: '#7C3AED',
  violetSoft: 'rgba(124, 58, 237, 0.11)',

  cyan: '#0891B2',
  cyanSoft: 'rgba(8, 145, 178, 0.11)',
  cyanBorder: 'rgba(8, 145, 178, 0.32)',

  pink: '#DB2777',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(15, 23, 42, 0.55)',
};

export const Palette = ObsidianPalette;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const VISUAL_EXCUSE_MATRIX: Array<{
  tag: string;
  emoji: string;
  subtitle: string;
  color: string;
}> = [
  {
    tag: 'Enerjim Bitti',
    emoji: '🔋',
    subtitle: 'Yorgunluk / Tükenmişlik',
    color: '#F59E0B',
  },
  {
    tag: 'Zaman Yetmedi',
    emoji: '⏳',
    subtitle: 'Plansızlık / Yoğunluk',
    color: '#8B5CF6',
  },
  {
    tag: 'Odaklanamadım',
    emoji: '🌀',
    subtitle: 'Erteleme / Sosyal Medya',
    color: '#EF4444',
  },
  {
    tag: 'Acil Durum',
    emoji: '⚡',
    subtitle: 'Elimde Olmayan Sebep',
    color: '#3B82F6',
  },
];

export const ENERGY_META: Record<
  EnergyLevel,
  { label: string; short: string; emoji: string; color: string }
> = {
  high: { label: 'Yüksek Efor', short: 'Yüksek', emoji: '⚡', color: '#F59E0B' },
  normal: { label: 'Normal Efor', short: 'Normal', emoji: '•', color: '#6366F1' },
  low: { label: 'Düşük Efor', short: 'Düşük', emoji: '🌿', color: '#10B981' },
};

export const MOOD_OPTIONS: Array<{
  key: DayMood;
  label: string;
  emoji: string;
  color: string;
  hint: string;
}> = [
  {
    key: 'harika',
    label: 'Harika',
    emoji: '🔥',
    color: '#10B981',
    hint: 'Kontrol tamamen bendeydi',
  },
  {
    key: 'verimli',
    label: 'Verimli',
    emoji: '✅',
    color: '#6366F1',
    hint: 'Temel hedefleri çıkardım',
  },
  {
    key: 'idare',
    label: 'İdare Eder',
    emoji: '🌗',
    color: '#F59E0B',
    hint: 'Aksaklıklar oldu ama sürdürdüm',
  },
  {
    key: 'dagildim',
    label: 'Dağıldım',
    emoji: '🌧️',
    color: '#EF4444',
    hint: 'Yarın temiz sayfa açıyorum',
  },
];

export const TAG_COLORS = [
  '#EF4444',
  '#F59E0B',
  '#8B5CF6',
  '#3B82F6',
  '#EC4899',
  '#14B8A6',
  '#10B981',
  '#F97316',
];
