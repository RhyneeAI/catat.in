import { SupabaseClient } from '@supabase/supabase-js';
import {
  fetchCurrentAuthStatus,
  requestEmailChange,
  verifyEmailChangeOtp,
} from '../src/services/authService';
import {
  MAX_USERNAME_LENGTH,
  clampUsername,
  computeUserNoteStats,
  getInitials,
  isGoogleConnected,
  normalizeUsername,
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

  test('enforces max 30 characters for profile username', () => {
    expect(MAX_USERNAME_LENGTH).toBe(30);
    const overLimit = 'A'.repeat(42);
    expect(clampUsername(overLimit)).toHaveLength(30);
    expect(normalizeUsername(`  ${overLimit}  `)).toHaveLength(30);
    expect(normalizeUsername('  Luhung Pratama  ')).toBe('Luhung Pratama');
  });

  test('detects Google Connected vs Not Connected identity status', () => {
    expect(
      isGoogleConnected({
        identities: [{ provider: 'email' }, { provider: 'google' }],
        app_metadata: { provider: 'email', providers: ['email', 'google'] },
      })
    ).toBe(true);

    expect(
      isGoogleConnected({
        identities: [{ provider: 'email' }],
        app_metadata: { provider: 'email', providers: ['email'] },
      })
    ).toBe(false);

    expect(isGoogleConnected(null)).toBe(false);
  });

  test('requests email change with verification and verifies email_change OTP', async () => {
    const updateUser = jest.fn(async () => ({
      data: { user: { id: 'u1', new_email: 'baru@catat.in' } },
      error: null,
    }));
    const verifyOtp = jest.fn(async () => ({
      data: { user: { id: 'u1', email: 'baru@catat.in' }, session: null },
      error: null,
    }));
    const getUser = jest.fn(async () => ({
      data: {
        user: {
          id: 'u1',
          email: 'lama@catat.in',
          new_email: 'baru@catat.in',
          email_confirmed_at: '2026-11-24T00:00:00Z',
          identities: [{ provider: 'google' }],
          app_metadata: { providers: ['email', 'google'] },
        },
      },
      error: null,
    }));

    const mockClient = {
      auth: { updateUser, verifyOtp, getUser },
    } as unknown as SupabaseClient;

    await expect(
      requestEmailChange('lama@catat.in', 'lama@catat.in', mockClient)
    ).rejects.toThrow('berbeda');

    await requestEmailChange('BARU@catat.in', 'lama@catat.in', mockClient);
    expect(updateUser).toHaveBeenCalledWith(
      { email: 'baru@catat.in' },
      { emailRedirectTo: 'catatin://auth/callback' }
    );

    const status = await fetchCurrentAuthStatus(mockClient);
    expect(status).toEqual({
      email: 'lama@catat.in',
      pendingNewEmail: 'baru@catat.in',
      emailVerified: true,
      googleConnected: true,
    });

    await verifyEmailChangeOtp('baru@catat.in', '123456', mockClient);
    expect(verifyOtp).toHaveBeenCalledWith({
      email: 'baru@catat.in',
      token: '123456',
      type: 'email_change',
    });
  });
});
