import { inMemoryStorageAdapter } from '../src/services/supabaseClient';
import {
  applyCustomNoteOrder,
  filterAndSplitNotes,
  formatLabelBadge,
  formatRelativeTime,
  getNotePrimaryBadge,
  loadPersistedNoteOrder,
  moveNoteInOrder,
  parseLabelBadge,
  savePersistedNoteOrder,
  summarizeNoteCard,
} from '../src/services/notesService';
import {
  cycleBadgeVariant,
  resolveBadgeColors,
} from '../src/theme/theme';
import { Note } from '../src/types/models';

const sampleNotes: Note[] = [
  {
    id: 'n1',
    user_id: 'u1',
    category_id: 'cat-kuliah',
    category_name: 'Kuliah',
    title: 'Rencana Semester 6',
    content: [
      {
        id: 'b1',
        type: 'checklist',
        items: [
          { id: 'c1', text: 'Daftar seminar judul', checked: true },
          { id: 'c2', text: 'Review jurnal AI', checked: true },
          { id: 'c3', text: 'Konsultasi dosen pembimbing', checked: false },
        ],
      },
    ],
    labels: ['Kuliah::warning'],
    color_tint: '#FFFFFF',
    is_pinned: true,
    word_count: 12,
    deleted_at: null,
    created_at: '2026-11-24T07:00:00Z',
    updated_at: '2026-11-24T07:50:00Z',
  },
  {
    id: 'n2',
    user_id: 'u1',
    category_id: 'cat-kerja',
    category_name: 'Kerja',
    title: 'Sprint Backlog CATAT.IN',
    content: [
      {
        id: 'b2',
        type: 'paragraph',
        content: 'Redesign UI mobile notes blending Keep & Notion components.',
      },
    ],
    labels: ['Kerja::secondary'],
    color_tint: '#FFFFFF',
    is_pinned: true,
    word_count: 10,
    deleted_at: null,
    created_at: '2026-11-24T06:00:00Z',
    updated_at: '2026-11-24T07:00:00Z',
  },
  {
    id: 'n3',
    user_id: 'u1',
    category_id: 'cat-pribadi',
    category_name: 'Pribadi',
    title: 'Belanja Bulanan',
    content: [
      {
        id: 'b3',
        type: 'checklist',
        items: [
          { id: 'c4', text: 'Kopi arabika', checked: true },
          { id: 'c5', text: 'Oat milk almond', checked: false },
        ],
      },
    ],
    labels: ['Pribadi'],
    color_tint: '#FFFFFF',
    is_pinned: false,
    word_count: 8,
    deleted_at: null,
    created_at: '2026-11-23T07:00:00Z',
    updated_at: '2026-11-23T07:00:00Z',
  },
  {
    id: 'n4',
    user_id: 'u1',
    category_id: 'cat-pribadi',
    category_name: 'Pribadi',
    title: 'Draft Lama di Sampah',
    content: [],
    labels: [],
    color_tint: '#FFFFFF',
    is_pinned: false,
    word_count: 0,
    deleted_at: '2026-11-20T07:00:00Z',
    created_at: '2026-11-10T07:00:00Z',
    updated_at: '2026-11-20T07:00:00Z',
  },
];

describe('Task 4: Home Notes List, Categories, Bootstrap Badges & Note Reordering', () => {
  test('splits active notes into PINNED and LAINNYA excluding Trash notes', () => {
    const { pinned, others } = filterAndSplitNotes(sampleNotes);
    expect(pinned).toHaveLength(2);
    expect(others).toHaveLength(1);
    expect(others[0].title).toBe('Belanja Bulanan');
  });

  test('filters notes by category chip even with encoded badge color variant', () => {
    const kuliahOnly = filterAndSplitNotes(sampleNotes, { categoryName: 'Kuliah' });
    expect(kuliahOnly.pinned).toHaveLength(1);
    expect(kuliahOnly.pinned[0].title).toBe('Rencana Semester 6');
    expect(kuliahOnly.others).toHaveLength(0);

    const searchChecklist = filterAndSplitNotes(sampleNotes, {
      searchQuery: 'arabika',
    });
    expect(searchChecklist.pinned).toHaveLength(0);
    expect(searchChecklist.others).toHaveLength(1);
    expect(searchChecklist.others[0].id).toBe('n3');
  });

  test('parses, formats, cycles, and resolves Bootstrap badge color variants', () => {
    expect(parseLabelBadge('Kuliah::warning')).toEqual({
      name: 'Kuliah',
      variant: 'warning',
    });
    expect(parseLabelBadge('Pribadi')).toEqual({
      name: 'Pribadi',
      variant: 'primary',
    });
    expect(formatLabelBadge('Kerja', 'secondary')).toBe('Kerja::secondary');
    expect(formatLabelBadge('Kuliah', 'primary')).toBe('Kuliah');

    expect(getNotePrimaryBadge(sampleNotes[0])).toEqual({
      name: 'Kuliah',
      variant: 'warning',
    });
    expect(cycleBadgeVariant('primary')).toBe('secondary');
    expect(cycleBadgeVariant('secondary')).toBe('warning');
    expect(cycleBadgeVariant('info')).toBe('primary');

    const warningLight = resolveBadgeColors('warning', 'light');
    expect(warningLight.background).toBe('#FFF3CD');
    expect(warningLight.text).toBe('#664D03');
  });

  test('reorders notes freely and persists custom order', async () => {
    const active = sampleNotes.filter((n) => n.deleted_at === null);
    const moved = moveNoteInOrder(active, 'n2', 'prev');
    expect(moved.map((n) => n.id)).toEqual(['n2', 'n1', 'n3']);

    await savePersistedNoteOrder('u1', ['n3', 'n2', 'n1'], inMemoryStorageAdapter);
    const loadedOrder = await loadPersistedNoteOrder('u1', inMemoryStorageAdapter);
    expect(loadedOrder).toEqual(['n3', 'n2', 'n1']);

    const applied = applyCustomNoteOrder(active, loadedOrder);
    expect(applied.map((n) => n.id)).toEqual(['n3', 'n2', 'n1']);
  });

  test('summarizes note cards and formats relative timestamps matching Figma', () => {
    const summary1 = summarizeNoteCard(sampleNotes[0]);
    expect(summary1.checklistItems).toHaveLength(3);
    expect(summary1.checklistItems[0].checked).toBe(true);

    const summary2 = summarizeNoteCard(sampleNotes[1]);
    expect(summary2.snippet).toContain('Redesign UI mobile notes');

    const now = new Date('2026-11-24T08:00:00Z');
    expect(formatRelativeTime('2026-11-24T07:50:00Z', now)).toBe('10 mnt lalu');
    expect(formatRelativeTime('2026-11-24T07:00:00Z', now)).toBe('1 jam lalu');
    expect(formatRelativeTime('2026-11-23T08:00:00Z', now)).toBe('Kemarin');
  });
});
