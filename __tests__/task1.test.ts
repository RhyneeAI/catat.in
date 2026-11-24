import * as fs from 'fs';
import * as path from 'path';
import {
  inMemoryStorageAdapter,
  resolveSupabaseEnv,
  STORAGE_BUCKET,
  supabase,
} from '../src/services/supabaseClient';
import { Note, NoteBlock } from '../src/types/models';

describe('Task 1: Project Initialization & Supabase Configuration', () => {
  test('resolves EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY from environment', () => {
    const { supabaseUrl, supabaseAnonKey } = resolveSupabaseEnv(process.env);
    expect(supabaseUrl).toMatch(/^https:\/\/.+\.supabase\.co$/);
    expect(supabaseAnonKey.length).toBeGreaterThan(10);
  });

  test('initializes Supabase client with auth and storage capabilities', () => {
    expect(supabase).toBeDefined();
    expect(typeof supabase.auth.signInWithPassword).toBe('function');
    expect(typeof supabase.from).toBe('function');
    expect(typeof supabase.storage.from).toBe('function');
    expect(STORAGE_BUCKET).toBe('note-attachments');
  });

  test('in-memory storage adapter persists and removes session keys', async () => {
    await inMemoryStorageAdapter.setItem('test_session', 'token_123');
    expect(await inMemoryStorageAdapter.getItem('test_session')).toBe('token_123');
    await inMemoryStorageAdapter.removeItem('test_session');
    expect(await inMemoryStorageAdapter.getItem('test_session')).toBeNull();
  });

  test('SQL schema defines profiles, categories, notes, RLS policies, and note-attachments bucket', () => {
    const sqlPath = path.resolve(__dirname, '../supabase/schema.sql');
    expect(fs.existsSync(sqlPath)).toBe(true);
    const sql = fs.readFileSync(sqlPath, 'utf-8');
    expect(sql).toContain('create table if not exists public.profiles');
    expect(sql).toContain('create table if not exists public.categories');
    expect(sql).toContain('create table if not exists public.notes');
    expect(sql).toContain('enable row level security');
    expect(sql).toContain("'note-attachments'");
    expect(sql).toContain("deleted_at < now() - interval '30 days'");
  });

  test('supports all rich JSON NoteBlock structures matching Figma Note Editor', () => {
    const blocks: NoteBlock[] = [
      {
        id: 'b1',
        type: 'lead',
        title: 'Fokus Utama Semester 8',
        content: 'Penyelesaian naskah komprehensif dan validasi UX design system.',
      },
      {
        id: 'b2',
        type: 'callout',
        title: 'Catatan Dosen Pembimbing',
        content: 'Pastikan metrics usability mengacu pada standar SUS Score minimal 80.',
      },
      {
        id: 'b3',
        type: 'checklist',
        title: 'Milestone Progress',
        items: [
          { id: 'c1', text: 'Penyusunan Bab 1-3', checked: true },
          { id: 'c2', text: 'Review 15 Jurnal Scopus', checked: false },
        ],
      },
      {
        id: 'b4',
        type: 'image',
        label: 'Lampiran Mindmap',
        url: 'https://example.com/mindmap.png',
        filename: 'Framework_Architecture_v2.png',
      },
      {
        id: 'b5',
        type: 'heading',
        level: 3,
        content: 'Jadwal Konsultasi Mingguan',
      },
      {
        id: 'b6',
        type: 'paragraph',
        content: 'Sesi berikutnya dijadwalkan hari Kamis pukul 10:00 WIB.',
        format: { bold: false, italic: false },
      },
    ];

    const sampleNote: Note = {
      id: 'note-1',
      user_id: 'user-1',
      category_id: 'cat-1',
      title: 'Rencana Skripsi & Seminar Proposal',
      content: blocks,
      labels: ['Kuliah'],
      color_tint: '#FFFFFF',
      is_pinned: true,
      word_count: 284,
      deleted_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    expect(sampleNote.content).toHaveLength(6);
    expect(sampleNote.content[2].type).toBe('checklist');
  });
});
