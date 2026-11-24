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

export function validateEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function validatePassword(password: string): boolean {
  return password.length >= 6;
}

export function validateAuthForm(
  mode: AuthTabMode,
  email: string,
  password: string,
  fullName?: string
): AuthValidationResult {
  if (mode === 'register' && (!fullName || fullName.trim().length < 2)) {
    return { valid: false, error: 'Nama lengkap minimal 2 karakter.' };
  }
  if (!validateEmail(email)) {
    return { valid: false, error: 'Format alamat email tidak valid.' };
  }
  if (!validatePassword(password)) {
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
  client: SupabaseClient = supabase
) {
  const check = validateAuthForm('register', email, password, fullName);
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
  client: SupabaseClient = supabase
) {
  if (!validateEmail(email)) {
    throw new Error('Masukkan alamat email yang valid untuk reset kata sandi.');
  }
  const { data, error } = await client.auth.resetPasswordForEmail(
    email.trim().toLowerCase()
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
  client: SupabaseClient = supabase
) {
  if (!validateEmail(email)) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (!otpToken || otpToken.trim().length < 6) {
    throw new Error('Kode OTP minimal 6 digit.');
  }
  if (!validatePassword(newPassword)) {
    throw new Error('Kata sandi baru minimal 6 karakter.');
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

export async function signInWithGoogleOAuth(
  redirectTo = 'catatin://auth/callback',
  client: SupabaseClient = supabase
) {
  const { data, error } = await client.auth.signInWithOAuth({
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
  emailRedirectTo = 'catatin://auth/callback'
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
  redirectTo = 'catatin://auth/callback',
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

export async function signOutUser(client: SupabaseClient = supabase) {
  const { error } = await client.auth.signOut();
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
