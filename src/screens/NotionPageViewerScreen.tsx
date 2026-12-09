import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { DismissibleModalBackdrop } from '../components/DismissibleModalBackdrop';
import { NotionLogo } from '../components/NotionLogo';
import { ScalePressable } from '../components/ScalePressable';
import { SkeletonBox } from '../components/SkeletonLoader';
import { useLanguage } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { useTheme } from '../context/ThemeContext';
import {
  formatRelativeTime,
  nextPageCount,
  paginateItems,
} from '../services/notesService';
import {
  NotionAppendBlockType,
  NotionPageDocument,
  NotionRenderedBlock,
  NotionRichTextSegment,
  NotionWorkspaceTarget,
  appendNotionBlock,
  deleteNotionBlock,
  fetchMoreNotionPageBlocks,
  fetchNotionPageDocument,
  isNotionBlockEditable,
  loadCachedNotionPageDocument,
  toggleNotionTodoBlock,
  updateNotionBlockText,
  updateNotionPageTitle,
} from '../services/notionService';
import { FONT_FAMILIES } from '../theme/theme';
import { useSingleFlight } from '../utils/actionGuard';

interface NotionPageViewerScreenProps {
  userId: string;
  page: NotionWorkspaceTarget;
  workspaceName?: string | null;
  onBack: () => void;
  onImportAsNote?: (doc: NotionPageDocument) => Promise<void>;
  onPageUpdated?: () => void;
}

const NOTION_TEXT_COLORS_LIGHT: Record<string, string> = {
  gray: '#64748B',
  brown: '#92400E',
  orange: '#EA580C',
  yellow: '#CA8A04',
  green: '#16A34A',
  blue: '#2563EB',
  purple: '#9333EA',
  pink: '#DB2777',
  red: '#DC2626',
};

const NOTION_TEXT_COLORS_DARK: Record<string, string> = {
  gray: '#94A3B8',
  brown: '#F59E0B',
  orange: '#FB923C',
  yellow: '#FACC15',
  green: '#4ADE80',
  blue: '#60A5FA',
  purple: '#C084FC',
  pink: '#F472B6',
  red: '#F87171',
};

function resolveNotionColor(
  colorName: string | undefined,
  mode: 'light' | 'dark',
  fallback: string
): string {
  if (!colorName) return fallback;
  const clean = colorName.replace(/_background$/, '');
  const palette =
    mode === 'dark' ? NOTION_TEXT_COLORS_DARK : NOTION_TEXT_COLORS_LIGHT;
  return palette[clean] ?? fallback;
}

export const NotionPageViewerScreen: React.FC<NotionPageViewerScreenProps> = ({
  userId,
  page,
  workspaceName,
  onBack,
  onImportAsNote,
  onPageUpdated,
}) => {
  const { theme, mode } = useTheme();
  const { language, t } = useLanguage();
  const { isOnline, forcedOffline } = useNetwork();
  const singleFlight = useSingleFlight(450);

  const [documentData, setDocumentData] = useState<NotionPageDocument | null>(
    null
  );
  const [visibleBlockCount, setVisibleBlockCount] = useState<number>(20);
  const [loadingMoreBlocks, setLoadingMoreBlocks] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);
  const [importing, setImporting] = useState<boolean>(false);
  const [isCachedSnapshot, setIsCachedSnapshot] = useState<boolean>(false);
  const [failedImageBlocks, setFailedImageBlocks] = useState<
    Record<string, boolean>
  >({});

  // Live edit state
  const [editingTitleVisible, setEditingTitleVisible] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);

  const [editingBlock, setEditingBlock] = useState<NotionRenderedBlock | null>(
    null
  );
  const [blockDraft, setBlockDraft] = useState('');
  const [savingBlock, setSavingBlock] = useState(false);

  const [appendType, setAppendType] =
    useState<NotionAppendBlockType>('paragraph');
  const [appendDraft, setAppendDraft] = useState('');
  const [appendingBlock, setAppendingBlock] = useState(false);

  const loadDocument = useCallback(
    async (forceNetwork = false) => {
      if (forceNetwork) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const cached = await loadCachedNotionPageDocument(userId, page.id);
        if (cached) {
          setDocumentData(cached);
          setIsCachedSnapshot(true);
          if (!forceNetwork) {
            setLoading(false);
          }
        }

        if (!isOnline || forcedOffline) {
          if (!cached) {
            setErrorMessage(t.home.notionOfflineNoCache);
          }
          return;
        }

        const fresh = await fetchNotionPageDocument(userId, page.id, page);
        setDocumentData(fresh);
        setIsCachedSnapshot(false);
      } catch (err: unknown) {
        if (!documentData) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Failed to load Notion page.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [forcedOffline, isOnline, page, t.home.notionOfflineNoCache, userId]
  );

  useEffect(() => {
    void loadDocument(false);
    // Load once per opened Notion page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.id, userId]);

  useEffect(() => {
    setVisibleBlockCount(20);
  }, [page.id]);

  const paginatedBlocks = useMemo(
    () => paginateItems(documentData?.blocks ?? [], visibleBlockCount),
    [documentData?.blocks, visibleBlockCount]
  );

  const hasMoreNotionOrBufferedBlocks = Boolean(
    paginatedBlocks.hasMore ||
      (documentData?.hasMoreBlocks &&
        documentData.nextCursor &&
        isOnline &&
        !forcedOffline)
  );

  const handleLoadMoreBlocks = useCallback(async () => {
    if (!documentData || loadingMoreBlocks) return;
    if (paginatedBlocks.hasMore) {
      setVisibleBlockCount((curr) =>
        nextPageCount(curr, documentData.blocks.length, 20)
      );
      return;
    }
    if (
      !documentData.hasMoreBlocks ||
      !documentData.nextCursor ||
      !isOnline ||
      forcedOffline
    ) {
      return;
    }
    const cursor = documentData.nextCursor;
    await singleFlight.run(`load-more-${page.id}-${cursor}`, async () => {
      setLoadingMoreBlocks(true);
      try {
        const updated = await fetchMoreNotionPageBlocks(
          userId,
          page.id,
          cursor
        );
        if (updated) {
          setDocumentData(updated);
          setVisibleBlockCount((curr) =>
            nextPageCount(curr, updated.blocks.length, 20)
          );
        }
      } catch {
        // Keep current visible blocks if incremental fetch fails
      } finally {
        setLoadingMoreBlocks(false);
      }
    });
  }, [
    documentData,
    forcedOffline,
    isOnline,
    loadingMoreBlocks,
    page.id,
    paginatedBlocks.hasMore,
    singleFlight,
    userId,
  ]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 96) {
      void handleLoadMoreBlocks();
    }
  };

  const handleOpenExternal = () => {
    const targetUrl = documentData?.url || page.url;
    if (!targetUrl) return;
    void Linking.openURL(targetUrl);
  };

  const handleImport = async () => {
    if (!documentData || !onImportAsNote || importing) return;
    await singleFlight.run('import-note', async () => {
      setImporting(true);
      try {
        await onImportAsNote(documentData);
      } finally {
        setImporting(false);
      }
    });
  };

  const canWriteNotion = isOnline && !forcedOffline;

  const ensureOnlineWrite = (): boolean => {
    if (!canWriteNotion) {
      setStatusNotice({
        text: t.home.notionOfflineEditNotice,
        isError: true,
      });
      return false;
    }
    return true;
  };

  const handleToggleTodo = async (block: NotionRenderedBlock) => {
    if (!documentData || !ensureOnlineWrite()) return;
    await singleFlight.run(`todo-${block.id}`, async () => {
      const nextChecked = !block.checked;
      const prevBlocks = documentData.blocks;
      setDocumentData({
        ...documentData,
        blocks: prevBlocks.map((b) =>
          b.id === block.id ? { ...b, checked: nextChecked } : b
        ),
      });
      setStatusNotice(null);
      try {
        const updated = await toggleNotionTodoBlock(
          userId,
          page.id,
          block,
          nextChecked
        );
        setDocumentData((curr) =>
          curr
            ? {
                ...curr,
                blocks: curr.blocks.map((b) =>
                  b.id === block.id ? updated : b
                ),
              }
            : curr
        );
      } catch (err: unknown) {
        setDocumentData((curr) => (curr ? { ...curr, blocks: prevBlocks } : curr));
        setStatusNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Failed to update Notion to-do item.',
          isError: true,
        });
      }
    }, 250);
  };

  const handleOpenEditTitle = () => {
    if (!ensureOnlineWrite()) return;
    setTitleDraft(documentData?.title || page.title || '');
    setEditingTitleVisible(true);
  };

  const handleSavePageTitle = async () => {
    if (!ensureOnlineWrite() || savingTitle) return;
    await singleFlight.run('save-title', async () => {
      setSavingTitle(true);
      setStatusNotice(null);
      try {
        const updatedTitle = await updateNotionPageTitle(
          userId,
          page.id,
          titleDraft
        );
        setDocumentData((curr) =>
          curr
            ? {
                ...curr,
                title: updatedTitle,
                lastEditedTime: new Date().toISOString(),
              }
            : curr
        );
        setEditingTitleVisible(false);
        setStatusNotice({ text: t.home.notionTitleSaved, isError: false });
        onPageUpdated?.();
      } catch (err: unknown) {
        setStatusNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Failed to rename Notion page.',
          isError: true,
        });
      } finally {
        setSavingTitle(false);
      }
    });
  };

  const handleOpenEditBlock = (block: NotionRenderedBlock) => {
    if (!isNotionBlockEditable(block.type) || !ensureOnlineWrite()) return;
    setEditingBlock(block);
    setBlockDraft(block.plainText);
  };

  const handleSaveEditedBlock = async () => {
    if (!editingBlock || !ensureOnlineWrite() || savingBlock) return;
    await singleFlight.run('save-block', async () => {
      setSavingBlock(true);
      setStatusNotice(null);
      try {
        const updated = await updateNotionBlockText(
          userId,
          page.id,
          editingBlock,
          blockDraft
        );
        setDocumentData((curr) =>
          curr
            ? {
                ...curr,
                blocks: curr.blocks.map((b) =>
                  b.id === editingBlock.id ? updated : b
                ),
              }
            : curr
        );
        setEditingBlock(null);
        setStatusNotice({ text: t.home.notionBlockSaved, isError: false });
      } catch (err: unknown) {
        setStatusNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Failed to update Notion block.',
          isError: true,
        });
      } finally {
        setSavingBlock(false);
      }
    });
  };

  const handleDeleteEditedBlock = async () => {
    if (!editingBlock || !ensureOnlineWrite() || savingBlock) return;
    await singleFlight.run('delete-block', async () => {
      const targetId = editingBlock.id;
      setSavingBlock(true);
      setStatusNotice(null);
      try {
        await deleteNotionBlock(userId, page.id, targetId);
        setDocumentData((curr) =>
          curr
            ? {
                ...curr,
                blocks: curr.blocks.filter((b) => b.id !== targetId),
              }
            : curr
        );
        setEditingBlock(null);
        setStatusNotice({ text: t.home.notionBlockDeleted, isError: false });
      } catch (err: unknown) {
        setStatusNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Failed to delete Notion block.',
          isError: true,
        });
      } finally {
        setSavingBlock(false);
      }
    });
  };

  const handleAppendNewBlock = async () => {
    if (!appendDraft.trim() || !ensureOnlineWrite() || appendingBlock) return;
    await singleFlight.run('append-block', async () => {
      setAppendingBlock(true);
      setStatusNotice(null);
      try {
        const created = await appendNotionBlock(
          userId,
          page.id,
          appendType,
          appendDraft.trim()
        );
        setDocumentData((curr) =>
          curr
            ? {
                ...curr,
                blocks: [...curr.blocks, ...created],
                lastEditedTime: new Date().toISOString(),
              }
            : curr
        );
        setAppendDraft('');
        setStatusNotice({ text: t.home.notionBlockSaved, isError: false });
      } catch (err: unknown) {
        setStatusNotice({
          text:
            err instanceof Error ? err.message : 'Failed to append Notion block.',
          isError: true,
        });
      } finally {
        setAppendingBlock(false);
      }
    });
  };

  const renderRichText = (
    segments: NotionRichTextSegment[],
    baseStyle: Record<string, unknown>,
    defaultColor: string
  ) => {
    if (!segments || segments.length === 0) {
      return null;
    }
    return (
      <Text style={baseStyle}>
        {segments.map((seg, idx) => {
          const decorationParts: string[] = [];
          if (seg.underline || seg.href) decorationParts.push('underline');
          if (seg.strikethrough) decorationParts.push('line-through');
          const segColor = seg.href
            ? theme.colors.primaryDeep
            : resolveNotionColor(seg.color, mode, defaultColor);

          return (
            <Text
              key={`${idx}-${seg.text.slice(0, 10)}`}
              onPress={
                seg.href ? () => void Linking.openURL(seg.href!) : undefined
              }
              style={{
                color: segColor,
                fontFamily: seg.bold
                  ? FONT_FAMILIES.bold
                  : seg.italic
                  ? FONT_FAMILIES.italic
                  : seg.code
                  ? Platform.select({
                      ios: 'Menlo',
                      android: 'monospace',
                      default: 'monospace',
                    })
                  : undefined,
                fontStyle: seg.italic ? 'italic' : 'normal',
                textDecorationLine:
                  decorationParts.length > 0
                    ? (decorationParts.join(' ') as
                        | 'underline'
                        | 'line-through'
                        | 'underline line-through')
                    : 'none',
                backgroundColor: seg.code
                  ? theme.colors.surfaceMuted
                  : undefined,
              }}
            >
              {seg.text}
            </Text>
          );
        })}
      </Text>
    );
  };

  const renderBlock = (
    block: NotionRenderedBlock,
    index: number,
    allBlocks: NotionRenderedBlock[]
  ): React.ReactNode => {
    if (block.type === 'divider') {
      return (
        <View
          key={block.id}
          style={[styles.dividerLine, { backgroundColor: theme.colors.border }]}
        />
      );
    }

    if (
      block.type === 'heading_1' ||
      block.type === 'heading_2' ||
      block.type === 'heading_3'
    ) {
      const headingStyle =
        block.type === 'heading_1'
          ? styles.h1Text
          : block.type === 'heading_2'
          ? styles.h2Text
          : styles.h3Text;
      return (
        <View key={block.id} style={styles.blockWrap}>
          {renderRichText(
            block.richText,
            headingStyle,
            theme.colors.textPrimary
          ) ?? (
            <Text style={[headingStyle, { color: theme.colors.textPrimary }]}>
              {block.plainText}
            </Text>
          )}
        </View>
      );
    }

    if (block.type === 'to_do') {
      return (
        <View key={block.id} style={styles.todoRow}>
          <Pressable
            onPress={() => void handleToggleTodo(block)}
            hitSlop={6}
            style={[
              styles.todoBox,
              {
                backgroundColor: block.checked
                  ? theme.colors.primaryDeep
                  : 'transparent',
                borderColor: block.checked
                  ? theme.colors.primaryDeep
                  : theme.colors.textMuted,
              },
            ]}
          >
            {block.checked ? (
              <Feather name="check" size={11} color="#FFFFFF" />
            ) : null}
          </Pressable>
          <Pressable
            onPress={() => handleOpenEditBlock(block)}
            style={styles.todoTextWrap}
          >
            {renderRichText(
              block.richText,
              {
                ...styles.bodyText,
                textDecorationLine: block.checked ? 'line-through' : 'none',
              },
              block.checked
                ? theme.colors.textMuted
                : theme.colors.textPrimary
            ) ?? (
              <Text
                style={[
                  styles.bodyText,
                  {
                    color: block.checked
                      ? theme.colors.textMuted
                      : theme.colors.textPrimary,
                    textDecorationLine: block.checked ? 'line-through' : 'none',
                  },
                ]}
              >
                {block.plainText}
              </Text>
            )}
          </Pressable>
        </View>
      );
    }

    if (block.type === 'bulleted_list_item') {
      return (
        <View key={block.id} style={styles.listRow}>
          <Text style={[styles.listMarker, { color: theme.colors.primaryDeep }]}>
            •
          </Text>
          <View style={styles.listTextWrap}>
            {renderRichText(
              block.richText,
              styles.bodyText,
              theme.colors.textPrimary
            )}
          </View>
        </View>
      );
    }

    if (block.type === 'numbered_list_item') {
      let ordinal = 1;
      for (let i = index - 1; i >= 0; i -= 1) {
        if (allBlocks[i].type === 'numbered_list_item') {
          ordinal += 1;
        } else {
          break;
        }
      }
      return (
        <View key={block.id} style={styles.listRow}>
          <Text style={[styles.listMarker, { color: theme.colors.primaryDeep }]}>
            {ordinal}.
          </Text>
          <View style={styles.listTextWrap}>
            {renderRichText(
              block.richText,
              styles.bodyText,
              theme.colors.textPrimary
            )}
          </View>
        </View>
      );
    }

    if (block.type === 'callout') {
      return (
        <View
          key={block.id}
          style={[
            styles.calloutBox,
            {
              backgroundColor: theme.colors.calloutBackground,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Text style={styles.calloutIcon}>{block.iconEmoji || '💡'}</Text>
          <View style={styles.listTextWrap}>
            {renderRichText(
              block.richText,
              styles.bodyText,
              theme.colors.textPrimary
            )}
          </View>
        </View>
      );
    }

    if (block.type === 'quote') {
      return (
        <View
          key={block.id}
          style={[
            styles.quoteBox,
            { borderLeftColor: theme.colors.primaryDeep },
          ]}
        >
          {renderRichText(
            block.richText,
            styles.quoteText,
            theme.colors.textSecondary
          )}
        </View>
      );
    }

    if (block.type === 'code') {
      return (
        <View
          key={block.id}
          style={[
            styles.codeBox,
            {
              backgroundColor: theme.colors.surfaceMuted,
              borderColor: theme.colors.border,
            },
          ]}
        >
          {block.language ? (
            <Text style={[styles.codeLang, { color: theme.colors.textMuted }]}>
              {block.language}
            </Text>
          ) : null}
          <Text
            selectable
            style={[styles.codeText, { color: theme.colors.textPrimary }]}
          >
            {block.plainText}
          </Text>
        </View>
      );
    }

    if (block.type === 'image') {
      const failed = Boolean(failedImageBlocks[block.id]);
      if (!block.imageUrl || failed) {
        return (
          <View
            key={block.id}
            style={[
              styles.imageFallbackBox,
              {
                backgroundColor: theme.colors.surfaceMuted,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Feather name="image" size={18} color={theme.colors.textMuted} />
            <Text style={[styles.captionText, { color: theme.colors.textMuted }]}>
              {block.caption || t.editor.imageFailed}
            </Text>
          </View>
        );
      }
      return (
        <View key={block.id} style={styles.blockWrap}>
          <Image
            source={{ uri: block.imageUrl }}
            style={[styles.blockImage, { borderColor: theme.colors.border }]}
            resizeMode="cover"
            onError={() =>
              setFailedImageBlocks((prev) => ({ ...prev, [block.id]: true }))
            }
          />
          {block.caption ? (
            <Text style={[styles.captionText, { color: theme.colors.textMuted }]}>
              {block.caption}
            </Text>
          ) : null}
        </View>
      );
    }

    if (block.type === 'bookmark') {
      return (
        <ScalePressable
          key={block.id}
          onPress={() => {
            if (block.url) void Linking.openURL(block.url);
          }}
          style={[
            styles.bookmarkCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Feather
            name="external-link"
            size={15}
            color={theme.colors.primaryDeep}
          />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={[styles.bookmarkTitle, { color: theme.colors.textPrimary }]}
            >
              {block.caption || block.url}
            </Text>
            {block.url ? (
              <Text
                numberOfLines={1}
                style={[styles.bookmarkUrl, { color: theme.colors.textMuted }]}
              >
                {block.url}
              </Text>
            ) : null}
          </View>
        </ScalePressable>
      );
    }

    if (block.type === 'toggle') {
      return (
        <View
          key={block.id}
          style={[
            styles.toggleBox,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.toggleHeaderRow}>
            <Feather
              name="chevron-right"
              size={14}
              color={theme.colors.primaryDeep}
            />
            <View style={{ flex: 1 }}>
              {renderRichText(
                block.richText,
                { ...styles.bodyText, fontFamily: FONT_FAMILIES.bold },
                theme.colors.textPrimary
              )}
            </View>
          </View>
          {Array.isArray(block.children) && block.children.length > 0 ? (
            <View style={styles.toggleChildren}>
              {block.children.map((child, cIdx) =>
                renderBlock(child, cIdx, block.children!)
              )}
            </View>
          ) : null}
        </View>
      );
    }

    if (block.type === 'unsupported') {
      return (
        <View
          key={block.id}
          style={[
            styles.unsupportedPill,
            {
              backgroundColor: theme.colors.surfaceMuted,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Feather name="box" size={13} color={theme.colors.textMuted} />
          <Text style={[styles.captionText, { color: theme.colors.textMuted }]}>
            {block.plainText}
          </Text>
        </View>
      );
    }

    // Default paragraph
    if (!block.plainText.trim()) {
      return <View key={block.id} style={styles.emptyParagraphSpacer} />;
    }
    return (
      <Pressable
        key={block.id}
        onPress={() => handleOpenEditBlock(block)}
        style={styles.blockWrap}
      >
        {renderRichText(block.richText, styles.bodyText, theme.colors.textPrimary)}
      </Pressable>
    );
  };

  const displayTitle = documentData?.title || page.title || t.common.untitledNote;
  const displayEmoji = documentData?.iconEmoji ?? page.iconEmoji;
  const displayEdited = documentData?.lastEditedTime ?? page.lastEditedTime;

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Top Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.background,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <ScalePressable
            onPress={onBack}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Feather
              name="chevron-left"
              size={20}
              color={theme.colors.textPrimary}
            />
          </ScalePressable>
          <NotionLogo size={24} />
          <Text
            numberOfLines={1}
            style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}
          >
            {workspaceName || t.home.notionPageTitle}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <ScalePressable
            disabled={refreshing}
            onPress={() => void loadDocument(true)}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={theme.colors.primaryDeep} />
            ) : (
              <Feather
                name="refresh-cw"
                size={15}
                color={theme.colors.textPrimary}
              />
            )}
          </ScalePressable>
          {(documentData?.url || page.url) ? (
            <ScalePressable
              onPress={handleOpenExternal}
              style={[
                styles.iconBtn,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <Feather
                name="external-link"
                size={15}
                color={theme.colors.primaryDeep}
              />
            </ScalePressable>
          ) : null}
          {onImportAsNote && documentData ? (
            <ScalePressable
              disabled={importing}
              onPress={() => void handleImport()}
              style={[
                styles.importBtn,
                {
                  backgroundColor: theme.colors.primaryHighlight,
                  borderColor: theme.colors.primary,
                  opacity: importing ? 0.6 : 1,
                },
              ]}
            >
              <Feather
                name="copy"
                size={13}
                color={theme.colors.primaryDeep}
              />
              <Text
                style={[
                  styles.importBtnText,
                  { color: theme.colors.primaryDeep },
                ]}
              >
                {importing
                  ? t.home.notionImportingBtn
                  : t.home.notionImportToNoteBtn}
              </Text>
            </ScalePressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        onScroll={handleScroll}
        scrollEventThrottle={120}
      >
        {/* Page Hero Header */}
        <Animated.View entering={FadeInDown.duration(220)} style={styles.heroWrap}>
          <View style={styles.titleRow}>
            {displayEmoji ? (
              <Text style={styles.heroEmoji}>{displayEmoji}</Text>
            ) : null}
            <Text style={[styles.heroTitle, { color: theme.colors.textPrimary }]}>
              {displayTitle}
            </Text>
            {documentData ? (
              <ScalePressable
                onPress={handleOpenEditTitle}
                style={[
                  styles.editTitleBtn,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Feather
                  name="edit-2"
                  size={13}
                  color={theme.colors.primaryDeep}
                />
              </ScalePressable>
            ) : null}
          </View>
          <View style={styles.metaRow}>
            <View
              style={[
                styles.metaPill,
                {
                  backgroundColor: theme.colors.calloutBackground,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Text style={[styles.metaPillText, { color: theme.colors.primaryDeep }]}>
                {t.home.notionLiveSyncBadge}
              </Text>
            </View>
            {displayEdited ? (
              <Text style={[styles.metaTimeText, { color: theme.colors.textMuted }]}>
                {formatRelativeTime(displayEdited, new Date(), language)}
              </Text>
            ) : null}
            {isCachedSnapshot ? (
              <Text style={[styles.metaTimeText, { color: theme.colors.primaryDeep }]}>
                • {t.home.notionCachedLabel}
              </Text>
            ) : null}
          </View>
          {statusNotice ? (
            <View
              style={[
                styles.noticeBanner,
                {
                  backgroundColor: statusNotice.isError
                    ? theme.colors.dangerSurface
                    : theme.colors.calloutBackground,
                  borderColor: statusNotice.isError
                    ? theme.colors.danger
                    : theme.colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.noticeBannerText,
                  {
                    color: statusNotice.isError
                      ? theme.colors.danger
                      : theme.colors.primaryDeep,
                  },
                ]}
              >
                {statusNotice.text}
              </Text>
            </View>
          ) : null}
        </Animated.View>

        {loading ? (
          <View style={styles.skeletonStack}>
            <SkeletonBox width="100%" height={18} borderRadius={8} marginBottom={12} />
            <SkeletonBox width="88%" height={18} borderRadius={8} marginBottom={12} />
            <SkeletonBox width="95%" height={68} borderRadius={14} marginBottom={14} />
            <SkeletonBox width="70%" height={18} borderRadius={8} marginBottom={12} />
            <SkeletonBox width="92%" height={18} borderRadius={8} />
          </View>
        ) : errorMessage && !documentData ? (
          <View
            style={[
              styles.errorCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Feather
              name="alert-circle"
              size={22}
              color={theme.colors.danger}
            />
            <Text style={[styles.errorText, { color: theme.colors.textPrimary }]}>
              {errorMessage}
            </Text>
          </View>
        ) : documentData && documentData.blocks.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>
              {t.home.notionEmptyBlocks}
            </Text>
          </View>
        ) : (
          <Animated.View
            entering={FadeInDown.delay(40).duration(240)}
            style={[
              styles.pageSurface,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            {paginatedBlocks.visibleItems.map((blk, idx, arr) => {
              const rendered = renderBlock(blk, idx, arr);
              if (
                isNotionBlockEditable(blk.type) &&
                blk.type !== 'to_do' &&
                blk.type !== 'paragraph'
              ) {
                return (
                  <View key={blk.id} style={styles.editableBlockRow}>
                    <View style={{ flex: 1 }}>{rendered}</View>
                    <ScalePressable
                      onPress={() => handleOpenEditBlock(blk)}
                      style={styles.inlineEditTrigger}
                    >
                      <Feather
                        name="edit-2"
                        size={12}
                        color={theme.colors.textMuted}
                      />
                    </ScalePressable>
                  </View>
                );
              }
              return rendered;
            })}
            {hasMoreNotionOrBufferedBlocks ? (
              <ScalePressable
                onPress={() => void handleLoadMoreBlocks()}
                disabled={loadingMoreBlocks}
                style={[
                  styles.lazyBlocksBtn,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                {loadingMoreBlocks ? (
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.primaryDeep}
                  />
                ) : (
                  <Text
                    style={[
                      styles.lazyBlocksText,
                      { color: theme.colors.primaryDeep },
                    ]}
                  >
                    {paginatedBlocks.hasMore
                      ? `${t.common.loadingMore} (${paginatedBlocks.remainingCount})`
                      : t.common.loadingMore}
                  </Text>
                )}
              </ScalePressable>
            ) : null}
          </Animated.View>
        )}

        {/* Append new block directly to Notion page */}
        {documentData ? (
          <View
            style={[
              styles.appendCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text style={[styles.appendHeading, { color: theme.colors.textSecondary }]}>
              {t.home.notionAddBlockLabel}
            </Text>
            <View style={styles.appendTypeRow}>
              {(
                [
                  { id: 'paragraph', label: t.editor.blockTypes.paragraph },
                  { id: 'heading_2', label: t.editor.blockTypes.heading },
                  { id: 'to_do', label: 'To-Do' },
                  { id: 'bulleted_list_item', label: t.editor.blockTypes.bullets },
                  { id: 'callout', label: t.editor.blockTypes.callout },
                ] as { id: NotionAppendBlockType; label: string }[]
              ).map((opt) => {
                const active = appendType === opt.id;
                return (
                  <ScalePressable
                    key={opt.id}
                    onPress={() => setAppendType(opt.id)}
                    style={[
                      styles.appendTypeChip,
                      {
                        backgroundColor: active
                          ? theme.colors.primaryHighlight
                          : theme.colors.surfaceMuted,
                        borderColor: active
                          ? theme.colors.primary
                          : theme.colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.appendTypeText,
                        {
                          color: active
                            ? theme.colors.primaryDeep
                            : theme.colors.textSecondary,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </ScalePressable>
                );
              })}
            </View>
            <View style={styles.appendInputRow}>
              <TextInput
                value={appendDraft}
                onChangeText={setAppendDraft}
                placeholder={t.home.notionAddBlockPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                multiline
                style={[
                  styles.appendInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    color: theme.colors.textPrimary,
                    borderColor: theme.colors.border,
                  },
                ]}
              />
              <ScalePressable
                onPress={() => void handleAppendNewBlock()}
                disabled={appendingBlock || !appendDraft.trim()}
                style={[
                  styles.appendSendBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    opacity:
                      appendingBlock || !appendDraft.trim() ? 0.55 : 1,
                  },
                ]}
              >
                {appendingBlock ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Feather name="plus" size={18} color="#FFFFFF" />
                )}
              </ScalePressable>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Edit Notion Page Title Modal */}
      <Modal
        visible={editingTitleVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingTitleVisible(false)}
      >
        <DismissibleModalBackdrop
          disabled={savingTitle}
          onDismiss={() => setEditingTitleVisible(false)}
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
            <Text style={[styles.modalTitle, { color: theme.colors.textPrimary }]}>
              {t.home.notionEditTitleBtn}
            </Text>
            <TextInput
              value={titleDraft}
              onChangeText={setTitleDraft}
              style={[
                styles.modalInput,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  color: theme.colors.textPrimary,
                  borderColor: theme.colors.border,
                },
              ]}
            />
            <View style={styles.modalActions}>
              <ScalePressable
                onPress={() => setEditingTitleVisible(false)}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text style={{ color: theme.colors.textSecondary, fontFamily: FONT_FAMILIES.semibold }}>
                  {t.common.cancel}
                </Text>
              </ScalePressable>
              <ScalePressable
                disabled={savingTitle}
                onPress={() => void handleSavePageTitle()}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                {savingTitle ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={{ color: '#FFFFFF', fontFamily: FONT_FAMILIES.bold }}>
                    {t.common.save}
                  </Text>
                )}
              </ScalePressable>
            </View>
          </View>
        </DismissibleModalBackdrop>
      </Modal>

      {/* Edit / Delete Notion Block Modal */}
      <Modal
        visible={Boolean(editingBlock)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingBlock(null)}
      >
        <DismissibleModalBackdrop
          disabled={savingBlock}
          onDismiss={() => setEditingBlock(null)}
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
            <Text style={[styles.modalTitle, { color: theme.colors.textPrimary }]}>
              {t.home.notionEditBlockTitle}
            </Text>
            <TextInput
              value={blockDraft}
              onChangeText={setBlockDraft}
              multiline
              placeholder={t.home.notionEditBlockPlaceholder}
              placeholderTextColor={theme.colors.textMuted}
              style={[
                styles.modalMultilineInput,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  color: theme.colors.textPrimary,
                  borderColor: theme.colors.border,
                },
              ]}
            />
            <View style={styles.modalActionsSpread}>
              <ScalePressable
                disabled={savingBlock}
                onPress={() => void handleDeleteEditedBlock()}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.dangerSurface },
                ]}
              >
                <Text style={{ color: theme.colors.danger, fontFamily: FONT_FAMILIES.bold }}>
                  {t.home.notionDeleteBlockBtn}
                </Text>
              </ScalePressable>
              <View style={styles.modalActions}>
                <ScalePressable
                  onPress={() => setEditingBlock(null)}
                  style={[
                    styles.modalBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Text style={{ color: theme.colors.textSecondary, fontFamily: FONT_FAMILIES.semibold }}>
                    {t.common.cancel}
                  </Text>
                </ScalePressable>
                <ScalePressable
                  disabled={savingBlock}
                  onPress={() => void handleSaveEditedBlock()}
                  style={[
                    styles.modalBtn,
                    { backgroundColor: theme.colors.primary },
                  ]}
                >
                  {savingBlock ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={{ color: '#FFFFFF', fontFamily: FONT_FAMILIES.bold }}>
                      {t.common.save}
                    </Text>
                  )}
                </ScalePressable>
              </View>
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
  header: {
    height: 58,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notionTag: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notionTagLetter: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  headerSubtitle: {
    flexShrink: 1,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.semibold,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1,
  },
  importBtnText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heroWrap: {
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  heroEmoji: {
    fontSize: 26,
    lineHeight: 34,
  },
  heroTitle: {
    flex: 1,
    fontSize: 24,
    fontFamily: FONT_FAMILIES.extrabold,
    lineHeight: 31,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  metaPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  metaPillText: {
    fontSize: 10.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  metaTimeText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.medium,
  },
  skeletonStack: {
    paddingTop: 8,
  },
  errorCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.medium,
    textAlign: 'center',
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
  },
  pageSurface: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  blockWrap: {
    marginVertical: 2,
  },
  emptyParagraphSpacer: {
    height: 8,
  },
  h1Text: {
    fontSize: 21,
    fontFamily: FONT_FAMILIES.extrabold,
    lineHeight: 28,
    marginTop: 6,
  },
  h2Text: {
    fontSize: 17,
    fontFamily: FONT_FAMILIES.bold,
    lineHeight: 24,
    marginTop: 4,
  },
  h3Text: {
    fontSize: 15,
    fontFamily: FONT_FAMILIES.bold,
    lineHeight: 21,
    marginTop: 2,
  },
  bodyText: {
    fontSize: 14,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 22,
  },
  todoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 2,
  },
  todoBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  todoTextWrap: {
    flex: 1,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingLeft: 4,
  },
  listMarker: {
    fontSize: 14,
    fontFamily: FONT_FAMILIES.bold,
    lineHeight: 22,
    minWidth: 16,
  },
  listTextWrap: {
    flex: 1,
  },
  calloutBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  calloutIcon: {
    fontSize: 16,
    lineHeight: 22,
  },
  quoteBox: {
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 2,
  },
  quoteText: {
    fontSize: 14,
    fontFamily: FONT_FAMILIES.italic,
    fontStyle: 'italic',
    lineHeight: 21,
  },
  codeBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  codeLang: {
    fontSize: 10,
    fontFamily: FONT_FAMILIES.bold,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  codeText: {
    fontSize: 12.5,
    lineHeight: 19,
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      default: 'monospace',
    }),
  },
  blockImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    borderWidth: 1,
  },
  imageFallbackBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    gap: 6,
  },
  captionText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
    marginTop: 4,
  },
  dividerLine: {
    height: 1,
    marginVertical: 8,
  },
  bookmarkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  bookmarkTitle: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.semibold,
  },
  bookmarkUrl: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.regular,
  },
  toggleBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  toggleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  toggleChildren: {
    paddingLeft: 16,
    gap: 6,
  },
  unsupportedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  editTitleBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  noticeBanner: {
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noticeBannerText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
  },
  editableBlockRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  inlineEditTrigger: {
    padding: 4,
    marginTop: 4,
  },
  appendCard: {
    marginTop: 16,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  appendHeading: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  appendTypeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  appendTypeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
  },
  appendTypeText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  appendInputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  appendInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    fontFamily: FONT_FAMILIES.regular,
  },
  appendSendBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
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
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 15,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  modalInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    fontFamily: FONT_FAMILIES.regular,
  },
  modalMultilineInput: {
    minHeight: 96,
    maxHeight: 200,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    fontFamily: FONT_FAMILIES.regular,
    textAlignVertical: 'top',
  },
  modalActionsSpread: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  modalBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  lazyBlocksBtn: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 9999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  lazyBlocksText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
});
