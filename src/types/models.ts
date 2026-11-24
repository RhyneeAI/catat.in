export type NoteBlockType =
  | 'lead'
  | 'callout'
  | 'checklist'
  | 'image'
  | 'heading'
  | 'paragraph'
  | 'bullets';

export interface TextFormatting {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface TextColorSpan {
  start: number;
  end: number;
  color: string;
}

export type NotePatternId =
  | 'mosaic-sky'
  | 'mosaic-warm'
  | 'texture-dots'
  | 'texture-grid';

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface LeadBlock {
  id: string;
  type: 'lead';
  title: string;
  content: string;
  icon?: string;
}

export interface CalloutBlock {
  id: string;
  type: 'callout';
  title: string;
  content: string;
  icon?: string;
}

export interface ChecklistBlock {
  id: string;
  type: 'checklist';
  title?: string;
  items: ChecklistItem[];
}

export interface ImageBlock {
  id: string;
  type: 'image';
  label?: string;
  url: string;
  filename: string;
  storagePath?: string;
}

export interface HeadingBlock {
  id: string;
  type: 'heading';
  level?: 2 | 3;
  content: string;
  textColor?: string;
}

export interface ParagraphBlock {
  id: string;
  type: 'paragraph';
  content: string;
  format?: TextFormatting;
  textColor?: string;
  spans?: TextColorSpan[];
}

export interface NoteHistoryState {
  entries: NoteBlock[][];
  index: number;
}

export interface BulletsBlock {
  id: string;
  type: 'bullets';
  items: string[];
}

export type NoteBlock =
  | LeadBlock
  | CalloutBlock
  | ChecklistBlock
  | ImageBlock
  | HeadingBlock
  | ParagraphBlock
  | BulletsBlock;

export interface UserProfile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  email?: string;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  icon: string | null;
  color: string | null;
  created_at: string;
}

export interface Note {
  id: string;
  user_id: string;
  category_id: string | null;
  category_name?: string;
  title: string;
  content: NoteBlock[];
  labels: string[];
  color_tint: string;
  is_pinned: boolean;
  word_count: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export type LayoutMode = 'grid' | 'list';
export type ThemeMode = 'light' | 'dark';

export type BadgeVariant =
  | 'primary'
  | 'secondary'
  | 'warning'
  | 'success'
  | 'danger'
  | 'info';

export interface ParsedLabelBadge {
  name: string;
  variant: BadgeVariant;
}
