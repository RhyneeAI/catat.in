import { SupabaseClient } from '@supabase/supabase-js';
import {
  changePasswordWithCredentials,
  extractAuthParamsFromUrl,
  fetchUserProfile,
  getAuthRedirectUrl,
  handleAuthDeepLink,
  launchOAuthFlow,
  requestPasswordResetOtp,
  signInWithEmail,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmail,
  updateRecoveredPassword,
  validateAuthForm,
  validateEmail,
  validatePassword,
  validatePasswordWithConfirm,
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
    expect(validatePassword('abc123')).toBe(true);
    expect(validatePassword('123456')).toBe(false);
    expect(validatePassword('abcdef')).toBe(false);
    expect(validatePassword('a12')).toBe(false);
    expect(validatePasswordWithConfirm('abc123', 'abc124').valid).toBe(false);
    expect(validatePasswordWithConfirm('abc123', 'abc123').valid).toBe(true);

    expect(validateAuthForm('register', 'user@mail.com', 'secret123', '')).toEqual({
      valid: false,
      error: 'Nama lengkap minimal 2 karakter.',
    });
    expect(validateAuthForm('register', 'user@mail.com', '123456', 'Budi')).toEqual({
      valid: false,
      error: 'Kata sandi minimal 6 karakter (kombinasi huruf dan angka).',
    });
    expect(validateAuthForm('register', 'user@mail.com', 'secret123', 'Budi', 'secret123')).toEqual({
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

  test('handles Forgot Password reset link & optional OTP password update', async () => {
    const mockClient = createMockSupabaseAuthClient();

    await requestPasswordResetOtp('user@mail.com', mockClient);
    expect(mockClient.auth.resetPasswordForEmail).toHaveBeenCalledWith(
      'user@mail.com',
      { redirectTo: 'catatin://auth/callback' }
    );

    const updated = await verifyOtpAndUpdatePassword(
      'user@mail.com',
      '654321',
      'newSecret99',
      mockClient,
      'newSecret99'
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

    await updateRecoveredPassword('pass123', 'pass123', mockClient);
    expect(mockClient.auth.updateUser).toHaveBeenCalledWith({
      password: 'pass123',
    });
  });

  test('supports Change Password with old/new/confirm policy and deep-link recovery parsing', async () => {
    const mockClient = {
      ...createMockSupabaseAuthClient(),
      auth: {
        ...createMockSupabaseAuthClient().auth,
        exchangeCodeForSession: jest.fn(async () => ({ data: {}, error: null })),
        setSession: jest.fn(async () => ({ data: {}, error: null })),
      },
    } as unknown as SupabaseClient;

    await expect(
      changePasswordWithCredentials(
        'user@mail.com',
        'oldPass1',
        '123456',
        '123456',
        mockClient
      )
    ).rejects.toThrow('huruf dan angka');

    await expect(
      changePasswordWithCredentials(
        'user@mail.com',
        'oldPass1',
        'newPass1',
        'mismatch1',
        mockClient
      )
    ).rejects.toThrow('tidak cocok');

    await changePasswordWithCredentials(
      'user@mail.com',
      'oldPass1',
      'newPass1',
      'newPass1',
      mockClient
    );
    expect(mockClient.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'user@mail.com',
      password: 'oldPass1',
    });
    expect(mockClient.auth.updateUser).toHaveBeenCalledWith({
      password: 'newPass1',
    });
    expect(mockClient.auth.signOut).toHaveBeenCalled();

    const parsed = extractAuthParamsFromUrl(
      'catatin://auth/callback#access_token=abc&refresh_token=def&type=recovery'
    );
    expect(parsed.type).toBe('recovery');
    expect(parsed.accessToken).toBe('abc');

    const dl = await handleAuthDeepLink(
      'catatin://auth/callback#access_token=abc&refresh_token=def&type=recovery',
      mockClient
    );
    expect(dl).toEqual({ handled: true, isRecovery: true });
    expect(mockClient.auth.setSession).toHaveBeenCalledWith({
      access_token: 'abc',
      refresh_token: 'def',
    });

    // Duplicate callback URL should be idempotent and not call setSession twice
    const dlDup = await handleAuthDeepLink(
      'catatin://auth/callback#access_token=abc&refresh_token=def&type=recovery',
      mockClient
    );
    expect(dlDup).toEqual({ handled: true, isRecovery: true });
    expect(mockClient.auth.setSession).toHaveBeenCalledTimes(1);

    // Duplicate or concurrent callback URLs should share the same in-flight promise and call setSession once
    const concurrentUrl =
      'exp://192.168.1.9:8081/--/auth/callback#access_token=xyz&refresh_token=uvw';
    const [dlA, dlB] = await Promise.all([
      handleAuthDeepLink(concurrentUrl, mockClient),
      handleAuthDeepLink(concurrentUrl, mockClient),
    ]);
    expect(dlA).toEqual({ handled: true, isRecovery: false });
    expect(dlB).toEqual({ handled: true, isRecovery: false });
    expect(mockClient.auth.setSession).toHaveBeenCalledTimes(2); // 1 from earlier URL + 1 from concurrent pair

    await expect(
      handleAuthDeepLink(
        'exp://192.168.1.5:8081/--/auth/callback?error=access_denied&error_description=User+cancelled',
        mockClient
      )
    ).rejects.toThrow('User cancelled');

    expect(getAuthRedirectUrl('exp://192.168.1.5:8081/--/')).toBe(
      'exp://192.168.1.5:8081/--/auth/callback'
    );
    expect(getAuthRedirectUrl('exp://192.168.1.5:8081/--/auth/callback')).toBe(
      'exp://192.168.1.5:8081/--/auth/callback'
    );
    expect(getAuthRedirectUrl('exp://192.168.1.5:8081')).toBe(
      'exp://192.168.1.5:8081/--/auth/callback'
    );
    expect(getAuthRedirectUrl('catatin://')).toBe('catatin://auth/callback');
    expect(getAuthRedirectUrl(undefined, 'http://localhost:3000')).toBe(
      'http://localhost:3000'
    );
    expect(getAuthRedirectUrl('http://localhost:3000/')).toBe(
      'http://localhost:3000'
    );

    const webRedirect = jest.fn();
    await launchOAuthFlow(
      'https://accounts.google.com/o/oauth2/auth',
      'http://localhost:3000',
      webRedirect
    );
    expect(webRedirect).toHaveBeenCalledWith(
      'https://accounts.google.com/o/oauth2/auth'
    );
  });

  test('initiates Google OAuth flow and signs out cleanly', async () => {
    const mockClient = createMockSupabaseAuthClient();

    const oauth = await signInWithGoogleOAuth('catatin://auth/callback', mockClient);
    expect(oauth.url).toContain('accounts.google.com');

    const profile = await fetchUserProfile('u1', 'user@mail.com', mockClient);
    expect(profile.full_name).toBe('Luhung Catat');
    expect(profile.email).toBe('user@mail.com');

    await signOutUser(mockClient);
    expect(mockClient.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});
