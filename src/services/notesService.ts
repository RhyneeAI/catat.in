import { SupabaseClient } from '@supabase/supabase-js';
import { STORAGE_BUCKET, supabase } from './supabaseClient';
import {
  Category,
  ChecklistBlock,
  ChecklistItem,
  ImageBlock,
  Note,
  NoteBlock,
} from '../types/models';

export const TRASH_RETENTION_DAYS = 30;

// ============================================================================
// Category Operations (Task 4)
// ============================================================================

export async function fetchCategories(
  userId: string,
  client: SupabaseClient = supabase
): Promise<Category[]> {
  const { data, error } = await client
    .from('categories')
    .select('*')
    .eq('user_id', userId)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []) as Category[];
}

export async function createCategory(
  userId: string,
  name: string,
  icon = 'folder',
  color = '#0EA5E9',
  client: SupabaseClient = supabase
): Promise<Category> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Nama kategori tidak boleh kosong.');
  }
  const { data, error } = await client
    .from('categories')
    .insert({
      user_id: userId,
      name: trimmed,
      icon,
      color,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as Category;
}

export async function deleteCategory(
  categoryId: string,
  userId: string,
  client: SupabaseClient = supabase
): Promise<void> {
  const { error } = await client
    .from('categories')
    .delete()
    .eq('id', categoryId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

// ============================================================================
// Home Notes List, Search, Filter & Card Summaries (Task 4)
// ============================================================================

export function extractBlockSearchableText(block: NoteBlock): string {
  switch (block.type) {
    case 'lead':
    case 'callout':
      return `${block.title} ${block.content}`;
    case 'heading':
    case 'paragraph':
      return block.content;
    case 'checklist':
      return `${block.title ?? ''} ${block.items.map((item) => item.text).join(' ')}`;
    case 'bullets':
      return block.items.join(' ');
    case 'image':
      return `${block.label ?? ''} ${block.filename}`;
    default:
      return '';
  }
}

export function filterAndSplitNotes(
  notes: Note[],
  options: {
    searchQuery?: string;
    categoryId?: string | null;
    categoryName?: string | null;
  } = {}
): { pinned: Note[]; others: Note[] } {
  const query = (options.searchQuery ?? '').trim().toLowerCase();
  const activeNotes = notes.filter((n) => n.deleted_at === null);

  const filtered = activeNotes.filter((note) => {
    if (options.categoryId && note.category_id !== options.categoryId) {
      return false;
    }
    if (
      options.categoryName &&
      options.categoryName !== 'Semua' &&
      note.category_name?.toLowerCase() !== options.categoryName.toLowerCase() &&
      !note.labels.some((l) => l.toLowerCase() === options.categoryName?.toLowerCase())
    ) {
      return false;
    }

    if (!query) {
      return true;
    }

    const haystack = [
      note.title,
      note.category_name ?? '',
      note.labels.join(' '),
      ...note.content.map(extractBlockSearchableText),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });

  const pinned = filtered.filter((n) => n.is_pinned);
  const others = filtered.filter((n) => !n.is_pinned);

  return { pinned, others };
}

export function formatRelativeTime(
  isoDate: string,
  now: Date = new Date()
): string {
  const target = new Date(isoDate);
  const diffMs = Math.max(0, now.getTime() - target.getTime());
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMinutes < 1) {
    return 'Baru saja';
  }
  if (diffMinutes < 60) {
    return `${diffMinutes} mnt lalu`;
  }
  if (diffHours < 24) {
    return `${diffHours} jam lalu`;
  }
  if (diffDays === 1) {
    return 'Kemarin';
  }
  return `${diffDays} hari lalu`;
}

export interface NoteCardSummary {
  checklistItems: ChecklistItem[];
  bulletItems: string[];
  firstImage: ImageBlock | null;
  snippet: string;
}

export function summarizeNoteCard(note: Note): NoteCardSummary {
  const checklistBlock = note.content.find(
    (b): b is ChecklistBlock => b.type === 'checklist'
  );
  const bulletsBlock = note.content.find((b) => b.type === 'bullets');
  const firstImage =
    note.content.find((b): b is ImageBlock => b.type === 'image') ?? null;

  let snippet = '';
  for (const block of note.content) {
    if (block.type === 'lead' || block.type === 'callout') {
      snippet = block.content;
      break;
    }
    if (block.type === 'paragraph') {
      snippet = block.content;
      break;
    }
  }

  return {
    checklistItems: checklistBlock ? checklistBlock.items.slice(0, 3) : [],
    bulletItems:
      bulletsBlock && bulletsBlock.type === 'bullets'
        ? bulletsBlock.items.slice(0, 3)
        : [],
    firstImage,
    snippet,
  };
}

export async function fetchActiveNotes(
  userId: string,
  client: SupabaseClient = supabase
): Promise<Note[]> {
  const { data, error } = await client
    .from('notes')
    .select('*, categories(name)')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('is_pinned', { ascending: false })
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const cat = row.categories as { name?: string } | null;
    return {
      ...(row as unknown as Note),
      category_name: cat?.name ?? (row.category_name as string | undefined),
      content: Array.isArray(row.content) ? (row.content as NoteBlock[]) : [],
      labels: Array.isArray(row.labels) ? (row.labels as string[]) : [],
    };
  });
}

// ============================================================================
// Note Editor, Rich JSON Blocks & Image Upload (Task 5)
// ============================================================================

export function calculateWordCount(title: string, blocks: NoteBlock[]): number {
  const allText = [title, ...blocks.map(extractBlockSearchableText)]
    .join(' ')
    .trim();
  if (!allText) {
    return 0;
  }
  return allText.split(/\s+/).filter(Boolean).length;
}

export function getChecklistProgress(block: ChecklistBlock): {
  completed: number;
  total: number;
  label: string;
} {
  const total = block.items.length;
  const completed = block.items.filter((item) => item.checked).length;
  return {
    completed,
    total,
    label: `${completed} / ${total} Selesai`,
  };
}

export function toggleChecklistItemInBlocks(
  blocks: NoteBlock[],
  blockId: string,
  itemId: string
): NoteBlock[] {
  return blocks.map((block) => {
    if (block.id !== blockId || block.type !== 'checklist') {
      return block;
    }
    return {
      ...block,
      items: block.items.map((item) =>
        item.id === itemId ? { ...item, checked: !item.checked } : item
      ),
    };
  });
}

export function addBlockToNote(blocks: NoteBlock[], newBlock: NoteBlock): NoteBlock[] {
  return [...blocks, newBlock];
}

export function updateBlockInNote(
  blocks: NoteBlock[],
  blockId: string,
  updater: (block: NoteBlock) => NoteBlock
): NoteBlock[] {
  return blocks.map((b) => (b.id === blockId ? updater(b) : b));
}

export function removeBlockFromNote(blocks: NoteBlock[], blockId: string): NoteBlock[] {
  return blocks.filter((b) => b.id !== blockId);
}

export async function saveNote(
  note: Partial<Note> & { user_id: string; title: string; content: NoteBlock[] },
  client: SupabaseClient = supabase
): Promise<Note> {
  const wordCount = calculateWordCount(note.title, note.content);
  const payload = {
    ...(note.id ? { id: note.id } : {}),
    user_id: note.user_id,
    category_id: note.category_id ?? null,
    title: note.title,
    content: note.content,
    labels: note.labels ?? [],
    color_tint: note.color_tint ?? '#FFFFFF',
    is_pinned: note.is_pinned ?? false,
    word_count: wordCount,
    deleted_at: note.deleted_at ?? null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await client
    .from('notes')
    .upsert(payload)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as Note;
}

export async function togglePinNote(
  noteId: string,
  isPinned: boolean,
  client: SupabaseClient = supabase
): Promise<Note> {
  const { data, error } = await client
    .from('notes')
    .update({ is_pinned: isPinned, updated_at: new Date().toISOString() })
    .eq('id', noteId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as Note;
}

export async function updateNoteColorTint(
  noteId: string,
  colorTint: string,
  client: SupabaseClient = supabase
): Promise<Note> {
  const { data, error } = await client
    .from('notes')
    .update({ color_tint: colorTint, updated_at: new Date().toISOString() })
    .eq('id', noteId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as Note;
}

export async function uploadNoteImageAttachment(
  userId: string,
  noteId: string,
  fileName: string,
  fileBody: Blob | ArrayBuffer | Uint8Array,
  contentType = 'image/png',
  client: SupabaseClient = supabase
): Promise<{ publicUrl: string; storagePath: string; filename: string }> {
  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${userId}/${noteId}/${Date.now()}_${cleanName}`;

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

  return {
    publicUrl: data.publicUrl,
    storagePath,
    filename: cleanName,
  };
}

// ============================================================================
// Trash & 30-Day Retention Logic (Task 6)
// ============================================================================

export interface TrashRetentionInfo {
  daysElapsed: number;
  daysRemaining: number;
  isUrgent: boolean;
  isExpired: boolean;
  badgeText: string;
  deletedAgoText: string;
}

export function calculateTrashRetention(
  deletedAtIso: string,
  now: Date = new Date()
): TrashRetentionInfo {
  const deletedDate = new Date(deletedAtIso);
  const diffMs = Math.max(0, now.getTime() - deletedDate.getTime());
  const daysElapsed = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const daysRemaining = Math.max(0, TRASH_RETENTION_DAYS - daysElapsed);
  const isExpired = daysElapsed >= TRASH_RETENTION_DAYS;
  const isUrgent = daysRemaining <= 7;

  return {
    daysElapsed,
    daysRemaining,
    isUrgent,
    isExpired,
    badgeText: `${daysRemaining} hari tersisa`,
    deletedAgoText:
      daysElapsed === 0 ? 'Dihapus hari ini' : `Dihapus ${daysElapsed} hari lalu`,
  };
}

export function partitionExpiredTrashNotes(
  trashNotes: Note[],
  now: Date = new Date()
): { validTrash: Note[]; expiredTrash: Note[] } {
  const validTrash: Note[] = [];
  const expiredTrash: Note[] = [];

  for (const note of trashNotes) {
    if (!note.deleted_at) {
      continue;
    }
    const info = calculateTrashRetention(note.deleted_at, now);
    if (info.isExpired) {
      expiredTrash.push(note);
    } else {
      validTrash.push(note);
    }
  }

  return { validTrash, expiredTrash };
}

export async function moveNoteToTrash(
  noteId: string,
  client: SupabaseClient = supabase
): Promise<Note> {
  const { data, error } = await client
    .from('notes')
    .update({
      deleted_at: new Date().toISOString(),
      is_pinned: false,
    })
    .eq('id', noteId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as Note;
}

export async function restoreNoteFromTrash(
  noteId: string,
  client: SupabaseClient = supabase
): Promise<Note> {
  const { data, error } = await client
    .from('notes')
    .update({
      deleted_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', noteId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data as Note;
}

export async function fetchTrashNotes(
  userId: string,
  client: SupabaseClient = supabase
): Promise<Note[]> {
  const { data, error } = await client
    .from('notes')
    .select('*, categories(name)')
    .eq('user_id', userId)
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const cat = row.categories as { name?: string } | null;
    return {
      ...(row as unknown as Note),
      category_name: cat?.name ?? (row.category_name as string | undefined),
      content: Array.isArray(row.content) ? (row.content as NoteBlock[]) : [],
      labels: Array.isArray(row.labels) ? (row.labels as string[]) : [],
    };
  });
}

export async function permanentlyDeleteNote(
  note: Note,
  client: SupabaseClient = supabase
): Promise<void> {
  const storagePaths = note.content
    .filter((b): b is ImageBlock => b.type === 'image' && Boolean(b.storagePath))
    .map((b) => b.storagePath as string);

  if (storagePaths.length > 0) {
    await client.storage.from(STORAGE_BUCKET).remove(storagePaths);
  }

  const { error } = await client.from('notes').delete().eq('id', note.id);
  if (error) {
    throw new Error(error.message);
  }
}

export async function emptyUserTrash(
  userId: string,
  trashNotes: Note[],
  client: SupabaseClient = supabase
): Promise<void> {
  const storagePaths = trashNotes
    .flatMap((n) => n.content)
    .filter((b): b is ImageBlock => b.type === 'image' && Boolean(b.storagePath))
    .map((b) => b.storagePath as string);

  if (storagePaths.length > 0) {
    await client.storage.from(STORAGE_BUCKET).remove(storagePaths);
  }

  const { error } = await client
    .from('notes')
    .delete()
    .eq('user_id', userId)
    .not('deleted_at', 'is', null);

  if (error) {
    throw new Error(error.message);
  }
}
