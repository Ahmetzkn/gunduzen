import { DayMood } from '@/types/models';

export const Palette = {
  bg: '#0B0D10',
  surface: '#131720',
  surfaceElevated: '#1A202C',
  surfacePressed: '#222A38',
  border: '#252E3D',
  borderSubtle: '#1C222E',

  text: '#F3F5F8',
  textSecondary: '#98A4B5',
  textMuted: '#637085',

  // Semantic accents
  emerald: '#10B981',
  emeraldSoft: 'rgba(16, 185, 129, 0.14)',
  emeraldBorder: 'rgba(16, 185, 129, 0.35)',

  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.14)',
  amberBorder: 'rgba(245, 158, 11, 0.35)',

  coral: '#EF4444',
  coralSoft: 'rgba(239, 68, 68, 0.14)',
  coralBorder: 'rgba(239, 68, 68, 0.35)',

  indigo: '#6366F1',
  indigoSoft: 'rgba(99, 102, 241, 0.16)',
  indigoBorder: 'rgba(99, 102, 241, 0.4)',

  violet: '#8B5CF6',
  violetSoft: 'rgba(139, 92, 246, 0.15)',

  cyan: '#06B6D4',
  pink: '#EC4899',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.72)',
} as const;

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
    color: Palette.emerald,
    hint: 'Kontrol tamamen bendeydi',
  },
  {
    key: 'verimli',
    label: 'Verimli',
    emoji: '✅',
    color: Palette.indigo,
    hint: 'Temel hedefleri çıkardım',
  },
  {
    key: 'idare',
    label: 'İdare Eder',
    emoji: '🌗',
    color: Palette.amber,
    hint: 'Aksaklıklar oldu ama sürdürdüm',
  },
  {
    key: 'dagildim',
    label: 'Dağıldım',
    emoji: '🌧️',
    color: Palette.coral,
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
