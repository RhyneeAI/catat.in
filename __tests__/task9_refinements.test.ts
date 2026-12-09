import { SupabaseClient } from '@supabase/supabase-js';
import {
  adjustSpansForTextEdit,
  applyTextColorToRange,
  buildColoredTextSegments,
  formatDefaultNoteTitle,
  incrementDragToastCount,
  loadDragToastCount,
  loadNoteHistory,
  MAX_DRAG_TOAST_COUNT,
  MAX_NOTE_LABELS,
  saveNoteHistory,
  upsertLimitedLabels,
} from '../src/services/notesService';
import { uploadProfileAvatar } from '../src/services/profileService';
import { inMemoryStorageAdapter } from '../src/services/supabaseClient';
import {
  NOTE_PATTERNS,
  resolveNoteCardBackground,
  resolveNotePattern,
  TEXT_COLOR_OPTIONS,
} from '../src/theme/theme';
import { NoteBlock } from '../src/types/models';

describe('Task 9: Profile & Note Editor Refinements', () => {
  test('generates date-based default note titles for ID and EN', () => {
    const sampleDate = new Date('2026-11-24T10:00:00Z');
    expect(formatDefaultNoteTitle(sampleDate, 'id')).toBe('Catatan 24 Nov 2026');
    expect(formatDefaultNoteTitle(sampleDate, 'en')).toBe('Note 24 Nov 2026');
  });

  test('applies MS Word-style text colors to selected ranges and adjusts spans on edit', () => {
    expect(TEXT_COLOR_OPTIONS.length).toBeGreaterThanOrEqual(5);

    const text = 'Belajar Cloud Computing';
    // Highlight "Cloud" (index 8..13) in Sky Blue
    let spans = applyTextColorToRange([], 8, 13, '#0284C7');
    expect(spans).toEqual([{ start: 8, end: 13, color: '#0284C7' }]);

    // Highlight "Cloud Computing" (index 8..23) -> overlaps cleanly
    spans = applyTextColorToRange(spans, 14, 23, '#DC2626');
    const segments = buildColoredTextSegments(text, spans);
    expect(segments).toEqual([
      { text: 'Belajar ' },
      { text: 'Cloud', color: '#0284C7' },
      { text: ' ' },
      { text: 'Computing', color: '#DC2626' },
    ]);

    // Typing prefix shifts span offsets forward
    const updatedText = 'Saya Belajar Cloud Computing';
    const shifted = adjustSpansForTextEdit(spans, text, updatedText);
    expect(shifted[0]).toEqual({ start: 13, end: 18, color: '#0284C7' });
    expect(shifted[1]).toEqual({ start: 19, end: 28, color: '#DC2626' });
  });

  test('persists Undo/Redo history log across note reopen', async () => {
    const b1: NoteBlock[] = [{ id: '1', type: 'paragraph', content: 'First' }];
    const b2: NoteBlock[] = [{ id: '1', type: 'paragraph', content: 'Second' }];

    await saveNoteHistory(
      'note-hist-1',
      { entries: [b1, b2], index: 0 },
      inMemoryStorageAdapter
    );

    // Reopen when current note content matches b1 -> keeps b2 available for Redo!
    const restored = await loadNoteHistory(
      'note-hist-1',
      b1,
      inMemoryStorageAdapter
    );
    expect(restored.entries).toHaveLength(2);
    expect(restored.index).toBe(0);
  });

  test('tracks drag hint toast display limit up to 3 times', async () => {
    await inMemoryStorageAdapter.removeItem('catatin_drag_toast_count');
    expect(await loadDragToastCount(inMemoryStorageAdapter)).toBe(0);
    expect(await incrementDragToastCount(inMemoryStorageAdapter)).toBe(1);
    expect(await incrementDragToastCount(inMemoryStorageAdapter)).toBe(2);
    expect(await incrementDragToastCount(inMemoryStorageAdapter)).toBe(3);
    expect(await loadDragToastCount(inMemoryStorageAdapter)).toBe(
      MAX_DRAG_TOAST_COUNT
    );
  });

  test('resolves Mosaic & Texture backgrounds in Light and Dark mode', () => {
    expect(NOTE_PATTERNS.length).toBe(4);
    const pattern = resolveNotePattern('pattern:mosaic-sky');
    expect(pattern?.label).toBe('Mosaic Sky');
    expect(resolveNoteCardBackground('pattern:mosaic-sky', 'light')).toBe(
      '#F0F9FF'
    );
    expect(resolveNoteCardBackground('pattern:mosaic-sky', 'dark')).toBe(
      '#0C2D48'
    );
  });

  test('uploads user profile avatar to Supabase Storage bucket', async () => {
    const mockClient = {
      storage: {
        from: jest.fn(() => ({
          upload: jest.fn(async () => ({
            data: { path: 'u1/avatar/photo.jpg' },
            error: null,
          })),
          getPublicUrl: jest.fn((p: string) => ({
            data: {
              publicUrl: `https://nirgjolqfzjxbfwmwnuh.supabase.co/storage/v1/object/public/note-attachments/${p}`,
            },
          })),
        })),
      },
    } as unknown as SupabaseClient;

    const url = await uploadProfileAvatar(
      'u1',
      'photo.jpg',
      new Uint8Array([255, 216, 255]),
      'image/jpeg',
      mockClient
    );
    expect(url).toContain('note-attachments/u1/avatar/');
  });

  test('enforces maximum 3 labels per note while allowing color updates on existing labels', () => {
    expect(MAX_NOTE_LABELS).toBe(3);

    let res = upsertLimitedLabels(['Kuliah'], 'Kerja', 'success');
    expect(res.limitReached).toBe(false);
    expect(res.labels).toHaveLength(2);

    res = upsertLimitedLabels(res.labels, 'Pribadi', 'warning');
    expect(res.limitReached).toBe(false);
    expect(res.labels).toHaveLength(3);

    // 4th new label should be blocked
    const blocked = upsertLimitedLabels(res.labels, 'Skripsi', 'info');
    expect(blocked.limitReached).toBe(true);
    expect(blocked.labels).toHaveLength(3);

    // Updating an existing label variant still succeeds
    const recolored = upsertLimitedLabels(res.labels, 'kerja', 'danger');
    expect(recolored.limitReached).toBe(false);
    expect(recolored.labels).toHaveLength(3);
    expect(recolored.labels).toContain('Kerja::danger');
  });
});
