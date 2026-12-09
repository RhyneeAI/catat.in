import { SupabaseClient } from '@supabase/supabase-js';
import {
  batchMoveNotesToTrash,
  createCategory,
  emptyUserTrash,
  moveNoteToTrash,
  permanentlyDeleteNote,
  restoreNoteFromTrash,
  saveNote,
  togglePinNote,
} from './notesService';
import { isLikelyNetworkError } from './networkService';
import {
  StorageAdapter,
  createAdaptiveStorage,
  supabase,
} from './supabaseClient';
import { Category, Note, NoteBlock, UserProfile } from '../types/models';

const SNAPSHOT_KEY_PREFIX = 'catatin_offline_snapshot_';
const SYNC_QUEUE_KEY_PREFIX = 'catatin_offline_queue_';

export interface OfflineDataSnapshot {
  profile: UserProfile | null;
  activeNotes: Note[];
  trashNotes: Note[];
  categories: Category[];
  cachedAt: string;
}

export type OfflineSyncOperation =
  | {
      id: string;
      createdAt: string;
      type: 'upsert_note';
      note: Partial<Note> & {
        id: string;
        user_id: string;
        title: string;
        content: NoteBlock[];
      };
    }
  | {
      id: string;
      createdAt: string;
      type: 'toggle_pin';
      noteId: string;
      isPinned: boolean;
    }
  | {
      id: string;
      createdAt: string;
      type: 'move_to_trash';
      noteId: string;
    }
  | {
      id: string;
      createdAt: string;
      type: 'batch_trash';
      noteIds: string[];
    }
  | {
      id: string;
      createdAt: string;
      type: 'restore_note';
      noteId: string;
    }
  | {
      id: string;
      createdAt: string;
      type: 'permanent_delete';
      note: Note;
    }
  | {
      id: string;
      createdAt: string;
      type: 'empty_trash';
      userId: string;
      trashNotes: Note[];
    }
  | {
      id: string;
      createdAt: string;
      type: 'create_category';
      userId: string;
      name: string;
    };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

export type NewOfflineSyncOperation = DistributiveOmit<
  OfflineSyncOperation,
  'id' | 'createdAt'
>;

let isFlushingLock = false;

export function generateOfflineNoteId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function loadOfflineSnapshot(
  userId: string,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<OfflineDataSnapshot | null> {
  if (!userId) return null;
  const raw = await storage.getItem(`${SNAPSHOT_KEY_PREFIX}${userId}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<OfflineDataSnapshot>;
    return {
      profile: parsed.profile ?? null,
      activeNotes: Array.isArray(parsed.activeNotes) ? parsed.activeNotes : [],
      trashNotes: Array.isArray(parsed.trashNotes) ? parsed.trashNotes : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      cachedAt: parsed.cachedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function saveOfflineSnapshot(
  userId: string,
  snapshot: OfflineDataSnapshot,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  if (!userId) return;
  await storage.setItem(
    `${SNAPSHOT_KEY_PREFIX}${userId}`,
    JSON.stringify(snapshot)
  );
}

export async function loadSyncQueue(
  userId: string,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<OfflineSyncOperation[]> {
  if (!userId) return [];
  const raw = await storage.getItem(`${SYNC_QUEUE_KEY_PREFIX}${userId}`);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineSyncOperation[]) : [];
  } catch {
    return [];
  }
}

async function saveSyncQueue(
  userId: string,
  queue: OfflineSyncOperation[],
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  if (!userId) return;
  await storage.setItem(
    `${SYNC_QUEUE_KEY_PREFIX}${userId}`,
    JSON.stringify(queue)
  );
}

export async function clearSyncQueue(
  userId: string,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  if (!userId) return;
  await storage.removeItem(`${SYNC_QUEUE_KEY_PREFIX}${userId}`);
}

/**
 * Adds a mutation to the persistent outbox while coalescing redundant edits
 * on the same note so offline sessions replay cleanly without duplicates.
 */
export async function enqueueSyncOperation(
  userId: string,
  op: NewOfflineSyncOperation,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<OfflineSyncOperation[]> {
  const queue = await loadSyncQueue(userId, storage);
  const fullOp = {
    ...op,
    id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  } as OfflineSyncOperation;

  let nextQueue = [...queue];

  if (fullOp.type === 'upsert_note') {
    nextQueue = nextQueue.filter(
      (item) =>
        !(item.type === 'upsert_note' && item.note.id === fullOp.note.id)
    );
  } else if (fullOp.type === 'toggle_pin') {
    nextQueue = nextQueue.filter(
      (item) =>
        !(item.type === 'toggle_pin' && item.noteId === fullOp.noteId)
    );
  } else if (fullOp.type === 'permanent_delete') {
    nextQueue = nextQueue.filter((item) => {
      if (item.type === 'upsert_note' && item.note.id === fullOp.note.id) {
        return false;
      }
      if (item.type === 'toggle_pin' && item.noteId === fullOp.note.id) {
        return false;
      }
      if (item.type === 'move_to_trash' && item.noteId === fullOp.note.id) {
        return false;
      }
      return true;
    });
  } else if (fullOp.type === 'empty_trash') {
    nextQueue = nextQueue.filter(
      (item) =>
        item.type !== 'empty_trash' && item.type !== 'permanent_delete'
    );
  }

  nextQueue.push(fullOp);
  await saveSyncQueue(userId, nextQueue, storage);
  return nextQueue;
}

export interface FlushSyncResult {
  flushedCount: number;
  remainingCount: number;
  remainingQueue?: OfflineSyncOperation[];
  abortedByNetwork: boolean;
  lastError?: string;
}

/**
 * Extracts unique note IDs that currently have un-uploaded offline changes
 * waiting in the local sync outbox.
 */
export function extractPendingNoteIds(queue: OfflineSyncOperation[]): string[] {
  const ids = new Set<string>();
  for (const op of queue) {
    if (op.type === 'upsert_note') {
      ids.add(op.note.id);
    } else if (op.type === 'toggle_pin') {
      ids.add(op.noteId);
    } else if (op.type === 'move_to_trash' || op.type === 'restore_note') {
      ids.add(op.noteId);
    } else if (op.type === 'batch_trash') {
      for (const noteId of op.noteIds) {
        ids.add(noteId);
      }
    }
  }
  return Array.from(ids);
}

async function executeOperation(
  op: OfflineSyncOperation,
  client: SupabaseClient
): Promise<void> {
  switch (op.type) {
    case 'upsert_note':
      await saveNote(op.note, client);
      return;
    case 'toggle_pin':
      await togglePinNote(op.noteId, op.isPinned, client);
      return;
    case 'move_to_trash':
      await moveNoteToTrash(op.noteId, client);
      return;
    case 'batch_trash':
      await batchMoveNotesToTrash(op.noteIds, client);
      return;
    case 'restore_note':
      await restoreNoteFromTrash(op.noteId, client);
      return;
    case 'permanent_delete':
      await permanentlyDeleteNote(op.note, client);
      return;
    case 'empty_trash':
      await emptyUserTrash(op.userId, op.trashNotes, client);
      return;
    case 'create_category':
      await createCategory(op.userId, op.name, 'folder', '#0EA5E9', client);
      return;
  }
}

export async function flushSyncQueue(
  userId: string,
  options: {
    client?: SupabaseClient;
    storage?: StorageAdapter;
    ignoreLock?: boolean;
  } = {}
): Promise<FlushSyncResult> {
  if (!userId) {
    return {
      flushedCount: 0,
      remainingCount: 0,
      remainingQueue: [],
      abortedByNetwork: false,
    };
  }
  if (isFlushingLock && !options.ignoreLock) {
    const existing = await loadSyncQueue(userId, options.storage);
    return {
      flushedCount: 0,
      remainingCount: existing.length,
      remainingQueue: existing,
      abortedByNetwork: false,
    };
  }

  isFlushingLock = true;
  const client = options.client ?? supabase;
  const storage = options.storage ?? createAdaptiveStorage();

  try {
    const queue = await loadSyncQueue(userId, storage);
    if (queue.length === 0) {
      return {
        flushedCount: 0,
        remainingCount: 0,
        remainingQueue: [],
        abortedByNetwork: false,
      };
    }

    let flushedCount = 0;
    let remaining = [...queue];

    for (let i = 0; i < queue.length; i++) {
      const op = queue[i];
      try {
        await executeOperation(op, client);
        flushedCount += 1;
        remaining = queue.slice(i + 1);
        await saveSyncQueue(userId, remaining, storage);
      } catch (err: unknown) {
        if (isLikelyNetworkError(err)) {
          return {
            flushedCount,
            remainingCount: remaining.length,
            remainingQueue: remaining,
            abortedByNetwork: true,
            lastError: err instanceof Error ? err.message : 'Network dropped',
          };
        }
        // Non-network conflict/validation error: drop bad item so queue is never deadlocked
        remaining = queue.slice(i + 1);
        await saveSyncQueue(userId, remaining, storage);
      }
    }

    return {
      flushedCount,
      remainingCount: remaining.length,
      remainingQueue: remaining,
      abortedByNetwork: false,
    };
  } finally {
    isFlushingLock = false;
  }
}

/**
 * Ensures locally pending offline mutations win over stale server data while
 * sync queue items are still waiting to flush.
 */
export function mergeNotesWithPendingQueue(
  serverActive: Note[],
  serverTrash: Note[],
  queue: OfflineSyncOperation[]
): { activeNotes: Note[]; trashNotes: Note[] } {
  let active = [...serverActive];
  let trash = [...serverTrash];

  for (const op of queue) {
    if (op.type === 'upsert_note') {
      const incoming = op.note as Note;
      const idx = active.findIndex((n) => n.id === incoming.id);
      if (idx >= 0) {
        active[idx] = { ...active[idx], ...incoming };
      } else {
        active = [incoming, ...active];
      }
    } else if (op.type === 'toggle_pin') {
      active = active.map((n) =>
        n.id === op.noteId ? { ...n, is_pinned: op.isPinned } : n
      );
    } else if (op.type === 'move_to_trash') {
      const target = active.find((n) => n.id === op.noteId);
      active = active.filter((n) => n.id !== op.noteId);
      if (target && !trash.some((t) => t.id === target.id)) {
        trash = [
          { ...target, deleted_at: op.createdAt, is_pinned: false },
          ...trash,
        ];
      }
    } else if (op.type === 'batch_trash') {
      const idSet = new Set(op.noteIds);
      const moved = active
        .filter((n) => idSet.has(n.id))
        .map((n) => ({ ...n, deleted_at: op.createdAt, is_pinned: false }));
      active = active.filter((n) => !idSet.has(n.id));
      for (const m of moved) {
        if (!trash.some((t) => t.id === m.id)) {
          trash = [m, ...trash];
        }
      }
    } else if (op.type === 'restore_note') {
      const target = trash.find((t) => t.id === op.noteId);
      trash = trash.filter((t) => t.id !== op.noteId);
      if (target && !active.some((a) => a.id === target.id)) {
        active = [{ ...target, deleted_at: null }, ...active];
      }
    } else if (op.type === 'permanent_delete') {
      active = active.filter((n) => n.id !== op.note.id);
      trash = trash.filter((t) => t.id !== op.note.id);
    } else if (op.type === 'empty_trash') {
      trash = [];
    }
  }

  return { activeNotes: active, trashNotes: trash };
}
