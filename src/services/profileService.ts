import { SupabaseClient } from '@supabase/supabase-js';
import { STORAGE_BUCKET, supabase } from './supabaseClient';
import { Category, Note, UserProfile } from '../types/models';

export const MAX_USERNAME_LENGTH = 30;

export function clampUsername(
  value: string,
  maxLength: number = MAX_USERNAME_LENGTH
): string {
  return value.slice(0, maxLength);
}

export function normalizeUsername(
  value: string,
  maxLength: number = MAX_USERNAME_LENGTH
): string {
  return value.trim().slice(0, maxLength);
}

export function isGoogleConnected(
  user?: {
    identities?: Array<{ provider?: string }> | null;
    app_metadata?: { provider?: string; providers?: string[] } | null;
  } | null
): boolean {
  if (!user) {
    return false;
  }
  const hasGoogleIdentity = Boolean(
    user.identities?.some(
      (identity) => identity.provider?.toLowerCase() === 'google'
    )
  );
  const hasGoogleInProviders = Boolean(
    user.app_metadata?.providers?.some((p) => p.toLowerCase() === 'google')
  );
  const isGooglePrimary =
    user.app_metadata?.provider?.toLowerCase() === 'google';

  return hasGoogleIdentity || hasGoogleInProviders || isGooglePrimary;
}

export interface UserNoteStats {
  activeCount: number;
  pinnedCount: number;
  trashCount: number;
  categoryCount: number;
  totalWords: number;
}

export function computeUserNoteStats(
  activeNotes: Note[],
  trashNotes: Note[],
  categories: Category[]
): UserNoteStats {
  const active = activeNotes.filter((n) => n.deleted_at === null);
  const pinnedCount = active.filter((n) => n.is_pinned).length;
  const totalWords = active.reduce((sum, n) => sum + (n.word_count || 0), 0);

  return {
    activeCount: active.length,
    pinnedCount,
    trashCount: trashNotes.length,
    categoryCount: categories.length,
    totalWords,
  };
}

export function getInitials(nameOrEmail?: string | null): string {
  if (!nameOrEmail || !nameOrEmail.trim()) {
    return 'CI';
  }
  const parts = nameOrEmail.trim().split(/[\s._@-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

export async function updateUserProfile(
  userId: string,
  updates: { full_name?: string; avatar_url?: string | null },
  client: SupabaseClient = supabase
): Promise<UserProfile> {
  const { data, error } = await client
    .from('profiles')
    .upsert({
      id: userId,
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as UserProfile;
}

export async function uploadProfileAvatar(
  userId: string,
  fileName: string,
  fileBody: Blob | ArrayBuffer | Uint8Array,
  contentType = 'image/jpeg',
  client: SupabaseClient = supabase
): Promise<string> {
  if (fileBody instanceof Uint8Array && fileBody.byteLength === 0) {
    throw new Error('File foto profil kosong.');
  }
  if (fileBody instanceof ArrayBuffer && fileBody.byteLength === 0) {
    throw new Error('File foto profil kosong.');
  }

  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${userId}/avatar/${Date.now()}_${cleanName}`;

  const { error } = await client.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, fileBody, {
      contentType,
      upsert: true,
    });

  if (error) {
    throw new Error(error.message);
  }

  const { data } = client.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
  return data.publicUrl;
}
