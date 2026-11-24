import { SupabaseClient } from '@supabase/supabase-js';
import {
  computeUserNoteStats,
  getInitials,
  updateUserProfile,
} from '../src/services/profileService';
import { Category, Note } from '../src/types/models';

describe('Task 7: Profile Screen, User Statistics & Logout Integration', () => {
  const activeNotes: Note[] = [
    {
      id: 'n1',
      user_id: 'u1',
      category_id: 'c1',
      title: 'Rencana Skripsi',
      content: [],
      labels: ['Kuliah'],
      color_tint: '#FFFFFF',
      is_pinned: true,
      word_count: 284,
      deleted_at: null,
      created_at: '2026-11-24T00:00:00Z',
      updated_at: '2026-11-24T00:00:00Z',
    },
    {
      id: 'n2',
      user_id: 'u1',
      category_id: 'c2',
      title: 'Belanja Bulanan',
      content: [],
      labels: ['Pribadi'],
      color_tint: '#FFFFFF',
      is_pinned: false,
      word_count: 46,
      deleted_at: null,
      created_at: '2026-11-24T00:00:00Z',
      updated_at: '2026-11-24T00:00:00Z',
    },
  ];

  const trashNotes: Note[] = [
    {
      id: 't1',
      user_id: 'u1',
      category_id: null,
      title: 'Draft Lama',
      content: [],
      labels: [],
      color_tint: '#FFFFFF',
      is_pinned: false,
      word_count: 20,
      deleted_at: '2026-11-20T00:00:00Z',
      created_at: '2026-11-01T00:00:00Z',
      updated_at: '2026-11-20T00:00:00Z',
    },
  ];

  const categories: Category[] = [
    { id: 'c1', user_id: 'u1', name: 'Kuliah', icon: 'school', color: null, created_at: '' },
    { id: 'c2', user_id: 'u1', name: 'Kerja', icon: 'briefcase', color: null, created_at: '' },
    { id: 'c3', user_id: 'u1', name: 'Pribadi', icon: 'user', color: null, created_at: '' },
  ];

  test('computes accurate active, pinned, trash, category, and total word statistics', () => {
    const stats = computeUserNoteStats(activeNotes, trashNotes, categories);
    expect(stats).toEqual({
      activeCount: 2,
      pinnedCount: 1,
      trashCount: 1,
      categoryCount: 3,
      totalWords: 330,
    });
  });

  test('extracts user initials from full name or email', () => {
    expect(getInitials('Luhung Catat')).toBe('LC');
    expect(getInitials('rhynee.ai@gmail.com')).toBe('RA');
    expect(getInitials('')).toBe('CI');
  });

  test('updates user profile in Supabase profiles table', async () => {
    const mockClient = {
      from: jest.fn(() => ({
        upsert: jest.fn((payload) => ({
          select: jest.fn(() => ({
            single: jest.fn(async () => ({
              data: {
                ...payload,
                avatar_url: null,
                created_at: '2026-11-24T00:00:00Z',
              },
              error: null,
            })),
          })),
        })),
      })),
    } as unknown as SupabaseClient;

    const updated = await updateUserProfile(
      'u1',
      { full_name: 'Luhung Cloud' },
      mockClient
    );
    expect(updated.id).toBe('u1');
    expect(updated.full_name).toBe('Luhung Cloud');
  });
});
