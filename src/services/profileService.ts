import { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import { Category, Note, UserProfile } from '../types/models';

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
