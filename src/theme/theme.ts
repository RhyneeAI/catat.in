import { StorageAdapter, createAdaptiveStorage } from '../services/supabaseClient';
import { BadgeVariant, NotePatternId, ThemeMode } from '../types/models';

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
  surfaceMuted: '#273549',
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

export const FONT_FAMILIES = {
  regular: 'Inter_400Regular',
  italic: 'Inter_400Regular_Italic',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
} as const;

export const typography: ThemeTypography = {
  headingFamily: FONT_FAMILIES.bold,
  bodyFamily: FONT_FAMILIES.regular,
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

export interface NotePatternOption {
  id: NotePatternId;
  value: string;
  label: string;
  baseLight: string;
  baseDark: string;
  accentLight: string;
  accentDark: string;
  secondaryLight: string;
  secondaryDark: string;
  kind: 'mosaic' | 'dots' | 'grid';
}

export const NOTE_PATTERNS: NotePatternOption[] = [
  {
    id: 'mosaic-sky',
    value: 'pattern:mosaic-sky',
    label: 'Mosaic Sky',
    baseLight: '#F0F9FF',
    baseDark: '#0C2D48',
    accentLight: 'rgba(14, 165, 233, 0.16)',
    accentDark: 'rgba(56, 189, 248, 0.18)',
    secondaryLight: 'rgba(99, 102, 241, 0.10)',
    secondaryDark: 'rgba(129, 140, 248, 0.14)',
    kind: 'mosaic',
  },
  {
    id: 'mosaic-warm',
    value: 'pattern:mosaic-warm',
    label: 'Mosaic Pastel',
    baseLight: '#FFFBEB',
    baseDark: '#2E1F0F',
    accentLight: 'rgba(245, 158, 11, 0.16)',
    accentDark: 'rgba(251, 191, 36, 0.16)',
    secondaryLight: 'rgba(244, 63, 94, 0.10)',
    secondaryDark: 'rgba(251, 113, 133, 0.14)',
    kind: 'mosaic',
  },
  {
    id: 'texture-dots',
    value: 'pattern:texture-dots',
    label: 'Dot Texture',
    baseLight: '#FAF8FF',
    baseDark: '#162032',
    accentLight: 'rgba(100, 116, 139, 0.22)',
    accentDark: 'rgba(148, 163, 184, 0.24)',
    secondaryLight: 'rgba(14, 165, 233, 0.08)',
    secondaryDark: 'rgba(56, 189, 248, 0.08)',
    kind: 'dots',
  },
  {
    id: 'texture-grid',
    value: 'pattern:texture-grid',
    label: 'Grid Paper',
    baseLight: '#F8FAFC',
    baseDark: '#131C2E',
    accentLight: 'rgba(148, 163, 184, 0.22)',
    accentDark: 'rgba(148, 163, 184, 0.18)',
    secondaryLight: 'rgba(14, 165, 233, 0.06)',
    secondaryDark: 'rgba(56, 189, 248, 0.08)',
    kind: 'grid',
  },
];

export interface TextColorOption {
  label: string;
  color: string | null;
  swatch: string;
}

export const TEXT_COLOR_OPTIONS: TextColorOption[] = [
  { label: 'Default', color: null, swatch: '#131B2E' },
  { label: 'Sky Blue', color: '#0284C7', swatch: '#0284C7' },
  { label: 'Crimson', color: '#DC2626', swatch: '#DC2626' },
  { label: 'Emerald', color: '#16A34A', swatch: '#16A34A' },
  { label: 'Amber', color: '#D97706', swatch: '#D97706' },
  { label: 'Violet', color: '#7C3AED', swatch: '#7C3AED' },
];

export function resolveNotePattern(colorTint: string | undefined): NotePatternOption | null {
  if (!colorTint || !colorTint.startsWith('pattern:')) {
    return null;
  }
  return NOTE_PATTERNS.find((p) => p.value === colorTint) ?? null;
}

export const THEME_STORAGE_KEY = 'catatin_theme_mode';

export interface BadgeColorPalette {
  variant: BadgeVariant;
  label: string;
  light: { background: string; text: string; border: string };
  dark: { background: string; text: string; border: string };
}

export const BADGE_VARIANT_ORDER: BadgeVariant[] = [
  'primary',
  'secondary',
  'warning',
  'success',
  'danger',
  'info',
];

export const BADGE_PALETTES: Record<BadgeVariant, BadgeColorPalette> = {
  primary: {
    variant: 'primary',
    label: 'Primary',
    light: { background: '#CFE2FF', text: '#084298', border: '#9EC5FE' },
    dark: { background: '#1D4ED8', text: '#DBEAFE', border: '#3B82F6' },
  },
  secondary: {
    variant: 'secondary',
    label: 'Secondary',
    light: { background: '#E2E3E5', text: '#41464B', border: '#C4C8CB' },
    dark: { background: '#475569', text: '#F1F5F9', border: '#64748B' },
  },
  warning: {
    variant: 'warning',
    label: 'Warning',
    light: { background: '#FFF3CD', text: '#664D03', border: '#FFE69C' },
    dark: { background: '#854D0E', text: '#FEF08A', border: '#EAB308' },
  },
  success: {
    variant: 'success',
    label: 'Success',
    light: { background: '#D1E7DD', text: '#0F5132', border: '#A3CFBB' },
    dark: { background: '#166534', text: '#BBF7D0', border: '#22C55E' },
  },
  danger: {
    variant: 'danger',
    label: 'Danger',
    light: { background: '#F8D7DA', text: '#842029', border: '#F1AEB5' },
    dark: { background: '#991B1B', text: '#FECACA', border: '#EF4444' },
  },
  info: {
    variant: 'info',
    label: 'Info',
    light: { background: '#CFF4FC', text: '#055160', border: '#9EEAF9' },
    dark: { background: '#155E75', text: '#CFFAFE', border: '#06B6D4' },
  },
};

export function resolveBadgeColors(
  variant: BadgeVariant,
  mode: ThemeMode
): { background: string; text: string; border: string } {
  const palette = BADGE_PALETTES[variant] ?? BADGE_PALETTES.primary;
  return mode === 'dark' ? palette.dark : palette.light;
}

export function cycleBadgeVariant(current: BadgeVariant): BadgeVariant {
  const idx = BADGE_VARIANT_ORDER.indexOf(current);
  const nextIdx = (idx + 1) % BADGE_VARIANT_ORDER.length;
  return BADGE_VARIANT_ORDER[nextIdx];
}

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
  const pattern = resolveNotePattern(colorTint);
  if (pattern) {
    return mode === 'dark' ? pattern.baseDark : pattern.baseLight;
  }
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
