import { SupabaseClient } from '@supabase/supabase-js';
import { isGoogleConnected } from './profileService';
import { supabase } from './supabaseClient';
import { UserProfile } from '../types/models';

export type AuthTabMode = 'login' | 'register';

export interface AuthValidationResult {
  valid: boolean;
  error?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LETTER_REGEX = /[a-zA-Z]/;
const NUMBER_REGEX = /[0-9]/;

export function validateEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

/**
 * Validates strong password policy: at least 6 characters with both letters and numbers.
 */
export function validatePassword(password: string): boolean {
  return (
    password.length >= 6 &&
    LETTER_REGEX.test(password) &&
    NUMBER_REGEX.test(password)
  );
}

export function validatePasswordWithConfirm(
  password: string,
  confirmPassword: string
): AuthValidationResult {
  if (!validatePassword(password)) {
    return {
      valid: false,
      error: 'Kata sandi minimal 6 karakter (kombinasi huruf dan angka).',
    };
  }
  if (password !== confirmPassword) {
    return {
      valid: false,
      error: 'Konfirmasi kata sandi tidak cocok.',
    };
  }
  return { valid: true };
}

export function validateAuthForm(
  mode: AuthTabMode,
  email: string,
  password: string,
  fullName?: string,
  confirmPassword?: string
): AuthValidationResult {
  if (mode === 'register' && (!fullName || fullName.trim().length < 2)) {
    return { valid: false, error: 'Nama lengkap minimal 2 karakter.' };
  }
  if (!validateEmail(email)) {
    return { valid: false, error: 'Format alamat email tidak valid.' };
  }
  if (mode === 'register') {
    if (!validatePassword(password)) {
      return {
        valid: false,
        error: 'Kata sandi minimal 6 karakter (kombinasi huruf dan angka).',
      };
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return {
        valid: false,
        error: 'Konfirmasi kata sandi tidak cocok.',
      };
    }
  } else if (password.length < 6) {
    return { valid: false, error: 'Kata sandi minimal 6 karakter.' };
  }
  return { valid: true };
}

export async function signInWithEmail(
  email: string,
  password: string,
  client: SupabaseClient = supabase
) {
  const check = validateAuthForm('login', email, password);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName: string,
  client: SupabaseClient = supabase,
  confirmPassword?: string
) {
  const check = validateAuthForm(
    'register',
    email,
    password,
    fullName,
    confirmPassword
  );
  if (!check.valid) {
    throw new Error(check.error);
  }
  const { data, error } = await client.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        full_name: fullName.trim(),
      },
    },
  });
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function requestPasswordResetOtp(
  email: string,
  client: SupabaseClient = supabase,
  redirectTo: string = getAuthRedirectUrl()
) {
  if (!validateEmail(email)) {
    throw new Error('Masukkan alamat email yang valid untuk reset kata sandi.');
  }
  const { data, error } = await client.auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    { redirectTo }
  );
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function verifyOtpAndUpdatePassword(
  email: string,
  otpToken: string,
  newPassword: string,
  client: SupabaseClient = supabase,
  confirmPassword?: string
) {
  if (!validateEmail(email)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (!otpToken || otpToken.trim().length < 6) {
    throw new Error('Kode OTP minimal 6 digit.');
  }
  if (!validatePassword(newPassword)) {
    throw new Error(
      'Kata sandi baru minimal 6 karakter (kombinasi huruf dan angka).'
    );
  }
  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    throw new Error('Konfirmasi kata sandi tidak cocok.');
  }

  const verifyRes = await client.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: otpToken.trim(),
    type: 'recovery',
  });
  if (verifyRes.error) {
    throw new Error(verifyRes.error.message);
  }

  const updateRes = await client.auth.updateUser({
    password: newPassword,
  });
  if (updateRes.error) {
    throw new Error(updateRes.error.message);
  }
  return updateRes.data;
}

export async function updateRecoveredPassword(
  newPassword: string,
  confirmPassword: string,
  client: SupabaseClient = supabase
) {
  const check = validatePasswordWithConfirm(newPassword, confirmPassword);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const { data, error } = await client.auth.updateUser({
    password: newPassword,
  });
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function changePasswordWithCredentials(
  email: string,
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
  client: SupabaseClient = supabase
) {
  if (!validateEmail(email)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (!currentPassword || currentPassword.length < 6) {
    throw new Error('Kata sandi saat ini minimal 6 karakter.');
  }
  const check = validatePasswordWithConfirm(newPassword, confirmPassword);
  if (!check.valid) {
    throw new Error(check.error);
  }
  if (currentPassword === newPassword) {
    throw new Error('Kata sandi baru harus berbeda dari kata sandi saat ini.');
  }

  const signInRes = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password: currentPassword,
  });
  if (signInRes.error) {
    throw new Error(signInRes.error.message);
  }

  const updateRes = await client.auth.updateUser({
    password: newPassword,
  });
  if (updateRes.error) {
    throw new Error(updateRes.error.message);
  }

  await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
  return updateRes.data;
}

export interface ParsedAuthDeepLink {
  code: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  type: string | null;
  error: string | null;
  errorDescription: string | null;
}

const handledAuthUrls = new Set<string>();
const inFlightAuthPromises = new Map<
  string,
  Promise<{ handled: boolean; isRecovery: boolean }>
>();

export function extractAuthParamsFromUrl(url: string): ParsedAuthDeepLink {
  const queryStart = url.indexOf('?');
  const hashStart = url.indexOf('#');

  const queryStr =
    queryStart >= 0
      ? url.slice(queryStart + 1, hashStart >= 0 ? hashStart : undefined)
      : '';
  const hashStr = hashStart >= 0 ? url.slice(hashStart + 1) : '';

  const queryParams = new URLSearchParams(queryStr);
  const hashParams = new URLSearchParams(hashStr);

  return {
    code: queryParams.get('code') ?? hashParams.get('code'),
    accessToken:
      hashParams.get('access_token') ?? queryParams.get('access_token'),
    refreshToken:
      hashParams.get('refresh_token') ?? queryParams.get('refresh_token'),
    type: hashParams.get('type') ?? queryParams.get('type'),
    error: hashParams.get('error') ?? queryParams.get('error'),
    errorDescription:
      hashParams.get('error_description') ??
      queryParams.get('error_description'),
  };
}

export async function handleAuthDeepLink(
  url: string,
  client: SupabaseClient = supabase
): Promise<{ handled: boolean; isRecovery: boolean }> {
  const parsed = extractAuthParamsFromUrl(url);
  const isRecovery = parsed.type === 'recovery';

  if (parsed.error || parsed.errorDescription) {
    throw new Error(parsed.errorDescription || parsed.error || 'OAuth error');
  }

  if (!parsed.code && !(parsed.accessToken && parsed.refreshToken)) {
    return { handled: false, isRecovery };
  }

  if (handledAuthUrls.has(url)) {
    return { handled: true, isRecovery };
  }
  const existingPromise = inFlightAuthPromises.get(url);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    try {
      if (parsed.code) {
        const { error } = await client.auth.exchangeCodeForSession(parsed.code);
        if (error) {
          throw new Error(error.message);
        }
        handledAuthUrls.add(url);
        return { handled: true, isRecovery };
      }
      if (parsed.accessToken && parsed.refreshToken) {
        const { error } = await client.auth.setSession({
          access_token: parsed.accessToken,
          refresh_token: parsed.refreshToken,
        });
        if (error) {
          throw new Error(error.message);
        }
        handledAuthUrls.add(url);
        return { handled: true, isRecovery };
      }
      return { handled: false, isRecovery };
    } finally {
      inFlightAuthPromises.delete(url);
    }
  })();

  inFlightAuthPromises.set(url, task);
  return task;
}

export function getAuthRedirectUrl(
  linkingUri?: string,
  webOrigin?: string
): string {
  if (linkingUri) {
    const cleanExplicit = linkingUri.replace(/\/+$/, '');
    if (cleanExplicit.startsWith('http://') || cleanExplicit.startsWith('https://')) {
      return cleanExplicit;
    }
    if (cleanExplicit.startsWith('exp://') || cleanExplicit.startsWith('exps://')) {
      const base = cleanExplicit.split('/--')[0];
      return `${base}/--/auth/callback`;
    }
  }

  const browserOrigin =
    webOrigin ??
    (typeof window !== 'undefined' && typeof document !== 'undefined'
      ? window.location?.origin
      : undefined);

  if (
    browserOrigin &&
    (browserOrigin.startsWith('http://') || browserOrigin.startsWith('https://'))
  ) {
    return browserOrigin.replace(/\/+$/, '');
  }

  let uri = linkingUri;
  let constantsRef: {
    linkingUri?: string;
    executionEnvironment?: string;
    appOwnership?: string | null;
    expoGoConfig?: { debuggerHost?: string } | null;
    expoConfig?: { hostUri?: string } | null;
    manifest2?: {
      extra?: {
        expoClient?: { hostUri?: string };
        expoGo?: { debuggerHost?: string };
      };
    } | null;
  } | null = null;

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    constantsRef = require('expo-constants').default ?? null;
    if (!uri) {
      uri = constantsRef?.linkingUri;
    }
  } catch {
    constantsRef = null;
  }

  if (uri && (uri.startsWith('exp://') || uri.startsWith('exps://'))) {
    const base = uri.replace(/\/+$/, '').split('/--')[0];
    return `${base}/--/auth/callback`;
  }

  const isExpoGo =
    constantsRef?.executionEnvironment === 'storeClient' ||
    constantsRef?.appOwnership === 'expo';
  if (isExpoGo) {
    const host =
      constantsRef?.expoGoConfig?.debuggerHost ||
      constantsRef?.expoConfig?.hostUri ||
      constantsRef?.manifest2?.extra?.expoGo?.debuggerHost ||
      constantsRef?.manifest2?.extra?.expoClient?.hostUri;
    if (host) {
      return `exp://${host.replace(/\/+$/, '')}/--/auth/callback`;
    }
  }

  if (uri && (uri.startsWith('http://') || uri.startsWith('https://'))) {
    return uri.replace(/\/+$/, '');
  }
  return 'catatin://auth/callback';
}

export async function launchOAuthFlow(
  url: string,
  redirectTo: string,
  webRedirector?: (targetUrl: string) => void
): Promise<{ handled: boolean; isRecovery: boolean }> {
  const isBrowser =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof window.location?.assign === 'function';

  if (webRedirector) {
    webRedirector(url);
    return { handled: false, isRecovery: false };
  }
  if (isBrowser) {
    window.location.assign(url);
    return { handled: false, isRecovery: false };
  }

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const WebBrowser = require('expo-web-browser');
  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo, {
    showInRecents: false,
  });
  if (result.type === 'success' && result.url) {
    return handleAuthDeepLink(result.url);
  }
  return { handled: false, isRecovery: false };
}

export async function signInWithGoogleOAuth(
  redirectTo: string = getAuthRedirectUrl(),
  client: SupabaseClient = supabase
) {
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export interface AccountAuthStatus {
  email: string | null;
  pendingNewEmail: string | null;
  emailVerified: boolean;
  googleConnected: boolean;
}

export async function fetchCurrentAuthStatus(
  client: SupabaseClient = supabase
): Promise<AccountAuthStatus> {
  if (typeof client.auth.refreshSession === 'function') {
    await client.auth.refreshSession().catch(() => undefined);
  }
  const { data, error } = await client.auth.getUser();
  if (error) {
    throw new Error(error.message);
  }
  const user = data.user;
  return {
    email: user?.email ?? null,
    pendingNewEmail: user?.new_email ?? null,
    emailVerified: Boolean(user?.email_confirmed_at || user?.confirmed_at),
    googleConnected: isGoogleConnected(user),
  };
}

export async function requestEmailChange(
  newEmail: string,
  currentEmail?: string | null,
  client: SupabaseClient = supabase,
  emailRedirectTo: string = getAuthRedirectUrl()
) {
  const trimmed = newEmail.trim().toLowerCase();
  if (!validateEmail(trimmed)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (currentEmail && trimmed === currentEmail.trim().toLowerCase()) {
    throw new Error('Email baru harus berbeda dari email saat ini.');
  }
  const { data, error } = await client.auth.updateUser(
    { email: trimmed },
    { emailRedirectTo }
  );
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function verifyEmailChangeOtp(
  newEmail: string,
  otpToken: string,
  client: SupabaseClient = supabase
) {
  const trimmed = newEmail.trim().toLowerCase();
  if (!validateEmail(trimmed)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (!otpToken || otpToken.trim().length < 6) {
    throw new Error('Kode OTP minimal 6 digit.');
  }
  const { data, error } = await client.auth.verifyOtp({
    email: trimmed,
    token: otpToken.trim(),
    type: 'email_change',
  });
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function linkGoogleAccount(
  redirectTo: string = getAuthRedirectUrl(),
  client: SupabaseClient = supabase
) {
  const { data, error } = await client.auth.linkIdentity({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function signOutUser(
  client: SupabaseClient = supabase,
  scope: 'local' | 'global' | 'others' = 'local'
) {
  const { error } = await client.auth.signOut({ scope });
  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchUserProfile(
  userId: string,
  email?: string,
  client: SupabaseClient = supabase
): Promise<UserProfile> {
  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (data) {
    return {
      ...(data as UserProfile),
      email: email ?? (data as UserProfile).email,
    };
  }

  return {
    id: userId,
    full_name: email ? email.split('@')[0] : 'Pengguna CATAT.IN',
    avatar_url: null,
    email,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}
