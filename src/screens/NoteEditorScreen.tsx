import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather, FontAwesome5 } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOut,
  FadeOutDown,
  useAnimatedRef,
} from 'react-native-reanimated';
import Sortable, { SortableGridRenderItem } from 'react-native-sortables';
import { DismissibleModalBackdrop } from '../components/DismissibleModalBackdrop';
import { NoteBackgroundPattern } from '../components/NoteBackgroundPattern';
import { ScalePressable } from '../components/ScalePressable';
import { SelectDropdown } from '../components/SelectDropdown';
import { useLanguage } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { useTheme } from '../context/ThemeContext';
import {
  NotionConnectionState,
  NoteNotionLink,
  UploadNoteToNotionResult,
  getOrderedNotionAccounts,
  loadNoteNotionLink,
} from '../services/notionService';
import { translateCategoryName } from '../i18n/translations';
import {
  addBlockToNote,
  adjustSpansForTextEdit,
  applyTextColorToRange,
  buildColoredTextSegments,
  calculateWordCount,
  decodeBase64ToUint8Array,
  formatLabelBadge,
  getChecklistProgress,
  incrementDragToastCount,
  loadDragToastCount,
  loadNoteHistory,
  MAX_DRAG_TOAST_COUNT,
  MAX_NOTE_LABELS,
  parseLabelBadge,
  removeBlockFromNote,
  saveNoteHistory,
  toggleChecklistItemInBlocks,
  updateBlockInNote,
  uploadNoteImageAttachment,
  upsertLimitedLabels,
} from '../services/notesService';
import {
  BADGE_PALETTES,
  BADGE_VARIANT_ORDER,
  cycleBadgeVariant,
  FONT_FAMILIES,
  NOTE_COLOR_TINTS,
  NOTE_PATTERNS,
  resolveBadgeColors,
  resolveNoteCardBackground,
  TEXT_COLOR_OPTIONS,
} from '../theme/theme';
import {
  BadgeVariant,
  Category,
  ChecklistBlock,
  HeadingBlock,
  Note,
  NoteBlock,
  ParagraphBlock,
} from '../types/models';
import { useSingleFlight } from '../utils/actionGuard';

interface NoteEditorScreenProps {
  note: Note;
  categories: Category[];
  userId: string;
  notionConnected?: boolean;
  notionConnection?: NotionConnectionState;
  onUploadToNotion?: (
    currentNote: Note,
    opts?: { accountId?: string; targetId?: string }
  ) => Promise<UploadNoteToNotionResult>;
  onSyncToNotion?: (currentNote: Note) => Promise<UploadNoteToNotionResult>;
  onBack: () => void;
  onSaveNote: (updated: Note) => Promise<void>;
  onMoveToTrash: (noteId: string) => Promise<void>;
}

const BLOCK_TYPE_LABELS: Record<NoteBlock['type'], string> = {
  lead: 'Fokus Card',
  callout: 'Callout',
  checklist: 'Checklist',
  image: 'Gambar',
  heading: 'Heading',
  paragraph: 'Paragraf',
  bullets: 'Bullet List',
};

export const NoteEditorScreen: React.FC<NoteEditorScreenProps> = ({
  note,
  categories,
  userId,
  notionConnected = false,
  notionConnection,
  onUploadToNotion,
  onSyncToNotion,
  onBack,
  onSaveNote,
  onMoveToTrash,
}) => {
  const { theme, mode } = useTheme();
  const { language, t } = useLanguage();
  const { isOnline, forcedOffline, pendingNoteIds } = useNetwork();
  const singleFlight = useSingleFlight(500);
  const isPendingUpload = pendingNoteIds.includes(note.id);
  const offlinePillBg =
    mode === 'dark' ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7';
  const offlinePillText = mode === 'dark' ? '#FCD34D' : '#B45309';
  const scrollableRef = useAnimatedRef<Animated.ScrollView>();
  const [title, setTitle] = useState(note.title);
  const [blocks, setBlocks] = useState<NoteBlock[]>(note.content);
  const [starterDraft, setStarterDraft] = useState('');
  const [labels, setLabels] = useState<string[]>(
    note.labels.length > 0
      ? note.labels.slice(0, MAX_NOTE_LABELS)
      : ['Kuliah']
  );
  const [categoryId, setCategoryId] = useState<string | null>(note.category_id);
  const [isPinned, setIsPinned] = useState<boolean>(note.is_pinned);
  const [colorTint, setColorTint] = useState<string>(
    note.color_tint || '#FFFFFF'
  );
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [showDragToast, setShowDragToast] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingNotion, setUploadingNotion] = useState(false);
  const [notionLink, setNotionLink] = useState<NoteNotionLink | null>(null);
  const [uploadPickerVisible, setUploadPickerVisible] = useState(false);
  const [selectedUploadAccountId, setSelectedUploadAccountId] = useState<
    string | null
  >(null);
  const [selectedUploadTargetId, setSelectedUploadTargetId] = useState<
    string | null
  >(null);
  const [notionUploadNotice, setNotionUploadNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [tintPickerVisible, setTintPickerVisible] = useState(false);
  const [textColorModalVisible, setTextColorModalVisible] = useState(false);
  const [selectedTextColor, setSelectedTextColor] = useState<string | null>(
    null
  );
  const [labelModalVisible, setLabelModalVisible] = useState(false);
  const [newLabelInput, setNewLabelInput] = useState('');
  const [selectedBadgeVariant, setSelectedBadgeVariant] =
    useState<BadgeVariant>('primary');
  const [activeFormatting, setActiveFormatting] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
  }>({ bold: false, italic: false, underline: false });
  const [history, setHistory] = useState<NoteBlock[][]>([note.content]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const activeSelectionRef = useRef<{
    blockId: string;
    start: number;
    end: number;
  } | null>(null);
  useEffect(() => {
    let mounted = true;
    void loadNoteNotionLink(userId, note.id).then((lnk) => {
      if (mounted) setNotionLink(lnk);
    });
    return () => {
      mounted = false;
    };
  }, [note.id, userId]);

  const connectedNotionAccounts = useMemo(
    () => getOrderedNotionAccounts(notionConnection, true),
    [notionConnection]
  );

  const activeModalAccount = useMemo(
    () =>
      connectedNotionAccounts.find(
        (a) => a.accountId === selectedUploadAccountId
      ) ??
      connectedNotionAccounts[0] ??
      null,
    [connectedNotionAccounts, selectedUploadAccountId]
  );

  const openUploadPickerModal = () => {
    const defaultAcct =
      connectedNotionAccounts.find(
        (a) => a.accountId === notionConnection?.activeAccountId
      ) ?? connectedNotionAccounts[0];
    setSelectedUploadAccountId(defaultAcct?.accountId ?? null);
    setSelectedUploadTargetId(defaultAcct?.selectedTargetId ?? null);
    setUploadPickerVisible(true);
  };

  const buildSnapshotNote = (): Note => ({
    ...noteRef.current,
    title: draftRef.current.title,
    content: draftRef.current.blocks,
    labels: draftRef.current.labels,
    category_id: draftRef.current.categoryId,
    is_pinned: draftRef.current.isPinned,
    color_tint: draftRef.current.colorTint,
    word_count: calculateWordCount(
      draftRef.current.title,
      draftRef.current.blocks
    ),
  });

  const executeNotionUploadOrSync = async (opts?: {
    accountId?: string;
    targetId?: string;
  }) => {
    await singleFlight.run('upload-notion', async () => {
      if (!isOnline || forcedOffline) {
        setNotionUploadNotice({
          text: t.editor.uploadNotionOffline,
          isError: true,
        });
        return;
      }
      setUploadingNotion(true);
      setNotionUploadNotice(null);
      try {
        const snapshotNote = buildSnapshotNote();
        const uploaded = notionLink
          ? onSyncToNotion
            ? await onSyncToNotion(snapshotNote)
            : await onUploadToNotion!(snapshotNote)
          : await onUploadToNotion!(snapshotNote, opts);

        const latestLink = await loadNoteNotionLink(userId, snapshotNote.id);
        if (latestLink) {
          setNotionLink(latestLink);
        }
        const label = uploaded.workspaceName || uploaded.targetTitle;
        setNotionUploadNotice({
          text: `${
            uploaded.isSyncedUpdate
              ? t.editor.syncNotionSuccess
              : t.editor.uploadNotionSuccess
          } ${label}`,
          isError: false,
        });
      } catch (err: unknown) {
        setNotionUploadNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Failed to upload note to Notion.',
          isError: true,
        });
      } finally {
        setUploadingNotion(false);
      }
    });
  };

  const dragToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyRef = useRef<NoteBlock[][]>([note.content]);
  const historyIndexRef = useRef<number>(0);
  const noteRef = useRef<Note>(note);
  noteRef.current = note;
  const onSaveNoteRef = useRef(onSaveNote);
  onSaveNoteRef.current = onSaveNote;

  const draftRef = useRef({
    title: note.title,
    blocks: note.content,
    labels:
      note.labels.length > 0
        ? note.labels.slice(0, MAX_NOTE_LABELS)
        : ['Kuliah'],
    categoryId: note.category_id,
    isPinned: note.is_pinned,
    colorTint: note.color_tint || '#FFFFFF',
  });
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasPendingSaveRef = useRef(false);

  // Restore persisted change history log when reopening a note
  useEffect(() => {
    let mounted = true;
    loadNoteHistory(note.id, note.content).then((loaded) => {
      if (!mounted) return;
      historyRef.current = loaded.entries;
      historyIndexRef.current = loaded.index;
      setHistory(loaded.entries);
      setHistoryIndex(loaded.index);
    });
    return () => {
      mounted = false;
    };
  }, [note.id]);

  // Auto-dismiss Notion / offline notice banner after 3.5 seconds
  useEffect(() => {
    if (!notionUploadNotice) return;
    const timer = setTimeout(() => {
      setNotionUploadNotice(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [notionUploadNotice]);

  // Auto-dismiss image upload error banner after 4.5 seconds
  useEffect(() => {
    if (!uploadError) return;
    const timer = setTimeout(() => {
      setUploadError(null);
    }, 4500);
    return () => clearTimeout(timer);
  }, [uploadError]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const wordCount = useMemo(
    () => calculateWordCount(title, blocks),
    [title, blocks]
  );

  const keyExtractor = useCallback((item: NoteBlock) => item.id, []);

  const persistCurrentDraft = useCallback(async () => {
    const d = draftRef.current;
    hasPendingSaveRef.current = false;
    try {
      await onSaveNoteRef.current({
        ...noteRef.current,
        title: d.title,
        content: d.blocks,
        labels: d.labels,
        category_id: d.categoryId,
        is_pinned: d.isPinned,
        color_tint: d.colorTint,
        word_count: calculateWordCount(d.title, d.blocks),
        updated_at: new Date().toISOString(),
      });
    } catch {
      // Offline / transient save failures are queued by App or retried on next edit
    } finally {
      setSaveStatus('saved');
    }
  }, []);

  const scheduleSaveAfterEdit = useCallback(
    (patch: Partial<typeof draftRef.current>) => {
      draftRef.current = { ...draftRef.current, ...patch };
      hasPendingSaveRef.current = true;
      setSaveStatus('saving');
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        persistCurrentDraft();
      }, 750);
    },
    [persistCurrentDraft]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      if (dragToastTimerRef.current) {
        clearTimeout(dragToastTimerRef.current);
      }
    };
  }, []);

  const handleBackPress = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (hasPendingSaveRef.current) {
      await persistCurrentDraft();
    }
    onBack();
  }, [onBack, persistCurrentDraft]);

  const pushBlocksWithHistory = useCallback(
    (nextBlocks: NoteBlock[]) => {
      setBlocks(nextBlocks);
      const sliced = historyRef.current.slice(0, historyIndexRef.current + 1);
      const nextHistory = [...sliced, nextBlocks];
      const nextIndex = sliced.length;
      historyRef.current = nextHistory;
      historyIndexRef.current = nextIndex;
      setHistory(nextHistory);
      setHistoryIndex(nextIndex);
      saveNoteHistory(noteRef.current.id, {
        entries: nextHistory,
        index: nextIndex,
      });
      scheduleSaveAfterEdit({ blocks: nextBlocks });
    },
    [scheduleSaveAfterEdit]
  );

  const handleDragStart = useCallback(async () => {
    const count = await loadDragToastCount();
    if (count < MAX_DRAG_TOAST_COUNT) {
      await incrementDragToastCount();
      setShowDragToast(true);
      if (dragToastTimerRef.current) {
        clearTimeout(dragToastTimerRef.current);
      }
      dragToastTimerRef.current = setTimeout(() => {
        setShowDragToast(false);
      }, 2200);
    }
  }, []);

  const handleToggleChecklistItem = useCallback(
    (blockId: string, itemId: string) => {
      const next = toggleChecklistItemInBlocks(blocks, blockId, itemId);
      pushBlocksWithHistory(next);
    },
    [blocks, pushBlocksWithHistory]
  );

  const handleAddChecklistItem = useCallback(
    (blockId: string) => {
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
    },
    [blocks, pushBlocksWithHistory]
  );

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
        textColor: selectedTextColor ?? undefined,
      };
    }
    pushBlocksWithHistory(addBlockToNote(blocks, newBlock));
  };

  const handleStarterTextChange = (txt: string) => {
    setStarterDraft(txt);
    if (txt.length > 0 && blocks.length === 0) {
      const firstBlock: ParagraphBlock = {
        id: `blk-${Date.now()}`,
        type: 'paragraph',
        content: txt,
        format: { ...activeFormatting },
        textColor: selectedTextColor ?? undefined,
      };
      setStarterDraft('');
      pushBlocksWithHistory([firstBlock]);
    }
  };

  const handleApplyTextColor = (color: string | null) => {
    setSelectedTextColor(color);
    const sel = activeSelectionRef.current;

    if (sel) {
      const target = blocks.find((b) => b.id === sel.blockId);
      if (target && target.type === 'paragraph') {
        if (sel.end > sel.start) {
          const nextSpans = applyTextColorToRange(
            target.spans,
            sel.start,
            sel.end,
            color
          );
          pushBlocksWithHistory(
            updateBlockInNote(blocks, sel.blockId, (b) =>
              b.type === 'paragraph' ? { ...b, spans: nextSpans } : b
            )
          );
        } else {
          pushBlocksWithHistory(
            updateBlockInNote(blocks, sel.blockId, (b) =>
              b.type === 'paragraph'
                ? { ...b, textColor: color ?? undefined }
                : b
            )
          );
        }
      } else if (target && target.type === 'heading') {
        pushBlocksWithHistory(
          updateBlockInNote(blocks, sel.blockId, (b) =>
            b.type === 'heading'
              ? { ...b, textColor: color ?? undefined }
              : b
          )
        );
      }
    }
    setTextColorModalVisible(false);
  };

  const handlePickAndUploadImage = async () => {
    await singleFlight.run('upload-image', async () => {
    setUploadError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setUploadError('Izin galeri diperlukan untuk mengunggah gambar.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]) {
      return;
    }
    const asset = result.assets[0];
    const ext = asset.mimeType?.split('/')[1] || 'jpg';
    const fileName = asset.fileName || `Attachment_${Date.now()}.${ext}`;

    try {
      setSaveStatus('saving');
      let fileBody: Uint8Array | ArrayBuffer;
      if (asset.base64) {
        fileBody = decodeBase64ToUint8Array(asset.base64);
      } else {
        const response = await fetch(asset.uri);
        fileBody = await response.arrayBuffer();
      }

      const uploaded = await uploadNoteImageAttachment(
        userId,
        note.id,
        fileName,
        fileBody,
        asset.mimeType || 'image/jpeg'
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
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error
          ? `Gagal upload gambar ke cloud: ${err.message}`
          : 'Gagal mengunggah gambar ke Supabase Storage.'
      );
      setSaveStatus('saved');
    }
    });
  };

  const handleCycleBadgeColor = (rawLabel: string) => {
    const parsed = parseLabelBadge(rawLabel);
    const nextVariant = cycleBadgeVariant(parsed.variant);
    const nextEncoded = formatLabelBadge(parsed.name, nextVariant);
    const nextLabels = labels.map((item) =>
      item === rawLabel ? nextEncoded : item
    );
    setLabels(nextLabels);
    scheduleSaveAfterEdit({ labels: nextLabels });
  };

  const handleUpsertBadge = (name: string, variant: BadgeVariant) => {
    const res = upsertLimitedLabels(labels, name, variant, MAX_NOTE_LABELS);
    if (res.limitReached) {
      return;
    }
    setLabels(res.labels);
    scheduleSaveAfterEdit({ labels: res.labels });
  };

  const handleUndo = () => {
    if (!canUndo) {
      return;
    }
    const prevIdx = historyIndexRef.current - 1;
    const prevBlocks = historyRef.current[prevIdx];
    historyIndexRef.current = prevIdx;
    setHistoryIndex(prevIdx);
    setBlocks(prevBlocks);
    saveNoteHistory(noteRef.current.id, {
      entries: historyRef.current,
      index: prevIdx,
    });
    scheduleSaveAfterEdit({ blocks: prevBlocks });
  };

  const handleRedo = () => {
    if (!canRedo) {
      return;
    }
    const nextIdx = historyIndexRef.current + 1;
    const nextBlocks = historyRef.current[nextIdx];
    historyIndexRef.current = nextIdx;
    setHistoryIndex(nextIdx);
    setBlocks(nextBlocks);
    saveNoteHistory(noteRef.current.id, {
      entries: historyRef.current,
      index: nextIdx,
    });
    scheduleSaveAfterEdit({ blocks: nextBlocks });
  };

  const handleDragEnd = useCallback(
    ({ data }: { data: NoteBlock[] }) => pushBlocksWithHistory(data),
    [pushBlocksWithHistory]
  );

  const renderBlockItem = useCallback<SortableGridRenderItem<NoteBlock>>(
    ({ item: block }) => {
      let innerContent: React.ReactNode;

      if (block.type === 'lead') {
        innerContent = (
          <View
            style={[
              styles.leadCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.leadHeaderRow}>
              <FontAwesome5
                name="flag"
                size={12}
                color={theme.colors.primaryDeep}
                style={{ marginRight: 7 }}
              />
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
      } else if (block.type === 'callout') {
        innerContent = (
          <View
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
              <FontAwesome5
                name="lightbulb"
                size={14}
                color={theme.colors.primaryDeep}
              />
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
      } else if (block.type === 'checklist') {
        const progress = getChecklistProgress(block as ChecklistBlock, language);
        innerContent = (
          <View style={styles.checklistSection}>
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
                  onPress={() => handleToggleChecklistItem(block.id, item.id)}
                  style={[
                    styles.checklistBox,
                    {
                      backgroundColor: item.checked
                        ? mode === 'dark'
                          ? '#0284C7'
                          : theme.colors.primary
                        : 'transparent',
                      borderColor: item.checked
                        ? mode === 'dark'
                          ? '#38BDF8'
                          : theme.colors.primary
                        : theme.colors.textMuted,
                    },
                  ]}
                >
                  {item.checked ? (
                    <Feather name="check" size={12} color="#FFFFFF" />
                  ) : null}
                </Pressable>
                <TextInput
                  value={item.text}
                  placeholder={t.editor.checklistItemPlaceholder}
                  placeholderTextColor={theme.colors.textMuted}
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
                  fontFamily: FONT_FAMILIES.bold,
                  color: theme.colors.primaryDeep,
                }}
              >
                {t.editor.addChecklistItem}
              </Text>
            </Pressable>
          </View>
        );
      } else if (block.type === 'image') {
        const hasLoadError = Boolean(failedImages[block.id]);
        innerContent = (
          <View style={styles.imageSection}>
            <View style={styles.imageHeaderRow}>
              <Text
                style={[
                  styles.imageLabelText,
                  { color: theme.colors.textMuted },
                ]}
              >
                {block.label || 'Lampiran Gambar'}
              </Text>
              <Pressable
                onPress={() => setPreviewImageUrl(block.url)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Feather
                  name="external-link"
                  size={11}
                  color={theme.colors.primaryDeep}
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontFamily: FONT_FAMILIES.bold,
                    color: theme.colors.primaryDeep,
                  }}
                >
                  {t.editor.openFull}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => setPreviewImageUrl(block.url)}
              style={[
                styles.imageCard,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              {hasLoadError ? (
                <View style={styles.imageFallbackBox}>
                  <Text
                    style={{
                      color: theme.colors.danger,
                      fontSize: 12,
                      fontFamily: FONT_FAMILIES.bold,
                      marginBottom: 4,
                    }}
                  >
                    {t.editor.imageFailed}
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.textMuted,
                      fontSize: 11,
                      textAlign: 'center',
                    }}
                  >
                    {block.filename}
                  </Text>
                </View>
              ) : (
                <Image
                  source={{ uri: block.url }}
                  style={styles.attachmentImage}
                  resizeMode="cover"
                  onError={() =>
                    setFailedImages((prev) => ({
                      ...prev,
                      [block.id]: true,
                    }))
                  }
                />
              )}
              <View style={styles.imageFilenameOverlay}>
                <Feather
                  name="image"
                  size={11}
                  color="#FFFFFF"
                  style={{ marginRight: 5 }}
                />
                <Text style={styles.imageFilenameText}>{block.filename}</Text>
              </View>
            </Pressable>
          </View>
        );
      } else if (block.type === 'heading') {
        const hBlock = block as HeadingBlock;
        innerContent = (
          <TextInput
            value={hBlock.content}
            onSelectionChange={(e) => {
              activeSelectionRef.current = {
                blockId: block.id,
                ...e.nativeEvent.selection,
              };
            }}
            onChangeText={(txt) =>
              pushBlocksWithHistory(
                updateBlockInNote(blocks, block.id, (b) =>
                  b.type === 'heading' ? { ...b, content: txt } : b
                )
              )
            }
            placeholder={t.editor.headingPlaceholder}
            placeholderTextColor={theme.colors.textMuted}
            style={[
              styles.headingBlockInput,
              { color: hBlock.textColor || theme.colors.textPrimary },
            ]}
          />
        );
      } else {
        const pBlock = block as ParagraphBlock;
        const hasSpans =
          Array.isArray(pBlock.spans) && pBlock.spans.length > 0;
        const baseStyle = [
          styles.paragraphBlockInput,
          {
            color: pBlock.textColor || theme.colors.textSecondary,
            fontWeight: pBlock.format?.bold
              ? ('700' as const)
              : ('400' as const),
            fontStyle: pBlock.format?.italic
              ? ('italic' as const)
              : ('normal' as const),
            textDecorationLine: pBlock.format?.underline
              ? ('underline' as const)
              : ('none' as const),
          },
        ];

        if (hasSpans && pBlock.content.length > 0) {
          const segments = buildColoredTextSegments(
            pBlock.content,
            pBlock.spans
          );
          innerContent = (
            <TextInput
              onSelectionChange={(e) => {
                activeSelectionRef.current = {
                  blockId: block.id,
                  ...e.nativeEvent.selection,
                };
              }}
              onChangeText={(txt) =>
                pushBlocksWithHistory(
                  updateBlockInNote(blocks, block.id, (b) => {
                    if (b.type !== 'paragraph') return b;
                    return {
                      ...b,
                      content: txt,
                      spans: adjustSpansForTextEdit(b.spans, b.content, txt),
                    };
                  })
                )
              }
              placeholder={t.editor.paragraphPlaceholder}
              placeholderTextColor={theme.colors.textMuted}
              multiline
              style={baseStyle}
            >
              {segments.map((seg, segIdx) => (
                <Text
                  key={segIdx}
                  style={seg.color ? { color: seg.color } : undefined}
                >
                  {seg.text}
                </Text>
              ))}
            </TextInput>
          );
        } else {
          innerContent = (
            <TextInput
              value={pBlock.content}
              onSelectionChange={(e) => {
                activeSelectionRef.current = {
                  blockId: block.id,
                  ...e.nativeEvent.selection,
                };
              }}
              onChangeText={(txt) =>
                pushBlocksWithHistory(
                  updateBlockInNote(blocks, block.id, (b) =>
                    b.type === 'paragraph' ? { ...b, content: txt } : b
                  )
                )
              }
              placeholder={t.editor.paragraphPlaceholder}
              placeholderTextColor={theme.colors.textMuted}
              multiline
              style={baseStyle}
            />
          );
        }
      }

      return (
        <View style={styles.sortableSectionCard}>
          <View
            style={[
              styles.blockReorderHeader,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Sortable.Handle>
              <View style={styles.dragHandleArea}>
                <Feather
                  name="menu"
                  size={12}
                  color={theme.colors.primaryDeep}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.dragHandleIcon,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.editor.blockTypes[block.type] ||
                    BLOCK_TYPE_LABELS[block.type]}
                </Text>
              </View>
            </Sortable.Handle>

            <Pressable
              onPress={() =>
                pushBlocksWithHistory(removeBlockFromNote(blocks, block.id))
              }
              hitSlop={8}
              style={styles.removeBlockBtn}
            >
              <Feather name="x" size={14} color={theme.colors.textMuted} />
            </Pressable>
          </View>

          {innerContent}
        </View>
      );
    },
    [
      blocks,
      failedImages,
      handleAddChecklistItem,
      handleToggleChecklistItem,
      language,
      pushBlocksWithHistory,
      t.editor.addChecklistItem,
      t.editor.blockTypes,
      t.editor.checklistItemPlaceholder,
      t.editor.headingPlaceholder,
      t.editor.imageFailed,
      t.editor.openFull,
      t.editor.paragraphPlaceholder,
      theme.colors,
    ]
  );

  const editorCanvasBg = resolveNoteCardBackground(colorTint, mode);
  const editedTimeStr = new Date(note.updated_at).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View style={[styles.container, { backgroundColor: editorCanvasBg }]}>
      <NoteBackgroundPattern colorTint={colorTint} />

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
        <ScalePressable onPress={handleBackPress} style={styles.backBtn}>
          <Feather name="chevron-left" size={24} color={theme.colors.textPrimary} />
        </ScalePressable>
        <Text style={[styles.topBarTitle, { color: theme.colors.textPrimary }]}>
          {t.editor.title}
        </Text>
        <ScalePressable
          disabled={singleFlight.isPending('move-to-trash')}
          onPress={() =>
            void singleFlight.run('move-to-trash', () => onMoveToTrash(note.id))
          }
          style={[
            styles.deleteTopBtn,
            { opacity: singleFlight.isPending('move-to-trash') ? 0.5 : 1 },
          ]}
        >
          <Feather name="trash-2" size={18} color={theme.colors.danger} />
        </ScalePressable>
      </View>

      {/* Floating Horizontal Meta Slider: Autosave + Undo / Redo / Pin / Theme / Upload Notion */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.metaBarScroll}
        contentContainerStyle={styles.metaBar}
      >
        <View
          style={[
            styles.autosavePill,
            {
              backgroundColor:
                saveStatus !== 'saving' && isPendingUpload
                  ? offlinePillBg
                  : theme.colors.calloutBackground,
            },
          ]}
        >
          <View
            style={[
              styles.autosaveDot,
              {
                backgroundColor:
                  saveStatus === 'saving' || isPendingUpload
                    ? '#F59E0B'
                    : theme.colors.primary,
              },
            ]}
          />
          {saveStatus !== 'saving' && isPendingUpload ? (
            <Feather name="cloud-off" size={11} color={offlinePillText} />
          ) : (
            <FontAwesome5
              name="cloud"
              size={11}
              color={theme.colors.primaryDeep}
            />
          )}
          <Text
            style={[
              styles.autosaveText,
              {
                color:
                  saveStatus !== 'saving' && isPendingUpload
                    ? offlinePillText
                    : theme.colors.primaryDeep,
              },
            ]}
          >
            {saveStatus === 'saving'
              ? t.editor.saving
              : isPendingUpload
                ? t.editor.savedOfflinePending
                : t.editor.saved}
          </Text>
        </View>

        <View style={styles.quickActionsRow}>
          <ScalePressable
            onPress={handleUndo}
            disabled={!canUndo}
            style={[
              styles.quickActionBtn,
              {
                backgroundColor: theme.colors.surfaceMuted,
                opacity: canUndo ? 1 : 0.35,
              },
            ]}
          >
            <Feather
              name="rotate-ccw"
              size={14}
              color={
                canUndo ? theme.colors.textPrimary : theme.colors.textMuted
              }
            />
          </ScalePressable>

          <ScalePressable
            onPress={handleRedo}
            disabled={!canRedo}
            style={[
              styles.quickActionBtn,
              {
                backgroundColor: theme.colors.surfaceMuted,
                opacity: canRedo ? 1 : 0.35,
              },
            ]}
          >
            <Feather
              name="rotate-cw"
              size={14}
              color={
                canRedo ? theme.colors.textPrimary : theme.colors.textMuted
              }
            />
          </ScalePressable>

          <ScalePressable
            onPress={() => {
              const nextPinned = !isPinned;
              setIsPinned(nextPinned);
              scheduleSaveAfterEdit({ isPinned: nextPinned });
            }}
            style={[
              styles.quickActionBtn,
              {
                backgroundColor: isPinned
                  ? theme.colors.primaryHighlight
                  : theme.colors.surfaceMuted,
              },
            ]}
          >
            <FontAwesome5
              name="thumbtack"
              size={13}
              color={
                isPinned
                  ? theme.colors.primaryDeep
                  : theme.colors.textSecondary
              }
            />
          </ScalePressable>

          <ScalePressable
            onPress={() => setTintPickerVisible(true)}
            style={[
              styles.quickActionBtn,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <FontAwesome5
              name="palette"
              size={13}
              color={theme.colors.textSecondary}
            />
          </ScalePressable>

          {notionConnected && onUploadToNotion ? (
            <ScalePressable
              disabled={uploadingNotion || singleFlight.isPending('upload-notion')}
              onPress={() => {
                if (!isOnline || forcedOffline) {
                  setNotionUploadNotice({
                    text: t.editor.uploadNotionOffline,
                    isError: true,
                  });
                  return;
                }
                if (notionLink) {
                  void executeNotionUploadOrSync();
                  return;
                }
                if (connectedNotionAccounts.length > 0) {
                  openUploadPickerModal();
                  return;
                }
                void executeNotionUploadOrSync();
              }}
              style={[
                styles.notionUploadPillBtn,
                {
                  backgroundColor: theme.colors.primaryHighlight,
                  borderColor: theme.colors.primary,
                  opacity: uploadingNotion ? 0.65 : 1,
                },
              ]}
            >
              {uploadingNotion ? (
                <ActivityIndicator
                  size={12}
                  color={theme.colors.primaryDeep}
                />
              ) : (
                <Feather
                  name={notionLink ? 'refresh-cw' : 'upload-cloud'}
                  size={13}
                  color={theme.colors.primaryDeep}
                />
              )}
              <Text
                style={[
                  styles.notionUploadPillText,
                  { color: theme.colors.primaryDeep },
                ]}
              >
                {uploadingNotion
                  ? notionLink
                    ? t.editor.syncingNotionBtn
                    : t.editor.uploadingNotionBtn
                  : notionLink
                    ? t.editor.syncNotionBtn
                    : t.editor.uploadNotionBtn}
              </Text>
            </ScalePressable>
          ) : null}
        </View>
      </ScrollView>

      {notionUploadNotice ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(180)}
          style={[
            styles.notionNoticeBanner,
            {
              backgroundColor: notionUploadNotice.isError
                ? theme.colors.dangerSurface
                : theme.colors.calloutBackground,
              borderColor: notionUploadNotice.isError
                ? theme.colors.danger
                : theme.colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.notionNoticeText,
              {
                color: notionUploadNotice.isError
                  ? theme.colors.danger
                  : theme.colors.primaryDeep,
              },
            ]}
          >
            {notionUploadNotice.text}
          </Text>
          <Pressable
            hitSlop={6}
            onPress={() => setNotionUploadNotice(null)}
          >
            <Feather
              name="x"
              size={14}
              color={
                notionUploadNotice.isError
                  ? theme.colors.danger
                  : theme.colors.primaryDeep
              }
            />
          </Pressable>
        </Animated.View>
      ) : null}

      {/* Context Chips & Word Count Row */}
      <View style={styles.contextChipsRow}>
        <View style={styles.leftChipsWrap}>
          {labels.map((lbl) => {
            const parsed = parseLabelBadge(lbl);
            const badgeStyle = resolveBadgeColors(parsed.variant, mode);
            return (
              <Pressable
                key={lbl}
                onPress={() => handleCycleBadgeColor(lbl)}
                style={[
                  styles.activeCategoryChip,
                  {
                    backgroundColor: badgeStyle.background,
                    borderColor: badgeStyle.border,
                    borderWidth: 1,
                  },
                ]}
              >
                <FontAwesome5 name="tag" size={10} color={badgeStyle.text} />
                <Text
                  style={[
                    styles.activeCategoryText,
                    { color: badgeStyle.text },
                  ]}
                >
                  {translateCategoryName(parsed.name, language)}
                </Text>
                <Pressable
                  onPress={() => {
                    const nextLabels = labels.filter((item) => item !== lbl);
                    setLabels(nextLabels);
                    scheduleSaveAfterEdit({ labels: nextLabels });
                  }}
                  hitSlop={6}
                >
                  <Feather name="x" size={11} color={badgeStyle.text} />
                </Pressable>
              </Pressable>
            );
          })}

          {labels.length < MAX_NOTE_LABELS ? (
            <Pressable
              onPress={() => setLabelModalVisible(true)}
              style={[
                styles.addLabelBtn,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <Feather
                name="plus"
                size={11}
                color={theme.colors.textSecondary}
                style={{ marginRight: 3 }}
              />
              <Text
                style={[
                  styles.addLabelBtnText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {t.editor.labelBtn}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={[styles.timestampMeta, { color: theme.colors.textMuted }]}>
          {t.editor.editedAt} {editedTimeStr} • {wordCount} {t.editor.words}
        </Text>
      </View>

      {uploadError ? (
        <View
          style={[
            styles.uploadErrorBanner,
            { backgroundColor: theme.colors.dangerSurface },
          ]}
        >
          <Feather
            name="alert-triangle"
            size={13}
            color={theme.colors.danger}
            style={{ marginRight: 6 }}
          />
          <Text style={[styles.uploadErrorText, { color: theme.colors.danger }]}>
            {uploadError}
          </Text>
          <Pressable onPress={() => setUploadError(null)}>
            <Feather name="x" size={14} color={theme.colors.danger} />
          </Pressable>
        </View>
      ) : null}

      {/* Main Scrollable Canvas */}
      <Animated.ScrollView
        ref={scrollableRef}
        contentContainerStyle={styles.canvasScroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* Note Title */}
        <TextInput
          value={title}
          onChangeText={(txt) => {
            setTitle(txt);
            scheduleSaveAfterEdit({ title: txt });
          }}
          placeholder={t.editor.titlePlaceholder}
          placeholderTextColor={theme.colors.textMuted}
          multiline
          style={[styles.noteTitleInput, { color: theme.colors.textPrimary }]}
        />

        {blocks.length === 0 ? (
          <TextInput
            value={starterDraft}
            onChangeText={handleStarterTextChange}
            placeholder={t.editor.paragraphPlaceholder}
            placeholderTextColor={theme.colors.textMuted}
            multiline
            style={[
              styles.paragraphBlockInput,
              { color: theme.colors.textSecondary, minHeight: 160 },
            ]}
          />
        ) : (
          <Sortable.Grid
            columns={1}
            data={blocks}
            keyExtractor={keyExtractor}
            customHandle
            dragActivationDelay={140}
            enableActiveItemSnap={false}
            reorderTriggerOrigin="touch"
            activeItemScale={1.02}
            inactiveItemOpacity={0.7}
            activeItemShadowOpacity={0.2}
            showDropIndicator
            dropIndicatorStyle={{
              backgroundColor: 'rgba(14, 165, 233, 0.12)',
              borderColor: theme.colors.primary,
              borderRadius: 16,
              borderStyle: 'dashed',
              borderWidth: 2,
              flex: 1,
            }}
            scrollableRef={scrollableRef}
            rowGap={10}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            renderItem={renderBlockItem}
          />
        )}
      </Animated.ScrollView>

      {/* Bottom Drag Hint Toast (shown up to 3 times total) */}
      {showDragToast ? (
        <Animated.View
          entering={FadeInUp.duration(200)}
          exiting={FadeOutDown.duration(180)}
          style={[
            styles.dragToastPill,
            { backgroundColor: theme.colors.textPrimary },
          ]}
        >
          <Feather name="move" size={13} color="#FFFFFF" />
          <Text style={styles.dragToastText}>{t.editor.dragToast}</Text>
        </Animated.View>
      ) : null}

      {/* Sticky Bottom Formatting Toolbar */}
      <View
        style={[
          styles.bottomToolbar,
          {
            backgroundColor: theme.colors.surface,
            borderTopColor: theme.colors.border,
          },
        ]}
      >
        <ScalePressable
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
              {
                fontFamily: FONT_FAMILIES.extrabold,
                color: theme.colors.textPrimary,
              },
            ]}
          >
            B
          </Text>
        </ScalePressable>

        <ScalePressable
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
              {
                fontFamily: FONT_FAMILIES.italic,
                color: theme.colors.textPrimary,
              },
            ]}
          >
            I
          </Text>
        </ScalePressable>

        <ScalePressable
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
        </ScalePressable>

        {/* MS Word-style Text Color Button */}
        <ScalePressable
          onPress={() => setTextColorModalVisible(true)}
          style={styles.toolbarBtn}
        >
          <Text
            style={[
              styles.toolbarBtnText,
              {
                fontFamily: FONT_FAMILIES.extrabold,
                color: theme.colors.textPrimary,
              },
            ]}
          >
            A
          </Text>
          <View
            style={[
              styles.textColorIndicatorBar,
              {
                backgroundColor:
                  selectedTextColor || theme.colors.primary,
              },
            ]}
          />
        </ScalePressable>

        <ScalePressable
          onPress={() => handleAddBlock('checklist')}
          style={[
            styles.toolbarBtn,
            { backgroundColor: theme.colors.primaryHighlight },
          ]}
        >
          <Feather
            name="check-square"
            size={16}
            color={theme.colors.primaryDeep}
          />
        </ScalePressable>

        <ScalePressable
          onPress={() => handleAddBlock('callout')}
          style={styles.toolbarBtn}
        >
          <FontAwesome5
            name="lightbulb"
            size={15}
            color={theme.colors.textPrimary}
          />
        </ScalePressable>

        <ScalePressable
          onPress={() => handleAddBlock('lead')}
          style={styles.toolbarBtn}
        >
          <FontAwesome5
            name="flag"
            size={13}
            color={theme.colors.textPrimary}
          />
        </ScalePressable>

        <ScalePressable
          onPress={() => handleAddBlock('paragraph')}
          style={styles.toolbarBtn}
        >
          <Feather name="align-left" size={16} color={theme.colors.textPrimary} />
        </ScalePressable>

        <ScalePressable
          disabled={singleFlight.isPending('upload-image')}
          onPress={handlePickAndUploadImage}
          style={[
            styles.toolbarBtn,
            { opacity: singleFlight.isPending('upload-image') ? 0.55 : 1 },
          ]}
        >
          {singleFlight.isPending('upload-image') ? (
            <ActivityIndicator size="small" color={theme.colors.primaryDeep} />
          ) : (
            <Feather name="image" size={16} color={theme.colors.textPrimary} />
          )}
        </ScalePressable>
      </View>

      {/* Fullscreen Image Preview Modal */}
      <Modal
        visible={Boolean(previewImageUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImageUrl(null)}
      >
        <DismissibleModalBackdrop
          onDismiss={() => setPreviewImageUrl(null)}
          style={styles.fullscreenModalBackdrop}
        >
          <Pressable
            onPress={() => setPreviewImageUrl(null)}
            style={styles.fullscreenCloseBtn}
          >
            <Feather name="x" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text
              style={{
                color: '#FFFFFF',
                fontFamily: FONT_FAMILIES.extrabold,
                fontSize: 13,
              }}
            >
              {t.common.close}
            </Text>
          </Pressable>
          {previewImageUrl ? (
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.fullscreenImage}
              resizeMode="contain"
            />
          ) : null}
        </DismissibleModalBackdrop>
      </Modal>

      {/* Text Color Picker Modal (MS Word-style selection coloring) */}
      <Modal
        visible={textColorModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTextColorModalVisible(false)}
      >
        <DismissibleModalBackdrop
          onDismiss={() => setTextColorModalVisible(false)}
          style={styles.modalBackdrop}
        >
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
              {t.editor.textColorTitle}
            </Text>
            <Text
              style={[
                styles.modalSubLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t.editor.textColorHint}
            </Text>
            <View style={styles.tintGrid}>
              {TEXT_COLOR_OPTIONS.map((opt) => (
                <ScalePressable
                  key={opt.label}
                  onPress={() => handleApplyTextColor(opt.color)}
                  style={[
                    styles.textColorOption,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      borderColor:
                        selectedTextColor === opt.color
                          ? theme.colors.primary
                          : theme.colors.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.colorSwatchCircle,
                      {
                        backgroundColor:
                          opt.color ?? theme.colors.textPrimary,
                      },
                    ]}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontFamily: FONT_FAMILIES.bold,
                      color: theme.colors.textPrimary,
                    }}
                  >
                    {opt.label}
                  </Text>
                </ScalePressable>
              ))}
            </View>
          </View>
        </DismissibleModalBackdrop>
      </Modal>

      {/* Background Color Tint + Mosaic & Texture Picker Modal */}
      <Modal
        visible={tintPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTintPickerVisible(false)}
      >
        <DismissibleModalBackdrop
          onDismiss={() => setTintPickerVisible(false)}
          style={styles.modalBackdrop}
        >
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
              {t.editor.tintModalTitle}
            </Text>

            <Text
              style={[
                styles.modalSubLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t.editor.solidColorsTab}
            </Text>
            <View style={[styles.tintGrid, { marginBottom: 14 }]}>
              {NOTE_COLOR_TINTS.map((tint) => (
                <ScalePressable
                  key={tint.hex}
                  onPress={() => {
                    setColorTint(tint.hex);
                    scheduleSaveAfterEdit({ colorTint: tint.hex });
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
                      fontFamily: FONT_FAMILIES.bold,
                      color: theme.colors.textPrimary,
                    }}
                  >
                    {tint.label}
                  </Text>
                </ScalePressable>
              ))}
            </View>

            <Text
              style={[
                styles.modalSubLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t.editor.mosaicTextureTab}
            </Text>
            <View style={styles.tintGrid}>
              {NOTE_PATTERNS.map((pat) => (
                <ScalePressable
                  key={pat.id}
                  onPress={() => {
                    setColorTint(pat.value);
                    scheduleSaveAfterEdit({ colorTint: pat.value });
                    setTintPickerVisible(false);
                  }}
                  style={[
                    styles.tintOption,
                    {
                      backgroundColor:
                        mode === 'dark' ? pat.baseDark : pat.baseLight,
                      borderColor:
                        colorTint === pat.value
                          ? theme.colors.primary
                          : theme.colors.border,
                      overflow: 'hidden',
                    },
                  ]}
                >
                  <NoteBackgroundPattern colorTint={pat.value} compact />
                  <Text
                    style={{
                      fontSize: 11,
                      fontFamily: FONT_FAMILIES.bold,
                      color: theme.colors.textPrimary,
                    }}
                  >
                    {pat.label}
                  </Text>
                </ScalePressable>
              ))}
            </View>
          </View>
        </DismissibleModalBackdrop>
      </Modal>

      {/* Add Label / Category Modal with Bootstrap Badge Color Switcher */}
      <Modal
        visible={labelModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLabelModalVisible(false)}
      >
        <DismissibleModalBackdrop
          onDismiss={() => setLabelModalVisible(false)}
          style={styles.modalBackdrop}
        >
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
              {t.editor.labelModalTitle} ({labels.length}/{MAX_NOTE_LABELS})
            </Text>
            <Text
              style={[
                styles.modalSubLabel,
                { color: theme.colors.textMuted, marginTop: -4 },
              ]}
            >
              {t.editor.labelLimitHint}
            </Text>

            <Text
              style={[
                styles.modalSubLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t.editor.pickBadgeColor}
            </Text>
            <View style={styles.variantPickerRow}>
              {BADGE_VARIANT_ORDER.map((variant) => {
                const palette = resolveBadgeColors(variant, mode);
                const selected = selectedBadgeVariant === variant;
                return (
                  <Pressable
                    key={variant}
                    onPress={() => setSelectedBadgeVariant(variant)}
                    style={[
                      styles.variantOptionChip,
                      {
                        backgroundColor: palette.background,
                        borderColor: selected
                          ? theme.colors.textPrimary
                          : palette.border,
                        borderWidth: selected ? 2 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontFamily: FONT_FAMILIES.bold,
                        color: palette.text,
                      }}
                    >
                      {BADGE_PALETTES[variant].label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text
              style={[
                styles.modalSubLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t.editor.pickQuickCategory}
            </Text>
            <View style={styles.presetCategoryRow}>
              {categories.map((cat) => {
                const palette = resolveBadgeColors(selectedBadgeVariant, mode);
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      setCategoryId(cat.id);
                      scheduleSaveAfterEdit({ categoryId: cat.id });
                      handleUpsertBadge(cat.name, selectedBadgeVariant);
                      setLabelModalVisible(false);
                    }}
                    style={[
                      styles.presetCatChip,
                      {
                        backgroundColor: palette.background,
                        borderColor: palette.border,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontFamily: FONT_FAMILIES.bold,
                        color: palette.text,
                      }}
                    >
                      {translateCategoryName(cat.name, language)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={newLabelInput}
              onChangeText={setNewLabelInput}
              placeholder={t.editor.newLabelPlaceholder}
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
                <Text
                  style={{
                    color: theme.colors.textSecondary,
                    fontFamily: FONT_FAMILIES.semibold,
                  }}
                >
                  {t.common.close}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  handleUpsertBadge(newLabelInput, selectedBadgeVariant);
                  setNewLabelInput('');
                  setLabelModalVisible(false);
                }}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text
                  style={{ color: '#FFFFFF', fontFamily: FONT_FAMILIES.bold }}
                >
                  {t.common.add}
                </Text>
              </Pressable>
            </View>
          </View>
        </DismissibleModalBackdrop>
      </Modal>

      {/* Notion Upload Destination & Workspace Modal (First Upload Only) */}
      <Modal
        visible={uploadPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setUploadPickerVisible(false)}
      >
        <DismissibleModalBackdrop
          onDismiss={() => setUploadPickerVisible(false)}
          style={styles.modalBackdrop}
        >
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
              {t.editor.uploadNotionPickerTitle}
            </Text>
            <Text
              style={[
                styles.notionPickerDesc,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t.editor.uploadNotionPickerDesc}
            </Text>

            <View style={styles.notionPickerForm}>
              <SelectDropdown
                label={t.editor.uploadNotionWorkspaceLabel}
                placeholder={t.editor.uploadNotionWorkspaceLabel}
                value={activeModalAccount?.accountId ?? null}
                disabled={
                  connectedNotionAccounts.length <= 1 || uploadingNotion
                }
                searchable={false}
                options={connectedNotionAccounts.map((acct) => ({
                  value: acct.accountId,
                  label: acct.workspaceName || 'Notion Workspace',
                  badge:
                    acct.accountId === notionConnection?.activeAccountId
                      ? t.profile.notionActiveUploadBadge
                      : undefined,
                  icon: 'layers',
                }))}
                onChange={(nextAccountId) => {
                  setSelectedUploadAccountId(nextAccountId);
                  const nextAcct = connectedNotionAccounts.find(
                    (a) => a.accountId === nextAccountId
                  );
                  setSelectedUploadTargetId(nextAcct?.selectedTargetId ?? null);
                }}
              />

              <SelectDropdown
                key={activeModalAccount?.accountId ?? 'no-workspace'}
                label={t.editor.uploadNotionTargetLabel}
                placeholder={t.profile.notionSelectTargetPlaceholder}
                value={selectedUploadTargetId}
                disabled={uploadingNotion || !activeModalAccount}
                highlightUnset={!selectedUploadTargetId}
                searchPlaceholder={t.profile.notionSearchTargetPlaceholder}
                emptyText={t.profile.notionNoTargets}
                options={(activeModalAccount?.targets ?? []).map((target) => ({
                  value: target.id,
                  label: target.title,
                  badge: target.objectType === 'database' ? 'DB' : 'Page',
                  icon:
                    target.objectType === 'database' ? 'database' : 'file-text',
                }))}
                onChange={(targetId) => setSelectedUploadTargetId(targetId)}
              />

              {activeModalAccount && activeModalAccount.targets.length === 0 ? (
                <Text
                  style={[styles.notionPickerWarnHint, { color: '#D97706' }]}
                >
                  {t.profile.notionNoTargets}
                </Text>
              ) : !selectedUploadTargetId ? (
                <Text
                  style={[styles.notionPickerWarnHint, { color: '#D97706' }]}
                >
                  {t.editor.uploadNotionSelectTargetRequired}
                </Text>
              ) : null}
            </View>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setUploadPickerVisible(false)}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.textSecondary,
                    fontFamily: FONT_FAMILIES.semibold,
                  }}
                >
                  {t.common.cancel}
                </Text>
              </Pressable>
              <Pressable
                disabled={
                  !activeModalAccount ||
                  !selectedUploadTargetId ||
                  uploadingNotion
                }
                onPress={() => {
                  if (!activeModalAccount || !selectedUploadTargetId) return;
                  setUploadPickerVisible(false);
                  void executeNotionUploadOrSync({
                    accountId: activeModalAccount.accountId,
                    targetId: selectedUploadTargetId,
                  });
                }}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    opacity:
                      !activeModalAccount ||
                      !selectedUploadTargetId ||
                      uploadingNotion
                        ? 0.45
                        : 1,
                  },
                ]}
              >
                <Text
                  style={{
                    color: '#FFFFFF',
                    fontFamily: FONT_FAMILIES.bold,
                  }}
                >
                  {t.editor.uploadNotionConfirmBtn}
                </Text>
              </Pressable>
            </View>
          </View>
        </DismissibleModalBackdrop>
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
    padding: 4,
  },
  topBarTitle: {
    fontSize: 16,
    fontFamily: FONT_FAMILIES.bold,
  },
  deleteTopBtn: {
    padding: 6,
  },
  metaBarScroll: {
    flexGrow: 0,
  },
  metaBar: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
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
    fontFamily: FONT_FAMILIES.bold,
  },
  quickActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notionUploadPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
  },
  notionUploadPillText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  notionNoticeText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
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
    flex: 1,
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
    fontFamily: FONT_FAMILIES.bold,
  },
  addLabelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  addLabelBtnText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.semibold,
  },
  timestampMeta: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.regular,
    marginLeft: 8,
  },
  uploadErrorBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  uploadErrorText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.semibold,
    flex: 1,
    marginRight: 8,
  },
  canvasScroll: {
    paddingHorizontal: 16,
    paddingBottom: 110,
  },
  sortableSectionCard: {
    width: '100%',
  },
  noteTitleInput: {
    fontSize: 22,
    fontFamily: FONT_FAMILIES.extrabold,
    marginVertical: 10,
    lineHeight: 28,
  },
  blockReorderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 8,
  },
  dragHandleArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  dragHandleIcon: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  removeBlockBtn: {
    padding: 6,
  },
  leadCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  leadHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  leadTitleInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
  },
  leadBodyInput: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 20,
  },
  calloutCard: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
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
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 4,
  },
  calloutBodyInput: {
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.italic,
    lineHeight: 18,
  },
  checklistSection: {
    marginBottom: 14,
  },
  checklistHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  checklistSectionTitle: {
    fontSize: 15,
    fontFamily: FONT_FAMILIES.bold,
  },
  checklistProgressText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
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
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checklistItemInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
  },
  addChecklistItemBtn: {
    paddingVertical: 6,
  },
  imageSection: {
    marginBottom: 14,
  },
  imageHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  imageLabelText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.semibold,
  },
  imageCard: {
    borderRadius: 16,
    overflow: 'hidden',
    width: '100%',
    height: 180,
  },
  attachmentImage: {
    width: '100%',
    height: '100%',
  },
  imageFallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  imageFilenameOverlay: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  imageFilenameText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: FONT_FAMILIES.semibold,
  },
  headingBlockInput: {
    fontSize: 15,
    fontFamily: FONT_FAMILIES.bold,
    marginTop: 6,
    marginBottom: 4,
  },
  paragraphBlockInput: {
    fontSize: 13.5,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 21,
    marginBottom: 10,
  },
  dragToastPill: {
    position: 'absolute',
    bottom: 66,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9999,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  dragToastText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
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
  textColorIndicatorBar: {
    width: 14,
    height: 3,
    borderRadius: 1.5,
    marginTop: 1,
  },
  fullscreenModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  fullscreenCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9999,
    zIndex: 10,
  },
  fullscreenImage: {
    width: '100%',
    height: '80%',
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
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 12,
  },
  modalSubLabel: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 8,
  },
  variantPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  variantOptionChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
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
    justifyContent: 'center',
  },
  textColorOption: {
    width: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  colorSwatchCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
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
    fontFamily: FONT_FAMILIES.regular,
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
  notionPickerDesc: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 17,
    marginBottom: 12,
  },
  notionPickerForm: {
    gap: 12,
    marginBottom: 16,
  },
  notionPickerWarnHint: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.medium,
    lineHeight: 16,
  },
});
