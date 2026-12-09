import { SupabaseClient } from '@supabase/supabase-js';
import {
  createAdaptiveStorage,
  STORAGE_BUCKET,
  StorageAdapter,
  supabase,
} from './supabaseClient';
import {
  BadgeVariant,
  Category,
  ChecklistBlock,
  ChecklistItem,
  ImageBlock,
  Note,
  NoteBlock,
  NoteHistoryState,
  ParsedLabelBadge,
  TextColorSpan,
} from '../types/models';

const VALID_BADGE_VARIANTS: BadgeVariant[] = [
  'primary',
  'secondary',
  'warning',
  'success',
  'danger',
  'info',
];

export function parseLabelBadge(rawLabel: string): ParsedLabelBadge {
  const trimmed = (rawLabel || '').trim();
  const sepIndex = trimmed.lastIndexOf('::');
  if (sepIndex > 0) {
    const name = trimmed.slice(0, sepIndex).trim();
    const candidate = trimmed.slice(sepIndex + 2).trim() as BadgeVariant;
    if (VALID_BADGE_VARIANTS.includes(candidate)) {
      return { name, variant: candidate };
    }
  }
  return { name: trimmed || 'Umum', variant: 'primary' };
}

export function createQuickChecklistBlock(nowMs: number = Date.now()): ChecklistBlock {
  return {
    id: `blk-${nowMs}`,
    type: 'checklist',
    title: '',
    items: [{ id: `item-${nowMs}-1`, text: '', checked: false }],
  };
}

export const MAX_NOTE_LABELS = 3;

export function formatLabelBadge(name: string, variant: BadgeVariant = 'primary'): string {
  const cleanName = name.trim();
  if (!cleanName) {
    return '';
  }
  return variant === 'primary' ? cleanName : `${cleanName}::${variant}`;
}

export function upsertLimitedLabels(
  currentLabels: string[],
  name: string,
  variant: BadgeVariant,
  maxLabels: number = MAX_NOTE_LABELS
): { labels: string[]; limitReached: boolean } {
  const cleanName = name.trim();
  if (!cleanName) {
    return { labels: currentLabels.slice(0, maxLabels), limitReached: false };
  }
  const encoded = formatLabelBadge(cleanName, variant);
  const existingIdx = currentLabels.findIndex(
    (item) =>
      parseLabelBadge(item).name.toLowerCase() === cleanName.toLowerCase()
  );
  if (existingIdx >= 0) {
    const canonicalName = parseLabelBadge(currentLabels[existingIdx]).name;
    const updated = currentLabels.map((item, idx) =>
      idx === existingIdx ? formatLabelBadge(canonicalName, variant) : item
    );
    return { labels: updated.slice(0, maxLabels), limitReached: false };
  }
  if (currentLabels.length >= maxLabels) {
    return { labels: currentLabels.slice(0, maxLabels), limitReached: true };
  }
  return { labels: [...currentLabels, encoded], limitReached: false };
}

export function getNotePrimaryBadge(note: Note): ParsedLabelBadge {
  if (note.labels && note.labels.length > 0) {
    return parseLabelBadge(note.labels[0]);
  }
  return {
    name: note.category_name || 'Umum',
    variant: 'primary',
  };
}

export const TRASH_RETENTION_DAYS = 30;
export const DEFAULT_PAGE_SIZE = 8;

export interface PaginatedSlice<T> {
  visibleItems: T[];
  hasMore: boolean;
  remainingCount: number;
}

export function paginateItems<T>(
  items: T[],
  visibleCount: number
): PaginatedSlice<T> {
  const safeCount = Math.max(0, visibleCount);
  const visibleItems = items.slice(0, safeCount);
  const remainingCount = Math.max(0, items.length - visibleItems.length);
  return {
    visibleItems,
    hasMore: remainingCount > 0,
    remainingCount,
  };
}

export function nextPageCount(
  currentCount: number,
  totalCount: number,
  pageSize: number = DEFAULT_PAGE_SIZE
): number {
  return Math.min(totalCount, currentCount + pageSize);
}

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];
const MONTHS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatDefaultNoteTitle(
  date: Date = new Date(),
  lang: 'id' | 'en' = 'id'
): string {
  const day = date.getDate();
  const monthIdx = date.getMonth();
  const year = date.getFullYear();
  const month = lang === 'en' ? MONTHS_EN[monthIdx] : MONTHS_ID[monthIdx];
  return lang === 'en'
    ? `Note ${day} ${month} ${year}`
    : `Catatan ${day} ${month} ${year}`;
}

// ============================================================================
// Rich Text Color Spans (MS Word-style Selection Coloring)
// ============================================================================

export function applyTextColorToRange(
  existingSpans: TextColorSpan[] = [],
  start: number,
  end: number,
  color: string | null
): TextColorSpan[] {
  const from = Math.max(0, Math.min(start, end));
  const to = Math.max(start, end);
  if (from === to) {
    return existingSpans;
  }

  const next: TextColorSpan[] = [];
  for (const span of existingSpans) {
    if (span.end <= from || span.start >= to) {
      next.push(span);
    } else {
      if (span.start < from) {
        next.push({ start: span.start, end: from, color: span.color });
      }
      if (span.end > to) {
        next.push({ start: to, end: span.end, color: span.color });
      }
    }
  }

  if (color) {
    next.push({ start: from, end: to, color });
  }

  return next.sort((a, b) => a.start - b.start);
}

export function adjustSpansForTextEdit(
  spans: TextColorSpan[] = [],
  prevText: string,
  nextText: string
): TextColorSpan[] {
  if (!spans.length || prevText === nextText) {
    return spans;
  }

  let prefix = 0;
  const minLen = Math.min(prevText.length, nextText.length);
  while (prefix < minLen && prevText[prefix] === nextText[prefix]) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    prevText[prevText.length - 1 - suffix] ===
      nextText[nextText.length - 1 - suffix]
  ) {
    suffix++;
  }

  const removedEnd = prevText.length - suffix;
  const delta = nextText.length - prevText.length;

  const adjusted: TextColorSpan[] = [];
  for (const span of spans) {
    if (span.end <= prefix) {
      adjusted.push(span);
    } else if (span.start >= removedEnd) {
      adjusted.push({
        start: Math.max(0, span.start + delta),
        end: Math.max(0, span.end + delta),
        color: span.color,
      });
    } else {
      const newStart = Math.min(span.start, prefix);
      const newEnd = Math.max(newStart, span.end + delta);
      if (newEnd > newStart) {
        adjusted.push({
          start: newStart,
          end: Math.min(nextText.length, newEnd),
          color: span.color,
        });
      }
    }
  }
  return adjusted.filter((s) => s.end > s.start && s.start < nextText.length);
}

export function buildColoredTextSegments(
  text: string,
  spans: TextColorSpan[] = []
): Array<{ text: string; color?: string }> {
  if (!text) {
    return [];
  }
  if (!spans.length) {
    return [{ text }];
  }

  const sorted = [...spans]
    .filter((s) => s.end > s.start && s.start < text.length)
    .sort((a, b) => a.start - b.start);

  const segments: Array<{ text: string; color?: string }> = [];
  let cursor = 0;

  for (const span of sorted) {
    const safeStart = Math.max(cursor, span.start);
    const safeEnd = Math.min(text.length, span.end);
    if (safeStart > cursor) {
      segments.push({ text: text.slice(cursor, safeStart) });
    }
    if (safeEnd > safeStart) {
      segments.push({
        text: text.slice(safeStart, safeEnd),
        color: span.color,
      });
      cursor = safeEnd;
    }
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }

  return segments;
}

// ============================================================================
// Persistent Note Change History Log & Drag Hint Counter
// ============================================================================

const MAX_HISTORY_ENTRIES = 30;
export const MAX_DRAG_TOAST_COUNT = 3;

export async function loadNoteHistory(
  noteId: string,
  fallbackBlocks: NoteBlock[],
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<NoteHistoryState> {
  try {
    const raw = await storage.getItem(`catatin_note_history_${noteId}`);
    if (!raw) {
      return { entries: [fallbackBlocks], index: 0 };
    }
    const parsed = JSON.parse(raw) as NoteHistoryState;
    if (
      !Array.isArray(parsed.entries) ||
      parsed.entries.length === 0 ||
      typeof parsed.index !== 'number'
    ) {
      return { entries: [fallbackBlocks], index: 0 };
    }
    const safeIndex = Math.max(
      0,
      Math.min(parsed.index, parsed.entries.length - 1)
    );
    const activeSnapshot = parsed.entries[safeIndex];
    if (JSON.stringify(activeSnapshot) !== JSON.stringify(fallbackBlocks)) {
      const nextEntries = [
        ...parsed.entries.slice(0, safeIndex + 1),
        fallbackBlocks,
      ].slice(-MAX_HISTORY_ENTRIES);
      return { entries: nextEntries, index: nextEntries.length - 1 };
    }
    return { entries: parsed.entries, index: safeIndex };
  } catch {
    return { entries: [fallbackBlocks], index: 0 };
  }
}

export async function saveNoteHistory(
  noteId: string,
  state: NoteHistoryState,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  try {
    const trimmed = state.entries.slice(-MAX_HISTORY_ENTRIES);
    const offset = state.entries.length - trimmed.length;
    const adjustedIndex = Math.max(0, state.index - offset);
    await storage.setItem(
      `catatin_note_history_${noteId}`,
      JSON.stringify({ entries: trimmed, index: adjustedIndex })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadDragToastCount(
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<number> {
  try {
    const val = await storage.getItem('catatin_drag_toast_count');
    const n = val ? parseInt(val, 10) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export async function incrementDragToastCount(
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<number> {
  const current = await loadDragToastCount(storage);
  const next = current + 1;
  await storage.setItem('catatin_drag_toast_count', String(next));
  return next;
}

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
      !note.labels.some(
        (l) =>
          parseLabelBadge(l).name.toLowerCase() ===
          options.categoryName?.toLowerCase()
      )
    ) {
      return false;
    }

    if (!query) {
      return true;
    }

    const haystack = [
      note.title,
      note.category_name ?? '',
      note.labels.map((l) => parseLabelBadge(l).name).join(' '),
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
  now: Date = new Date(),
  lang: 'id' | 'en' = 'id'
): string {
  const target = new Date(isoDate);
  const diffMs = Math.max(0, now.getTime() - target.getTime());
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (lang === 'en') {
    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    return `${diffDays}d ago`;
  }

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

export function getChecklistProgress(
  block: ChecklistBlock,
  lang: 'id' | 'en' = 'id'
): {
  completed: number;
  total: number;
  label: string;
} {
  const total = block.items.length;
  const completed = block.items.filter((item) => item.checked).length;
  return {
    completed,
    total,
    label:
      lang === 'en'
        ? `${completed} / ${total} Done`
        : `${completed} / ${total} Selesai`,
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

export function moveBlockInNote(
  blocks: NoteBlock[],
  fromIndex: number,
  toIndex: number
): NoteBlock[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length ||
    fromIndex === toIndex
  ) {
    return blocks;
  }
  const next = [...blocks];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function moveBlockByDirection(
  blocks: NoteBlock[],
  blockId: string,
  direction: 'up' | 'down'
): NoteBlock[] {
  const index = blocks.findIndex((b) => b.id === blockId);
  if (index === -1) {
    return blocks;
  }
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  return moveBlockInNote(blocks, index, targetIndex);
}

export function applyCustomNoteOrder(notes: Note[], orderedIds: string[]): Note[] {
  if (!orderedIds.length) {
    return notes;
  }
  const rankMap = new Map<string, number>();
  orderedIds.forEach((id, idx) => rankMap.set(id, idx));

  return [...notes].sort((a, b) => {
    const rankA = rankMap.get(a.id);
    const rankB = rankMap.get(b.id);
    if (rankA !== undefined && rankB !== undefined) {
      return rankA - rankB;
    }
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return 0;
  });
}

export function moveNoteInOrder(
  sectionNotes: Note[],
  noteId: string,
  direction: 'prev' | 'next'
): Note[] {
  const index = sectionNotes.findIndex((n) => n.id === noteId);
  if (index === -1) {
    return sectionNotes;
  }
  const targetIndex = direction === 'prev' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= sectionNotes.length) {
    return sectionNotes;
  }
  const next = [...sectionNotes];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export async function loadPersistedNoteOrder(
  userId: string,
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<string[]> {
  try {
    const raw = await storage.getItem(`catatin_note_order_${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export async function savePersistedNoteOrder(
  userId: string,
  orderedIds: string[],
  storage: StorageAdapter = createAdaptiveStorage()
): Promise<void> {
  await storage.setItem(`catatin_note_order_${userId}`, JSON.stringify(orderedIds));
}

export function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  lookup.fill(255);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }

  let bufferLength = (clean.length * 3) / 4;
  if (clean.endsWith('==')) bufferLength -= 2;
  else if (clean.endsWith('=')) bufferLength -= 1;

  const bytes = new Uint8Array(bufferLength);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const enc1 = lookup[clean.charCodeAt(i)];
    const enc2 = lookup[clean.charCodeAt(i + 1)];
    const enc3 = lookup[clean.charCodeAt(i + 2)];
    const enc4 = lookup[clean.charCodeAt(i + 3)];

    bytes[p++] = (enc1 << 2) | (enc2 >> 4);
    if (enc3 !== 255 && clean[i + 2] !== '=') {
      bytes[p++] = ((enc2 & 15) << 4) | (enc3 >> 2);
    }
    if (enc4 !== 255 && clean[i + 3] !== '=') {
      bytes[p++] = ((enc3 & 3) << 6) | enc4;
    }
  }
  return bytes;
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
  if (fileBody instanceof Uint8Array && fileBody.byteLength === 0) {
    throw new Error('File gambar kosong atau gagal dibaca.');
  }
  if (fileBody instanceof ArrayBuffer && fileBody.byteLength === 0) {
    throw new Error('File gambar kosong atau gagal dibaca.');
  }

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
  now: Date = new Date(),
  lang: 'id' | 'en' = 'id'
): TrashRetentionInfo {
  const deletedDate = new Date(deletedAtIso);
  const diffMs = Math.max(0, now.getTime() - deletedDate.getTime());
  const daysElapsed = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const daysRemaining = Math.max(0, TRASH_RETENTION_DAYS - daysElapsed);
  const isExpired = daysElapsed >= TRASH_RETENTION_DAYS;
  const isUrgent = daysRemaining <= 7;

  if (lang === 'en') {
    return {
      daysElapsed,
      daysRemaining,
      isUrgent,
      isExpired,
      badgeText: `${daysRemaining} days left`,
      deletedAgoText:
        daysElapsed === 0
          ? 'Deleted today'
          : `Deleted ${daysElapsed} days ago`,
    };
  }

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

export async function batchMoveNotesToTrash(
  noteIds: string[],
  client: SupabaseClient = supabase
): Promise<void> {
  if (!noteIds.length) {
    return;
  }
  const { error } = await client
    .from('notes')
    .update({
      deleted_at: new Date().toISOString(),
      is_pinned: false,
    })
    .in('id', noteIds);

  if (error) {
    throw new Error(error.message);
  }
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
