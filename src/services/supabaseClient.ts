import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface StorageAdapter {
  getItem: (key: string) => Promise<string | null> | string | null;
  setItem: (key: string, value: string) => Promise<void> | void;
  removeItem: (key: string) => Promise<void> | void;
}

const memoryStore = new Map<string, string>();

export const inMemoryStorageAdapter: StorageAdapter = {
  getItem: async (key: string) => memoryStore.get(key) ?? null,
  setItem: async (key: string, value: string) => {
    memoryStore.set(key, value);
  },
  removeItem: async (key: string) => {
    memoryStore.delete(key);
  },
};

export function createAdaptiveStorage(): StorageAdapter {
  if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined) {
    return inMemoryStorageAdapter;
  }
  try {
    // Attempt to use AsyncStorage in React Native environments
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    if (AsyncStorage && typeof AsyncStorage.getItem === 'function') {
      return AsyncStorage;
    }
  } catch {
    // Fallback to in-memory storage during tests or Node environments
  }
  return inMemoryStorageAdapter;
}

export function resolveSupabaseEnv(env: Record<string, string | undefined> = process.env): {
  supabaseUrl: string;
  supabaseAnonKey: string;
} {
  const supabaseUrl =
    env.EXPO_PUBLIC_SUPABASE_URL ||
    env.NEXT_PUBLIC_SUPABASE_URL ||
    'https://nirgjolqfzjxbfwmwnuh.supabase.co';

  const supabaseAnonKey =
    env.EXPO_PUBLIC_SUPABASE_KEY ||
    env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    'public-anon-key-placeholder';

  return { supabaseUrl, supabaseAnonKey };
}

const { supabaseUrl, supabaseAnonKey } = resolveSupabaseEnv();

export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: createAdaptiveStorage(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export const STORAGE_BUCKET = 'note-attachments';
