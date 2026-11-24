import { inMemoryStorageAdapter } from '../src/services/supabaseClient';
import {
  darkColors,
  getTheme,
  lightColors,
  loadPersistedThemeMode,
  NOTE_COLOR_TINTS,
  resolveNoteCardBackground,
  savePersistedThemeMode,
  toggleThemeMode,
} from '../src/theme/theme';

describe('Task 2: Design System & Light/Dark Theme', () => {
  test('matches Figma Light Mode color palette and typography tokens', () => {
    const light = getTheme('light');
    expect(light.colors.background).toBe('#FAF8FF');
    expect(light.colors.surface).toBe('#FFFFFF');
    expect(light.colors.primary).toBe('#0EA5E9');
    expect(light.colors.primaryDeep).toBe('#006591');
    expect(light.colors.calloutBackground).toBe('#F0F9FF');
    expect(light.colors.textPrimary).toBe('#131B2E');
    expect(light.colors.textSecondary).toBe('#3E4850');
    expect(light.colors.textMuted).toBe('#6E7881');
    expect(light.colors.danger).toBe('#BA1A1A');
    expect(light.typography.headingFamily).toBe('Inter_700Bold');
    expect(light.typography.bodyFamily).toBe('Inter_400Regular');
  });

  test('provides Dark Mode palette and toggles cleanly', () => {
    expect(toggleThemeMode('light')).toBe('dark');
    expect(toggleThemeMode('dark')).toBe('light');

    const dark = getTheme('dark');
    expect(dark.colors).toEqual(darkColors);
    expect(dark.colors.background).toBe('#0F172A');
    expect(dark.colors.surface).toBe('#1E293B');
  });

  test('resolves note background tint for both Light and Dark mode', () => {
    expect(NOTE_COLOR_TINTS.length).toBeGreaterThanOrEqual(4);
    expect(resolveNoteCardBackground('#F0F9FF', 'light')).toBe('#F0F9FF');
    expect(resolveNoteCardBackground('#F0F9FF', 'dark')).toBe('#0C4A6E');
    expect(resolveNoteCardBackground('#UNKNOWN', 'light')).toBe(lightColors.surface);
    expect(resolveNoteCardBackground('#UNKNOWN', 'dark')).toBe(darkColors.surface);
  });

  test('persists and loads theme mode via storage adapter', async () => {
    await savePersistedThemeMode('dark', inMemoryStorageAdapter);
    expect(await loadPersistedThemeMode(inMemoryStorageAdapter)).toBe('dark');

    await savePersistedThemeMode('light', inMemoryStorageAdapter);
    expect(await loadPersistedThemeMode(inMemoryStorageAdapter)).toBe('light');
  });
});
