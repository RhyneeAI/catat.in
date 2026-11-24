import { SupabaseClient } from '@supabase/supabase-js';
import {
  fetchUserProfile,
  requestPasswordResetOtp,
  signInWithEmail,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmail,
  validateAuthForm,
  validateEmail,
  validatePassword,
  verifyOtpAndUpdatePassword,
} from '../src/services/authService';

function createMockSupabaseAuthClient() {
  return {
    auth: {
      signInWithPassword: jest.fn(async ({ email }) => ({
        data: { user: { id: 'u1', email }, session: { access_token: 'jwt_123' } },
        error: null,
      })),
      signUp: jest.fn(async ({ email, options }) => ({
        data: {
          user: { id: 'u2', email, user_metadata: options?.data },
          session: { access_token: 'jwt_signup' },
        },
        error: null,
      })),
      resetPasswordForEmail: jest.fn(async () => ({ data: {}, error: null })),
      verifyOtp: jest.fn(async () => ({
        data: { session: { access_token: 'jwt_recovery' } },
        error: null,
      })),
      updateUser: jest.fn(async () => ({
        data: { user: { id: 'u1' } },
        error: null,
      })),
      signInWithOAuth: jest.fn(async ({ provider }) => ({
        data: { provider, url: 'https://accounts.google.com/o/oauth2/auth' },
        error: null,
      })),
      signOut: jest.fn(async () => ({ error: null })),
    },
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          maybeSingle: jest.fn(async () => ({
            data: {
              id: 'u1',
              full_name: 'Luhung Catat',
              avatar_url: null,
              created_at: '2026-11-24T00:00:00Z',
              updated_at: '2026-11-24T00:00:00Z',
            },
            error: null,
          })),
        })),
      })),
    })),
  } as unknown as SupabaseClient;
}

describe('Task 3: Authentication, Forgot Password OTP & OAuth Flow', () => {
  test('validates email, password, and registration form inputs', () => {
    expect(validateEmail('student@kampus.ac.id')).toBe(true);
    expect(validateEmail('invalid-email')).toBe(false);
    expect(validatePassword('123456')).toBe(true);
    expect(validatePassword('123')).toBe(false);

    expect(validateAuthForm('register', 'user@mail.com', 'secret123', '')).toEqual({
      valid: false,
      error: 'Nama lengkap minimal 2 karakter.',
    });
    expect(validateAuthForm('register', 'user@mail.com', 'secret123', 'Budi')).toEqual({
      valid: true,
    });
  });

  test('signs in and signs up users with normalized email', async () => {
    const mockClient = createMockSupabaseAuthClient();

    const loginRes = await signInWithEmail('  User@Mail.com ', 'secret123', mockClient);
    expect(loginRes.user?.email).toBe('user@mail.com');
    expect(mockClient.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'user@mail.com',
      password: 'secret123',
    });

    const signUpRes = await signUpWithEmail(
      'NewUser@Mail.com',
      'secret123',
      'Rhynee User',
      mockClient
    );
    expect(signUpRes.user?.email).toBe('newuser@mail.com');
  });

  test('handles Forgot Password OTP request and password update', async () => {
    const mockClient = createMockSupabaseAuthClient();

    await requestPasswordResetOtp('user@mail.com', mockClient);
    expect(mockClient.auth.resetPasswordForEmail).toHaveBeenCalledWith('user@mail.com');

    const updated = await verifyOtpAndUpdatePassword(
      'user@mail.com',
      '654321',
      'newSecret99',
      mockClient
    );
    expect(updated.user?.id).toBe('u1');
    expect(mockClient.auth.verifyOtp).toHaveBeenCalledWith({
      email: 'user@mail.com',
      token: '654321',
      type: 'recovery',
    });
    expect(mockClient.auth.updateUser).toHaveBeenCalledWith({
      password: 'newSecret99',
    });
  });

  test('initiates Google OAuth flow and signs out cleanly', async () => {
    const mockClient = createMockSupabaseAuthClient();

    const oauth = await signInWithGoogleOAuth('catatin://auth/callback', mockClient);
    expect(oauth.url).toContain('accounts.google.com');

    const profile = await fetchUserProfile('u1', 'user@mail.com', mockClient);
    expect(profile.full_name).toBe('Luhung Catat');
    expect(profile.email).toBe('user@mail.com');

    await signOutUser(mockClient);
    expect(mockClient.auth.signOut).toHaveBeenCalled();
  });
});
