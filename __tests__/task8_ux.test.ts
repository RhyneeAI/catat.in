import {
  loadPersistedLanguage,
  savePersistedLanguage,
  translations,
} from '../src/i18n/translations';
import {
  popRoute,
  pushRoute,
  replaceTopRoute,
  NavRoute,
} from '../src/navigation/stackNavigation';
import {
  DEFAULT_PAGE_SIZE,
  nextPageCount,
  paginateItems,
} from '../src/services/notesService';
import { inMemoryStorageAdapter } from '../src/services/supabaseClient';
import { FONT_FAMILIES, getTheme } from '../src/theme/theme';

describe('Task 8: UX Enhancements (Stack Navigation, Lazy Loading, Inter Font & i18n EN/ID)', () => {
  test('pushes, pops, and replaces routes cleanly like Flutter Navigator stack', () => {
    let stack: NavRoute[] = [{ name: 'home' }];

    // Push Editor
    stack = pushRoute(stack, { name: 'editor', noteId: 'note-1' });
    expect(stack).toHaveLength(2);
    expect(stack[1]).toEqual({ name: 'editor', noteId: 'note-1' });

    // Prevent duplicate consecutive push of the exact same route
    stack = pushRoute(stack, { name: 'editor', noteId: 'note-1' });
    expect(stack).toHaveLength(2);

    // Push Profile from Editor
    stack = pushRoute(stack, { name: 'profile' });
    expect(stack).toHaveLength(3);

    // Pop back to Editor (does not exit app)
    const pop1 = popRoute(stack);
    expect(pop1.popped).toBe(true);
    expect(pop1.nextStack).toHaveLength(2);
    expect(pop1.nextStack[1]).toEqual({ name: 'editor', noteId: 'note-1' });

    // Replace Editor with Trash when deleting note
    stack = replaceTopRoute(pop1.nextStack, { name: 'trash' });
    expect(stack).toHaveLength(2);
    expect(stack[1]).toEqual({ name: 'trash' });

    // Pop back to Home
    const pop2 = popRoute(stack);
    expect(pop2.popped).toBe(true);
    expect(pop2.nextStack).toEqual([{ name: 'home' }]);

    // At root, popRoute returns popped: false so OS handles exit
    const popRoot = popRoute(pop2.nextStack);
    expect(popRoot.popped).toBe(false);
  });

  test('paginates notes and trash items incrementally for scroll lazy loading', () => {
    const items = Array.from({ length: 20 }, (_, i) => `item-${i + 1}`);
    const page1 = paginateItems(items, DEFAULT_PAGE_SIZE);
    expect(page1.visibleItems).toHaveLength(DEFAULT_PAGE_SIZE);
    expect(page1.hasMore).toBe(true);
    expect(page1.remainingCount).toBe(12);

    const nextCount = nextPageCount(DEFAULT_PAGE_SIZE, items.length);
    const page2 = paginateItems(items, nextCount);
    expect(page2.visibleItems).toHaveLength(16);
    expect(page2.hasMore).toBe(true);
    expect(page2.remainingCount).toBe(4);

    const finalCount = nextPageCount(nextCount, items.length);
    const page3 = paginateItems(items, finalCount);
    expect(page3.visibleItems).toHaveLength(20);
    expect(page3.hasMore).toBe(false);
    expect(page3.remainingCount).toBe(0);
  });

  test('configures Inter font families across typography tokens', () => {
    const theme = getTheme('light');
    expect(FONT_FAMILIES.regular).toBe('Inter_400Regular');
    expect(FONT_FAMILIES.bold).toBe('Inter_700Bold');
    expect(theme.typography.bodyFamily).toBe('Inter_400Regular');
    expect(theme.typography.headingFamily).toBe('Inter_700Bold');
  });

  test('supports EN and ID translations with Keluar Akun logout label and persistence', async () => {
    expect(translations.id.profile.logout).toBe('Keluar Akun');
    expect(translations.en.profile.logout).toBe('Keluar Akun');
    expect(translations.id.home.pinned).toBe('PINNED');
    expect(translations.en.home.others).toBe('OTHERS');

    await savePersistedLanguage('en', inMemoryStorageAdapter);
    expect(await loadPersistedLanguage(inMemoryStorageAdapter)).toBe('en');

    await savePersistedLanguage('id', inMemoryStorageAdapter);
    expect(await loadPersistedLanguage(inMemoryStorageAdapter)).toBe('id');
  });
});
