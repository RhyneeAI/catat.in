import { SupabaseClient } from '@supabase/supabase-js';
import {
  addBlockToNote,
  calculateWordCount,
  getChecklistProgress,
  removeBlockFromNote,
  saveNote,
  toggleChecklistItemInBlocks,
  uploadNoteImageAttachment,
} from '../src/services/notesService';
import { ChecklistBlock, NoteBlock } from '../src/types/models';

describe('Task 5: Note Editor, Rich JSON Blocks & Image Attachment Upload', () => {
  const initialBlocks: NoteBlock[] = [
    {
      id: 'b-lead',
      type: 'lead',
      title: 'Fokus Utama Semester 8',
      content: 'Penyelesaian naskah komprehensif dan validasi instrumen UX.',
    },
    {
      id: 'b-callout',
      type: 'callout',
      title: 'Catatan Dosen Pembimbing',
      content: 'Pastikan metrics usability mengacu pada standar SUS Score minimal 80.',
    },
    {
      id: 'b-check',
      type: 'checklist',
      title: 'Milestone Progress',
      items: [
        { id: 'i1', text: 'Penyusunan Bab 1-3', checked: true },
        { id: 'i2', text: 'Review 15 Jurnal Scopus', checked: false },
        { id: 'i3', text: 'Simulasi User Testing', checked: false },
      ],
    },
  ];

  test('calculates checklist progress label matching Figma (1 / 3 Selesai) and toggles items', () => {
    const checkBlock = initialBlocks[2] as ChecklistBlock;
    expect(getChecklistProgress(checkBlock)).toEqual({
      completed: 1,
      total: 3,
      label: '1 / 3 Selesai',
    });

    const updatedBlocks = toggleChecklistItemInBlocks(initialBlocks, 'b-check', 'i2');
    const updatedCheck = updatedBlocks[2] as ChecklistBlock;
    expect(getChecklistProgress(updatedCheck)).toEqual({
      completed: 2,
      total: 3,
      label: '2 / 3 Selesai',
    });
  });

  test('adds, removes, and counts words across title and all JSON blocks', () => {
    const withImage = addBlockToNote(initialBlocks, {
      id: 'b-img',
      type: 'image',
      label: 'Lampiran Mindmap',
      url: 'https://nirgjolqfzjxbfwmwnuh.supabase.co/storage/v1/object/public/note-attachments/u1/n1/mindmap.png',
      filename: 'Framework_Architecture_v2.png',
      storagePath: 'u1/n1/mindmap.png',
    });
    expect(withImage).toHaveLength(4);

    const words = calculateWordCount('Rencana Skripsi & Seminar', withImage);
    expect(words).toBeGreaterThan(25);

    const afterRemove = removeBlockFromNote(withImage, 'b-img');
    expect(afterRemove).toHaveLength(3);
  });

  test('saves note and uploads image attachment to Supabase Storage bucket', async () => {
    const mockClient = {
      from: jest.fn(() => ({
        upsert: jest.fn((payload) => ({
          select: jest.fn(() => ({
            single: jest.fn(async () => ({
              data: { id: 'note-88', ...payload },
              error: null,
            })),
          })),
        })),
      })),
      storage: {
        from: jest.fn(() => ({
          upload: jest.fn(async () => ({ data: { path: 'u1/note-88/img.png' }, error: null })),
          getPublicUrl: jest.fn((p: string) => ({
            data: {
              publicUrl: `https://nirgjolqfzjxbfwmwnuh.supabase.co/storage/v1/object/public/note-attachments/${p}`,
            },
          })),
        })),
      },
    } as unknown as SupabaseClient;

    const saved = await saveNote(
      {
        user_id: 'u1',
        title: 'Rencana Skripsi & Seminar',
        content: initialBlocks,
        labels: ['Kuliah'],
        is_pinned: true,
      },
      mockClient
    );
    expect(saved.id).toBe('note-88');
    expect(saved.word_count).toBeGreaterThan(20);

    const uploadRes = await uploadNoteImageAttachment(
      'u1',
      'note-88',
      'Framework_Architecture_v2.png',
      new Uint8Array([137, 80, 78, 71]),
      'image/png',
      mockClient
    );
    expect(uploadRes.filename).toBe('Framework_Architecture_v2.png');
    expect(uploadRes.storagePath).toContain('u1/note-88/');
    expect(uploadRes.publicUrl).toContain('note-attachments/u1/note-88/');
  });
});
