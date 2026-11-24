import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../context/ThemeContext';
import {
  addBlockToNote,
  calculateWordCount,
  getChecklistProgress,
  removeBlockFromNote,
  toggleChecklistItemInBlocks,
  updateBlockInNote,
  uploadNoteImageAttachment,
} from '../services/notesService';
import { NOTE_COLOR_TINTS, resolveNoteCardBackground } from '../theme/theme';
import {
  Category,
  ChecklistBlock,
  Note,
  NoteBlock,
  ParagraphBlock,
} from '../types/models';

interface NoteEditorScreenProps {
  note: Note;
  categories: Category[];
  userId: string;
  onBack: () => void;
  onSaveNote: (updated: Note) => Promise<void>;
  onMoveToTrash: (noteId: string) => Promise<void>;
}

export const NoteEditorScreen: React.FC<NoteEditorScreenProps> = ({
  note,
  categories,
  userId,
  onBack,
  onSaveNote,
  onMoveToTrash,
}) => {
  const { theme, mode } = useTheme();
  const [title, setTitle] = useState(note.title);
  const [blocks, setBlocks] = useState<NoteBlock[]>(note.content);
  const [labels, setLabels] = useState<string[]>(
    note.labels.length > 0 ? note.labels : ['Kuliah']
  );
  const [categoryId, setCategoryId] = useState<string | null>(note.category_id);
  const [isPinned, setIsPinned] = useState<boolean>(note.is_pinned);
  const [colorTint, setColorTint] = useState<string>(
    note.color_tint || '#FFFFFF'
  );
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [tintPickerVisible, setTintPickerVisible] = useState(false);
  const [labelModalVisible, setLabelModalVisible] = useState(false);
  const [newLabelInput, setNewLabelInput] = useState('');
  const [activeFormatting, setActiveFormatting] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
  }>({ bold: false, italic: false, underline: false });
  const [history, setHistory] = useState<NoteBlock[][]>([note.content]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const wordCount = useMemo(
    () => calculateWordCount(title, blocks),
    [title, blocks]
  );

  const pushBlocksWithHistory = (nextBlocks: NoteBlock[]) => {
    setBlocks(nextBlocks);
    const sliced = history.slice(0, historyIndex + 1);
    setHistory([...sliced, nextBlocks]);
    setHistoryIndex(sliced.length);
  };

  // Debounced autosave matching "Tersimpan otomatis" pill in Figma 82:3
  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(async () => {
      await onSaveNote({
        ...note,
        title,
        content: blocks,
        labels,
        category_id: categoryId,
        is_pinned: isPinned,
        color_tint: colorTint,
        word_count: calculateWordCount(title, blocks),
        updated_at: new Date().toISOString(),
      });
      setSaveStatus('saved');
    }, 500);
    return () => clearTimeout(timer);
  }, [title, blocks, labels, categoryId, isPinned, colorTint]);

  const handleToggleChecklistItem = (blockId: string, itemId: string) => {
    const next = toggleChecklistItemInBlocks(blocks, blockId, itemId);
    pushBlocksWithHistory(next);
  };

  const handleAddChecklistItem = (blockId: string) => {
    const next = updateBlockInNote(blocks, blockId, (block) => {
      if (block.type !== 'checklist') {
        return block;
      }
      return {
        ...block,
        items: [
          ...block.items,
          {
            id: `chk-${Date.now()}`,
            text: 'Item checklist baru',
            checked: false,
          },
        ],
      };
    });
    pushBlocksWithHistory(next);
  };

  const handleAddBlock = (
    type: 'paragraph' | 'checklist' | 'callout' | 'lead' | 'heading'
  ) => {
    const id = `blk-${Date.now()}`;
    let newBlock: NoteBlock;
    if (type === 'checklist') {
      newBlock = {
        id,
        type: 'checklist',
        title: 'Milestone Progress',
        items: [
          { id: `item-${Date.now()}-1`, text: 'Target utama 1', checked: false },
        ],
      };
    } else if (type === 'callout') {
      newBlock = {
        id,
        type: 'callout',
        title: 'Catatan Penting',
        content: 'Tulis kutipan atau catatan dosen di sini...',
      };
    } else if (type === 'lead') {
      newBlock = {
        id,
        type: 'lead',
        title: 'Fokus Utama',
        content: 'Ringkasan fokus atau overview catatan...',
      };
    } else if (type === 'heading') {
      newBlock = {
        id,
        type: 'heading',
        level: 3,
        content: 'Sub-judul Bagian',
      };
    } else {
      newBlock = {
        id,
        type: 'paragraph',
        content: '',
        format: { ...activeFormatting },
      };
    }
    pushBlocksWithHistory(addBlockToNote(blocks, newBlock));
  };

  const handlePickAndUploadImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) {
      return;
    }
    const asset = result.assets[0];
    const fileName = asset.fileName || `Attachment_${Date.now()}.png`;

    try {
      setSaveStatus('saving');
      const response = await fetch(asset.uri);
      const arrayBuffer = await response.arrayBuffer();
      const uploaded = await uploadNoteImageAttachment(
        userId,
        note.id,
        fileName,
        arrayBuffer,
        asset.mimeType || 'image/png'
      );
      const imgBlock: NoteBlock = {
        id: `img-${Date.now()}`,
        type: 'image',
        label: 'Lampiran Gambar',
        url: uploaded.publicUrl,
        filename: uploaded.filename,
        storagePath: uploaded.storagePath,
      };
      pushBlocksWithHistory(addBlockToNote(blocks, imgBlock));
    } catch {
      // Fallback to local URI if offline during preview
      const imgBlock: NoteBlock = {
        id: `img-${Date.now()}`,
        type: 'image',
        label: 'Lampiran Gambar',
        url: asset.uri,
        filename: fileName,
      };
      pushBlocksWithHistory(addBlockToNote(blocks, imgBlock));
    } finally {
      setSaveStatus('saved');
    }
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const prevIdx = historyIndex - 1;
      setHistoryIndex(prevIdx);
      setBlocks(history[prevIdx]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const nextIdx = historyIndex + 1;
      setHistoryIndex(nextIdx);
      setBlocks(history[nextIdx]);
    }
  };

  const editorCanvasBg = resolveNoteCardBackground(colorTint, mode);
  const editedTimeStr = new Date(note.updated_at).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View style={[styles.container, { backgroundColor: editorCanvasBg }]}>
      {/* Top App Shell Bar */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <Pressable onPress={onBack} style={styles.backBtn}>
          <Text style={[styles.backIcon, { color: theme.colors.textPrimary }]}>
            ←
          </Text>
        </Pressable>
        <Text style={[styles.topBarTitle, { color: theme.colors.textPrimary }]}>
          Note Editor
        </Text>
        <Pressable
          onPress={() => onMoveToTrash(note.id)}
          style={styles.deleteTopBtn}
        >
          <Text style={{ color: theme.colors.danger, fontSize: 13, fontWeight: '700' }}>
            Hapus
          </Text>
        </Pressable>
      </View>

      {/* Floating Meta & Quick Actions Bar matching Figma 82:6 */}
      <View style={styles.metaBar}>
        <View
          style={[
            styles.autosavePill,
            { backgroundColor: theme.colors.calloutBackground },
          ]}
        >
          <View
            style={[
              styles.autosaveDot,
              { backgroundColor: theme.colors.primary },
            ]}
          />
          <Text
            style={[
              styles.autosaveText,
              { color: theme.colors.primaryDeep },
            ]}
          >
            ☁ {saveStatus === 'saving' ? 'Menyimpan...' : 'Tersimpan otomatis'}
          </Text>
        </View>

        <View style={styles.quickActionsRow}>
          <Pressable
            onPress={() => setIsPinned((prev) => !prev)}
            style={[
              styles.quickActionBtn,
              {
                backgroundColor: isPinned
                  ? theme.colors.primaryHighlight
                  : theme.colors.surfaceMuted,
              },
            ]}
          >
            <Text style={{ fontSize: 13 }}>📌</Text>
          </Pressable>

          <Pressable
            onPress={() => setTintPickerVisible(true)}
            style={[
              styles.quickActionBtn,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Text style={{ fontSize: 13 }}>🎨</Text>
          </Pressable>

          <Pressable
            onPress={() => handleAddBlock('lead')}
            style={[
              styles.quickActionBtn,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Text style={{ fontSize: 13, color: theme.colors.textPrimary }}>
              •••
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Context Chips & Word Count Row matching Figma 82:26 */}
      <View style={styles.contextChipsRow}>
        <View style={styles.leftChipsWrap}>
          {labels.map((lbl) => (
            <View
              key={lbl}
              style={[
                styles.activeCategoryChip,
                { backgroundColor: theme.colors.primaryHighlight },
              ]}
            >
              <Text
                style={[
                  styles.activeCategoryText,
                  { color: theme.colors.primaryDeep },
                ]}
              >
                🎓 {lbl}
              </Text>
              <Pressable
                onPress={() =>
                  setLabels((prev) => prev.filter((item) => item !== lbl))
                }
              >
                <Text
                  style={[
                    styles.removeChipBtn,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  ×
                </Text>
              </Pressable>
            </View>
          ))}

          <Pressable
            onPress={() => setLabelModalVisible(true)}
            style={[
              styles.addLabelBtn,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Text
              style={[
                styles.addLabelBtnText,
                { color: theme.colors.textSecondary },
              ]}
            >
              + Label
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.timestampMeta, { color: theme.colors.textMuted }]}>
          Diedit {editedTimeStr} • {wordCount} kata
        </Text>
      </View>

      {/* Main Scrollable Canvas */}
      <ScrollView
        contentContainerStyle={styles.canvasScroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* Note Title */}
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Judul Catatan..."
          placeholderTextColor={theme.colors.textMuted}
          multiline
          style={[styles.noteTitleInput, { color: theme.colors.textPrimary }]}
        />

        {/* Render Rich JSON Blocks */}
        {blocks.map((block) => {
          if (block.type === 'lead') {
            return (
              <View
                key={block.id}
                style={[
                  styles.leadCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.leadHeaderRow}>
                  <Text style={{ fontSize: 13, marginRight: 6 }}>🏳</Text>
                  <TextInput
                    value={block.title}
                    onChangeText={(txt) =>
                      pushBlocksWithHistory(
                        updateBlockInNote(blocks, block.id, (b) =>
                          b.type === 'lead' ? { ...b, title: txt } : b
                        )
                      )
                    }
                    style={[
                      styles.leadTitleInput,
                      { color: theme.colors.primaryDeep },
                    ]}
                  />
                  <Pressable
                    onPress={() =>
                      pushBlocksWithHistory(removeBlockFromNote(blocks, block.id))
                    }
                  >
                    <Text style={{ color: theme.colors.textMuted }}>×</Text>
                  </Pressable>
                </View>
                <TextInput
                  value={block.content}
                  onChangeText={(txt) =>
                    pushBlocksWithHistory(
                      updateBlockInNote(blocks, block.id, (b) =>
                        b.type === 'lead' ? { ...b, content: txt } : b
                      )
                    )
                  }
                  multiline
                  style={[
                    styles.leadBodyInput,
                    { color: theme.colors.textSecondary },
                  ]}
                />
              </View>
            );
          }

          if (block.type === 'callout') {
            return (
              <View
                key={block.id}
                style={[
                  styles.calloutCard,
                  { backgroundColor: theme.colors.calloutBackground },
                ]}
              >
                <View
                  style={[
                    styles.calloutIconBox,
                    { backgroundColor: theme.colors.surface },
                  ]}
                >
                  <Text style={{ fontSize: 14 }}>💡</Text>
                </View>
                <View style={styles.calloutContentCol}>
                  <TextInput
                    value={block.title}
                    onChangeText={(txt) =>
                      pushBlocksWithHistory(
                        updateBlockInNote(blocks, block.id, (b) =>
                          b.type === 'callout' ? { ...b, title: txt } : b
                        )
                      )
                    }
                    style={[
                      styles.calloutTitleInput,
                      { color: theme.colors.textPrimary },
                    ]}
                  />
                  <TextInput
                    value={block.content}
                    onChangeText={(txt) =>
                      pushBlocksWithHistory(
                        updateBlockInNote(blocks, block.id, (b) =>
                          b.type === 'callout' ? { ...b, content: txt } : b
                        )
                      )
                    }
                    multiline
                    style={[
                      styles.calloutBodyInput,
                      { color: theme.colors.textSecondary },
                    ]}
                  />
                </View>
              </View>
            );
          }

          if (block.type === 'checklist') {
            const progress = getChecklistProgress(block as ChecklistBlock);
            return (
              <View key={block.id} style={styles.checklistSection}>
                <View style={styles.checklistHeaderRow}>
                  <TextInput
                    value={block.title || 'Milestone Progress'}
                    onChangeText={(txt) =>
                      pushBlocksWithHistory(
                        updateBlockInNote(blocks, block.id, (b) =>
                          b.type === 'checklist' ? { ...b, title: txt } : b
                        )
                      )
                    }
                    style={[
                      styles.checklistSectionTitle,
                      { color: theme.colors.textPrimary },
                    ]}
                  />
                  <Text
                    style={[
                      styles.checklistProgressText,
                      { color: theme.colors.primaryDeep },
                    ]}
                  >
                    {progress.label}
                  </Text>
                </View>

                {block.items.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.checklistItemCard,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() =>
                        handleToggleChecklistItem(block.id, item.id)
                      }
                      style={[
                        styles.checklistBox,
                        {
                          backgroundColor: item.checked
                            ? theme.colors.primary
                            : theme.colors.surfaceMuted,
                        },
                      ]}
                    >
                      {item.checked ? (
                        <Text style={styles.checklistTick}>✓</Text>
                      ) : null}
                    </Pressable>
                    <TextInput
                      value={item.text}
                      onChangeText={(txt) =>
                        pushBlocksWithHistory(
                          updateBlockInNote(blocks, block.id, (b) => {
                            if (b.type !== 'checklist') return b;
                            return {
                              ...b,
                              items: b.items.map((it) =>
                                it.id === item.id ? { ...it, text: txt } : it
                              ),
                            };
                          })
                        )
                      }
                      style={[
                        styles.checklistItemInput,
                        {
                          color: item.checked
                            ? theme.colors.textMuted
                            : theme.colors.textPrimary,
                          textDecorationLine: item.checked
                            ? 'line-through'
                            : 'none',
                        },
                      ]}
                    />
                  </View>
                ))}

                <Pressable
                  onPress={() => handleAddChecklistItem(block.id)}
                  style={styles.addChecklistItemBtn}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: theme.colors.primaryDeep,
                    }}
                  >
                    + Tambah item checklist
                  </Text>
                </Pressable>
              </View>
            );
          }

          if (block.type === 'image') {
            return (
              <View key={block.id} style={styles.imageSection}>
                <View style={styles.imageHeaderRow}>
                  <Text
                    style={[
                      styles.imageLabelText,
                      { color: theme.colors.textMuted },
                    ]}
                  >
                    {block.label || 'Lampiran Mindmap'}
                  </Text>
                  <Pressable
                    onPress={() =>
                      pushBlocksWithHistory(removeBlockFromNote(blocks, block.id))
                    }
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: theme.colors.primaryDeep,
                      }}
                    >
                      ↗ Buka Penuh / Hapus
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.imageCard}>
                  <Image
                    source={{ uri: block.url }}
                    style={styles.attachmentImage}
                    resizeMode="cover"
                  />
                  <View style={styles.imageFilenameOverlay}>
                    <Text style={styles.imageFilenameText}>
                      🖼 {block.filename}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }

          if (block.type === 'heading') {
            return (
              <TextInput
                key={block.id}
                value={block.content}
                onChangeText={(txt) =>
                  pushBlocksWithHistory(
                    updateBlockInNote(blocks, block.id, (b) =>
                      b.type === 'heading' ? { ...b, content: txt } : b
                    )
                  )
                }
                placeholder="Sub-judul..."
                placeholderTextColor={theme.colors.textMuted}
                style={[
                  styles.headingBlockInput,
                  { color: theme.colors.textPrimary },
                ]}
              />
            );
          }

          // Paragraph block
          const pBlock = block as ParagraphBlock;
          return (
            <TextInput
              key={block.id}
              value={pBlock.content}
              onChangeText={(txt) =>
                pushBlocksWithHistory(
                  updateBlockInNote(blocks, block.id, (b) =>
                    b.type === 'paragraph' ? { ...b, content: txt } : b
                  )
                )
              }
              placeholder="Tulis paragraf catatan..."
              placeholderTextColor={theme.colors.textMuted}
              multiline
              style={[
                styles.paragraphBlockInput,
                {
                  color: theme.colors.textSecondary,
                  fontWeight: pBlock.format?.bold ? '700' : '400',
                  fontStyle: pBlock.format?.italic ? 'italic' : 'normal',
                  textDecorationLine: pBlock.format?.underline
                    ? 'underline'
                    : 'none',
                },
              ]}
            />
          );
        })}
      </ScrollView>

      {/* Sticky Bottom Formatting Toolbar matching Figma 82:137 */}
      <View
        style={[
          styles.bottomToolbar,
          {
            backgroundColor: theme.colors.surface,
            borderTopColor: theme.colors.border,
          },
        ]}
      >
        <Pressable
          onPress={() =>
            setActiveFormatting((f) => ({ ...f, bold: !f.bold }))
          }
          style={[
            styles.toolbarBtn,
            activeFormatting.bold && {
              backgroundColor: theme.colors.primaryHighlight,
            },
          ]}
        >
          <Text
            style={[
              styles.toolbarBtnText,
              { fontWeight: '800', color: theme.colors.textPrimary },
            ]}
          >
            B
          </Text>
        </Pressable>

        <Pressable
          onPress={() =>
            setActiveFormatting((f) => ({ ...f, italic: !f.italic }))
          }
          style={[
            styles.toolbarBtn,
            activeFormatting.italic && {
              backgroundColor: theme.colors.primaryHighlight,
            },
          ]}
        >
          <Text
            style={[
              styles.toolbarBtnText,
              { fontStyle: 'italic', color: theme.colors.textPrimary },
            ]}
          >
            I
          </Text>
        </Pressable>

        <Pressable
          onPress={() =>
            setActiveFormatting((f) => ({ ...f, underline: !f.underline }))
          }
          style={[
            styles.toolbarBtn,
            activeFormatting.underline && {
              backgroundColor: theme.colors.primaryHighlight,
            },
          ]}
        >
          <Text
            style={[
              styles.toolbarBtnText,
              {
                textDecorationLine: 'underline',
                color: theme.colors.textPrimary,
              },
            ]}
          >
            U
          </Text>
        </Pressable>

        <Pressable
          onPress={() => handleAddBlock('checklist')}
          style={[
            styles.toolbarBtn,
            { backgroundColor: theme.colors.primaryHighlight },
          ]}
        >
          <Text style={{ color: theme.colors.primaryDeep, fontWeight: '800' }}>
            ☑
          </Text>
        </Pressable>

        <Pressable
          onPress={() => handleAddBlock('callout')}
          style={styles.toolbarBtn}
        >
          <Text style={{ color: theme.colors.textPrimary, fontWeight: '700' }}>
            💡
          </Text>
        </Pressable>

        <Pressable
          onPress={() => handleAddBlock('paragraph')}
          style={styles.toolbarBtn}
        >
          <Text style={{ color: theme.colors.textPrimary, fontWeight: '700' }}>
            ¶
          </Text>
        </Pressable>

        <Pressable onPress={handlePickAndUploadImage} style={styles.toolbarBtn}>
          <Text style={{ color: theme.colors.textPrimary }}>🖼</Text>
        </Pressable>

        <Pressable onPress={handleUndo} style={styles.toolbarBtn}>
          <Text style={{ color: theme.colors.textPrimary }}>↶</Text>
        </Pressable>

        <Pressable onPress={handleRedo} style={styles.toolbarBtn}>
          <Text style={{ color: theme.colors.textPrimary }}>↷</Text>
        </Pressable>
      </View>

      {/* Background Color Tint Picker Modal */}
      <Modal
        visible={tintPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTintPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text
              style={[styles.modalTitle, { color: theme.colors.textPrimary }]}
            >
              Warna Latar Catatan
            </Text>
            <View style={styles.tintGrid}>
              {NOTE_COLOR_TINTS.map((tint) => (
                <Pressable
                  key={tint.hex}
                  onPress={() => {
                    setColorTint(tint.hex);
                    setTintPickerVisible(false);
                  }}
                  style={[
                    styles.tintOption,
                    {
                      backgroundColor:
                        mode === 'dark' ? tint.darkHex : tint.hex,
                      borderColor:
                        colorTint === tint.hex
                          ? theme.colors.primary
                          : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: theme.colors.textPrimary,
                    }}
                  >
                    {tint.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Label / Category Modal */}
      <Modal
        visible={labelModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLabelModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text
              style={[styles.modalTitle, { color: theme.colors.textPrimary }]}
            >
              Tambah Label / Kategori
            </Text>
            <View style={styles.presetCategoryRow}>
              {categories.map((cat) => (
                <Pressable
                  key={cat.id}
                  onPress={() => {
                    setCategoryId(cat.id);
                    if (!labels.includes(cat.name)) {
                      setLabels([...labels, cat.name]);
                    }
                    setLabelModalVisible(false);
                  }}
                  style={[
                    styles.presetCatChip,
                    { backgroundColor: theme.colors.primaryHighlight },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: theme.colors.primaryDeep,
                    }}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={newLabelInput}
              onChangeText={setNewLabelInput}
              placeholder="Atau ketik label baru..."
              placeholderTextColor={theme.colors.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  color: theme.colors.textPrimary,
                },
              ]}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setLabelModalVisible(false)}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text style={{ color: theme.colors.textSecondary }}>Tutup</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (
                    newLabelInput.trim() &&
                    !labels.includes(newLabelInput.trim())
                  ) {
                    setLabels([...labels, newLabelInput.trim()]);
                  }
                  setNewLabelInput('');
                  setLabelModalVisible(false);
                }}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  Tambah
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    height: 58,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  backBtn: {
    padding: 6,
  },
  backIcon: {
    fontSize: 20,
    fontWeight: '700',
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  deleteTopBtn: {
    padding: 6,
  },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  autosavePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
    gap: 6,
  },
  autosaveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  autosaveText: {
    fontSize: 11,
    fontWeight: '700',
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  leftChipsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  activeCategoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    gap: 6,
  },
  activeCategoryText: {
    fontSize: 11,
    fontWeight: '700',
  },
  removeChipBtn: {
    fontSize: 13,
    fontWeight: '800',
  },
  addLabelBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  addLabelBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  timestampMeta: {
    fontSize: 11,
  },
  canvasScroll: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  noteTitleInput: {
    fontSize: 22,
    fontWeight: '800',
    marginVertical: 10,
    lineHeight: 28,
  },
  leadCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  leadHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  leadTitleInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  leadBodyInput: {
    fontSize: 13,
    lineHeight: 20,
  },
  calloutCard: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  calloutIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calloutContentCol: {
    flex: 1,
  },
  calloutTitleInput: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 4,
  },
  calloutBodyInput: {
    fontSize: 12.5,
    fontStyle: 'italic',
    lineHeight: 18,
  },
  checklistSection: {
    marginBottom: 18,
  },
  checklistHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  checklistSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  checklistProgressText: {
    fontSize: 12,
    fontWeight: '700',
  },
  checklistItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  checklistBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checklistTick: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  checklistItemInput: {
    flex: 1,
    fontSize: 13,
  },
  addChecklistItemBtn: {
    paddingVertical: 6,
  },
  imageSection: {
    marginBottom: 18,
  },
  imageHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  imageLabelText: {
    fontSize: 11,
    fontWeight: '600',
  },
  imageCard: {
    borderRadius: 16,
    overflow: 'hidden',
    height: 170,
    backgroundColor: '#1E293B',
  },
  attachmentImage: {
    width: '100%',
    height: '100%',
  },
  imageFilenameOverlay: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  imageFilenameText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  headingBlockInput: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 4,
  },
  paragraphBlockInput: {
    fontSize: 13.5,
    lineHeight: 21,
    marginBottom: 12,
  },
  bottomToolbar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 54,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  toolbarBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarBtnText: {
    fontSize: 14,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
  },
  tintGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tintOption: {
    width: '47%',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
  },
  presetCategoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  presetCatChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  modalInput: {
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    marginBottom: 14,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
});
