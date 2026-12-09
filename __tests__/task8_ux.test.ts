import {
  loadPersistedLanguage,
  savePersistedLanguage,
  translateCategoryName,
  translations,
} from '../src/i18n/translations';
import {
  popRoute,
  pushRoute,
  replaceTopRoute,
  NavRoute,
} from '../src/navigation/stackNavigation';
import {
  calculateTrashRetention,
  createQuickChecklistBlock,
  DEFAULT_PAGE_SIZE,
  formatRelativeTime,
  getChecklistProgress,
  nextPageCount,
  paginateItems,
} from '../src/services/notesService';
import { inMemoryStorageAdapter } from '../src/services/supabaseClient';
import { FONT_FAMILIES, getTheme } from '../src/theme/theme';
import { ChecklistBlock } from '../src/types/models';

describe('Task 8: UX Enhancements (Stack Navigation, Lazy Loading, Inter Font & i18n EN/ID)', () => {
  test('pushes, pops, and replaces routes cleanly like Flutter Navigator stack', () => {
    let stack: NavRoute[] = [{ name: 'home' }];

    stack = pushRoute(stack, { name: 'editor', noteId: 'note-1' });
    expect(stack).toHaveLength(2);
    expect(stack[1]).toEqual({ name: 'editor', noteId: 'note-1' });

    stack = pushRoute(stack, { name: 'editor', noteId: 'note-1' });
    expect(stack).toHaveLength(2);

    stack = pushRoute(stack, { name: 'profile' });
    expect(stack).toHaveLength(3);

    const pop1 = popRoute(stack);
    expect(pop1.popped).toBe(true);
    expect(pop1.nextStack).toHaveLength(2);
    expect(pop1.nextStack[1]).toEqual({ name: 'editor', noteId: 'note-1' });

    stack = replaceTopRoute(pop1.nextStack, { name: 'trash' });
    expect(stack).toHaveLength(2);
    expect(stack[1]).toEqual({ name: 'trash' });

    const pop2 = popRoute(stack);
    expect(pop2.popped).toBe(true);
    expect(pop2.nextStack).toEqual([{ name: 'home' }]);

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

  test('localizes menu names, categories, timestamps, and trash retention in EN and ID', async () => {
    expect(translations.id.home.navNotes).toBe('Catatan');
    expect(translations.id.home.navCompose).toBe('Tulis');
    expect(translations.id.home.navTrash).toBe('Sampah');
    expect(translations.id.editor.title).toBe('Editor Catatan');
    expect(translations.id.profile.title).toBe('Profil & Pengaturan');
    expect(translations.id.profile.logout).toBe('Keluar Akun');

    expect(translations.en.home.navNotes).toBe('Notes');
    expect(translations.en.home.navCompose).toBe('Compose');
    expect(translations.en.home.navTrash).toBe('Trash');
    expect(translations.en.editor.title).toBe('Note Editor');
    expect(translations.en.profile.title).toBe('Profile & Settings');
    expect(translations.en.profile.logout).toBe('Log Out');
    expect(translations.id.profile.googleConnected).toBe('Terhubung');
    expect(translations.id.profile.googleNotConnected).toBe('Belum Terhubung');
    expect(translations.en.profile.googleConnected).toBe('Connected');
    expect(translations.en.profile.googleNotConnected).toBe('Not Connected');

    expect(translateCategoryName('Kuliah', 'en')).toBe('Study');
    expect(translateCategoryName('Kerja', 'en')).toBe('Work');
    expect(translateCategoryName('Pribadi', 'en')).toBe('Personal');
    expect(translateCategoryName('Study', 'id')).toBe('Kuliah');

    const now = new Date('2026-11-24T08:00:00Z');
    expect(formatRelativeTime('2026-11-24T07:50:00Z', now, 'en')).toBe('10m ago');
    expect(formatRelativeTime('2026-11-24T07:50:00Z', now, 'id')).toBe('10 mnt lalu');

    const retEn = calculateTrashRetention('2026-11-22T08:00:00Z', now, 'en');
    expect(retEn.badgeText).toBe('28 days left');
    expect(retEn.deletedAgoText).toBe('Deleted 2 days ago');

    const chk: ChecklistBlock = {
      id: 'c1',
      type: 'checklist',
      items: [
        { id: '1', text: 'A', checked: true },
        { id: '2', text: 'B', checked: false },
      ],
    };
    expect(getChecklistProgress(chk, 'en').label).toBe('1 / 2 Done');
    expect(getChecklistProgress(chk, 'id').label).toBe('1 / 2 Selesai');

    await savePersistedLanguage('en', inMemoryStorageAdapter);
    expect(await loadPersistedLanguage(inMemoryStorageAdapter)).toBe('en');

    await savePersistedLanguage('id', inMemoryStorageAdapter);
    expect(await loadPersistedLanguage(inMemoryStorageAdapter)).toBe('id');

    expect(translations.id.home.navChecklist).toBe('Checklist');
    expect(translations.en.home.navChecklist).toBe('Checklist');
    const quickChk = createQuickChecklistBlock(1700000000000);
    expect(quickChk.type).toBe('checklist');
    expect(quickChk.items).toHaveLength(1);
    expect(quickChk.items[0].checked).toBe(false);
  });
});
