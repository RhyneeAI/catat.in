import { StorageAdapter, createAdaptiveStorage } from '../services/supabaseClient';
import { ThemeMode } from '../types/models';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceTinted: string;
  chipBackground: string;
  primary: string;
  primaryDeep: string;
  primaryHighlight: string;
  calloutBackground: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  danger: string;
  dangerSurface: string;
  success: string;
  shadow: string;
}

export interface ThemeTypography {
  headingFamily: string;
  bodyFamily: string;
  sizes: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
  };
}

export interface AppTheme {
  mode: ThemeMode;
  colors: ThemeColors;
  typography: ThemeTypography;
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
  };
  radii: {
    sm: number;
    md: number;
    lg: number;
    xl: number;
    pill: number;
  };
}

// Exact Figma tokens from node 82:2
export const lightColors: ThemeColors = {
  background: '#FAF8FF',
  surface: '#FFFFFF',
  surfaceMuted: '#F2F3FF',
  surfaceTinted: '#EAEDFF',
  chipBackground: '#E2E7FF',
  primary: '#0EA5E9',
  primaryDeep: '#006591',
  primaryHighlight: '#C4E7FF',
  calloutBackground: '#F0F9FF',
  textPrimary: '#131B2E',
  textSecondary: '#3E4850',
  textMuted: '#6E7881',
  border: '#E2E7FF',
  danger: '#BA1A1A',
  dangerSurface: '#FFDAD6',
  success: '#10B981',
  shadow: 'rgba(19, 27, 46, 0.06)',
};

export const darkColors: ThemeColors = {
  background: '#0F172A',
  surface: '#1E293B',
  surfaceMuted: '#1E293B',
  surfaceTinted: '#334155',
  chipBackground: '#334155',
  primary: '#38BDF8',
  primaryDeep: '#7DD3FC',
  primaryHighlight: '#0C4A6E',
  calloutBackground: '#082F49',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  border: '#334155',
  danger: '#F87171',
  dangerSurface: '#450A0A',
  success: '#34D399',
  shadow: 'rgba(0, 0, 0, 0.35)',
};

export const typography: ThemeTypography = {
  headingFamily: 'Plus Jakarta Sans',
  bodyFamily: 'Inter',
  sizes: {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 17,
    xl: 22,
    xxl: 26,
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 9999,
};

export const NOTE_COLOR_TINTS = [
  { label: 'Default White', hex: '#FFFFFF', darkHex: '#1E293B' },
  { label: 'Ice Blue', hex: '#F0F9FF', darkHex: '#0C4A6E' },
  { label: 'Lavender Mist', hex: '#F2F3FF', darkHex: '#1E1B4B' },
  { label: 'Warm Amber', hex: '#FEF3C7', darkHex: '#451A03' },
  { label: 'Mint Leaf', hex: '#ECFDF5', darkHex: '#064E3B' },
  { label: 'Rose Quartz', hex: '#FCE7F3', darkHex: '#500724' },
];

export const THEME_STORAGE_KEY = 'catatin_theme_mode';

export function getTheme(mode: ThemeMode): AppTheme {
  return {
    mode,
    colors: mode === 'dark' ? darkColors : lightColors,
    typography,
    spacing,
    radii,
  };
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  return current === 'light' ? 'dark' : 'light';
}

export function resolveNoteCardBackground(colorTint: string | undefined, mode: ThemeMode): string {
  const normalized = (colorTint || '#FFFFFF').toUpperCase();
  const matched = NOTE_COLOR_TINTS.find((item) => item.hex.toUpperCase() === normalized);
  if (matched) {
    return mode === 'dark' ? matched.darkHex : matched.hex;
  }
  return mode === 'dark' ? darkColors.surface : lightColors.surface;
}

export async function loadPersistedThemeMode(
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<ThemeMode> {
  const saved = await storage.getItem(THEME_STORAGE_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

export async function savePersistedThemeMode(
  mode: ThemeMode,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  await storage.setItem(THEME_STORAGE_KEY, mode);
}
