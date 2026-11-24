import { SupabaseClient } from '@supabase/supabase-js';
import {
  batchMoveNotesToTrash,
  calculateTrashRetention,
  emptyUserTrash,
  moveNoteToTrash,
  partitionExpiredTrashNotes,
  permanentlyDeleteNote,
  restoreNoteFromTrash,
} from '../src/services/notesService';
import { Note } from '../src/types/models';

describe('Task 6: Trash Screen & 30-Day Retention Policy', () => {
  const now = new Date('2026-11-24T08:00:00Z');

  test('calculates remaining retention days and flags urgent notes (<= 7 days)', () => {
    // Deleted 2 days ago -> 28 days left (normal)
    const recent = calculateTrashRetention('2026-11-22T08:00:00Z', now);
    expect(recent.daysElapsed).toBe(2);
    expect(recent.daysRemaining).toBe(28);
    expect(recent.isUrgent).toBe(false);
    expect(recent.badgeText).toBe('28 hari tersisa');
    expect(recent.deletedAgoText).toBe('Dihapus 2 hari lalu');

    // Deleted 24 days ago -> 6 days left (urgent red badge in Figma!)
    const urgent = calculateTrashRetention('2026-10-31T08:00:00Z', now);
    expect(urgent.daysElapsed).toBe(24);
    expect(urgent.daysRemaining).toBe(6);
    expect(urgent.isUrgent).toBe(true);
    expect(urgent.badgeText).toBe('6 hari tersisa');
    expect(urgent.deletedAgoText).toBe('Dihapus 24 hari lalu');
  });

  test('partitions active trash vs expired (> 30 days) trash notes', () => {
    const notes: Note[] = [
      {
        id: 't1',
        user_id: 'u1',
        category_id: null,
        title: 'Draft Desain Logo Lama',
        content: [],
        labels: ['Desain'],
        color_tint: '#FFFFFF',
        is_pinned: false,
        word_count: 10,
        deleted_at: '2026-11-22T08:00:00Z', // 2 days ago
        created_at: '2026-11-01T08:00:00Z',
        updated_at: '2026-11-22T08:00:00Z',
      },
      {
        id: 't2',
        user_id: 'u1',
        category_id: null,
        title: 'Catatan Kadaluarsa 35 Hari',
        content: [],
        labels: [],
        color_tint: '#FFFFFF',
        is_pinned: false,
        word_count: 5,
        deleted_at: '2026-10-15T08:00:00Z', // > 30 days ago
        created_at: '2026-10-01T08:00:00Z',
        updated_at: '2026-10-15T08:00:00Z',
      },
    ];

    const { validTrash, expiredTrash } = partitionExpiredTrashNotes(notes, now);
    expect(validTrash).toHaveLength(1);
    expect(validTrash[0].id).toBe('t1');
    expect(expiredTrash).toHaveLength(1);
    expect(expiredTrash[0].id).toBe('t2');
  });

  test('moves to trash, restores, permanently deletes with attachments, and empties trash', async () => {
    const removeStorageMock = jest.fn(async () => ({ data: [], error: null }));
    const mockClient = {
      from: jest.fn(() => ({
        update: jest.fn((payload) => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn(async () => ({
                data: { id: 'n1', ...payload },
                error: null,
              })),
            })),
          })),
        })),
        delete: jest.fn(() => ({
          eq: jest.fn(() => ({
            not: jest.fn(async () => ({ error: null })),
            then: (resolve: (v: { error: null }) => void) => resolve({ error: null }),
          })),
        })),
      })),
      storage: {
        from: jest.fn(() => ({
          remove: removeStorageMock,
        })),
      },
    } as unknown as SupabaseClient;

    const trashed = await moveNoteToTrash('n1', mockClient);
    expect(trashed.deleted_at).toBeTruthy();
    expect(trashed.is_pinned).toBe(false);

    const restored = await restoreNoteFromTrash('n1', mockClient);
    expect(restored.deleted_at).toBeNull();

    const noteWithImage: Note = {
      id: 'n-img',
      user_id: 'u1',
      category_id: null,
      title: 'Sketsa',
      content: [
        {
          id: 'img1',
          type: 'image',
          url: 'https://example.com/sketch.png',
          filename: 'sketch.png',
          storagePath: 'u1/n-img/sketch.png',
        },
      ],
      labels: [],
      color_tint: '#FFFFFF',
      is_pinned: false,
      word_count: 1,
      deleted_at: '2026-11-22T08:00:00Z',
      created_at: '2026-11-01T08:00:00Z',
      updated_at: '2026-11-22T08:00:00Z',
    };

    await permanentlyDeleteNote(noteWithImage, mockClient);
    expect(removeStorageMock).toHaveBeenCalledWith(['u1/n-img/sketch.png']);

    await emptyUserTrash('u1', [noteWithImage], mockClient);
    expect(removeStorageMock).toHaveBeenCalledTimes(2);
  });

  test('batch moves multiple selected notes to Trash at once', async () => {
    const inMock = jest.fn(async () => ({ error: null }));
    const updateMock = jest.fn(() => ({ in: inMock }));
    const mockClient = {
      from: jest.fn(() => ({
        update: updateMock,
      })),
    } as unknown as SupabaseClient;

    await batchMoveNotesToTrash(['n1', 'n2', 'n3'], mockClient);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        is_pinned: false,
        deleted_at: expect.any(String),
      })
    );
    expect(inMock).toHaveBeenCalledWith('id', ['n1', 'n2', 'n3']);
  });
});
