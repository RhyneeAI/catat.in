import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather, FontAwesome5 } from '@expo/vector-icons';
import Animated, { FadeInDown, useAnimatedRef } from 'react-native-reanimated';
import Sortable, { SortableGridRenderItem } from 'react-native-sortables';
import { DismissibleModalBackdrop } from '../components/DismissibleModalBackdrop';
import { NoteBackgroundPattern } from '../components/NoteBackgroundPattern';
import { NotionLogo } from '../components/NotionLogo';
import { ScalePressable } from '../components/ScalePressable';
import { HomeNotesSkeleton } from '../components/SkeletonLoader';
import { useLanguage } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { useTheme } from '../context/ThemeContext';
import { translateCategoryName } from '../i18n/translations';
import {
  DEFAULT_PAGE_SIZE,
  filterAndSplitNotes,
  formatRelativeTime,
  getNotePrimaryBadge,
  nextPageCount,
  paginateItems,
  summarizeNoteCard,
} from '../services/notesService';
import {
  FONT_FAMILIES,
  resolveBadgeColors,
  resolveNoteCardBackground,
} from '../theme/theme';
import {
  NotionConnectionState,
  NotionWorkspaceTarget,
} from '../services/notionService';
import { Category, LayoutMode, Note } from '../types/models';
import { useSingleFlight } from '../utils/actionGuard';

interface HomeNotesScreenProps {
  notes: Note[];
  categories: Category[];
  layoutMode: LayoutMode;
  isLoading?: boolean;
  notionConnection?: NotionConnectionState;
  notionPages?: NotionWorkspaceTarget[];
  onSyncAll?: () => Promise<void>;
  onToggleLayoutMode: () => void;
  onSelectNote: (note: Note) => void;
  onCreateNote: () => void;
  onCreateChecklistNote?: () => void;
  onTogglePinNote: (note: Note) => void;
  onBatchMoveToTrash: (noteIds: string[]) => Promise<void>;
  onReorderSectionNotes: (
    section: 'pinned' | 'others',
    reorderedNotes: Note[]
  ) => void;
  onCreateCategory: (name: string) => Promise<void>;
  onNavigateTab: (tab: 'notes' | 'notion' | 'trash' | 'profile') => void;
  onOpenNotionWorkspace?: (accountId: string) => void;
  userInitials?: string;
  avatarUrl?: string | null;
}

function getCategoryIconName(chip: string): string | null {
  const lower = chip.toLowerCase();
  if (lower === 'kuliah') return 'graduation-cap';
  if (lower === 'kerja') return 'briefcase';
  if (lower === 'pribadi') return 'user';
  return null;
}

export const HomeNotesScreen: React.FC<HomeNotesScreenProps> = ({
  notes,
  categories,
  layoutMode,
  isLoading = false,
  notionConnection,
  notionPages = [],
  onSyncAll,
  onToggleLayoutMode,
  onSelectNote,
  onCreateNote,
  onCreateChecklistNote,
  onTogglePinNote,
  onBatchMoveToTrash,
  onReorderSectionNotes,
  onCreateCategory,
  onNavigateTab,
  onOpenNotionWorkspace,
  userInitials = 'CI',
  avatarUrl = null,
}) => {
  const { theme, mode } = useTheme();
  const { language, t } = useLanguage();
  const { status: netStatus, pendingSyncCount, isSyncing, checkNow } =
    useNetwork();
  const singleFlight = useSingleFlight(500);
  const scrollableRef = useAnimatedRef<Animated.ScrollView>();
  const keyExtractor = useCallback((item: Note) => item.id, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [visibleOthersCount, setVisibleOthersCount] = useState<number>(
    DEFAULT_PAGE_SIZE
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isHoldingCard, setIsHoldingCard] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchDeleting, setBatchDeleting] = useState(false);

  const { pinned, others } = useMemo(
    () =>
      filterAndSplitNotes(notes, {
        searchQuery,
        categoryName: selectedCategory === 'All' ? 'Semua' : selectedCategory,
      }),
    [notes, searchQuery, selectedCategory]
  );

  // Reset pagination slice when search or category filter changes
  useEffect(() => {
    setVisibleOthersCount(DEFAULT_PAGE_SIZE);
  }, [searchQuery, selectedCategory]);

  // Keep selected IDs aligned with currently available active notes
  useEffect(() => {
    const activeIdSet = new Set(notes.map((n) => n.id));
    setSelectedIds((prev) => prev.filter((id) => activeIdSet.has(id)));
  }, [notes]);

  const enterSelectionWithNoteId = useCallback((noteId: string) => {
    setSelectionMode(true);
    setSelectedIds((prev) => (prev.includes(noteId) ? prev : [...prev, noteId]));
  }, []);

  const toggleSelectNoteId = useCallback((noteId: string) => {
    setSelectedIds((prev) => {
      const exists = prev.includes(noteId);
      const next = exists
        ? prev.filter((id) => id !== noteId)
        : [...prev, noteId];
      if (next.length === 0) {
        setSelectionMode(false);
      }
      return next;
    });
  }, []);

  const handleExitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds([]);
  }, []);

  const handleBatchDelete = useCallback(async () => {
    if (selectedIds.length === 0 || batchDeleting) {
      return;
    }
    await singleFlight.run('batch-delete', async () => {
      setBatchDeleting(true);
      try {
        await onBatchMoveToTrash(selectedIds);
        setSelectionMode(false);
        setSelectedIds([]);
      } finally {
        setBatchDeleting(false);
      }
    });
  }, [batchDeleting, onBatchMoveToTrash, selectedIds, singleFlight]);

  const paginatedOthers = useMemo(
    () => paginateItems(others, visibleOthersCount),
    [others, visibleOthersCount]
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!paginatedOthers.hasMore) {
        return;
      }
      const { layoutMeasurement, contentOffset, contentSize } =
        event.nativeEvent;
      const nearBottom =
        layoutMeasurement.height + contentOffset.y >= contentSize.height - 140;
      if (nearBottom) {
        setVisibleOthersCount((prev) =>
          nextPageCount(prev, others.length, DEFAULT_PAGE_SIZE)
        );
      }
    },
    [others.length, paginatedOthers.hasMore]
  );

  const categoryChips = useMemo(() => {
    const base = ['Semua', 'Kuliah', 'Kerja', 'Pribadi'];
    for (const c of categories) {
      if (!base.includes(c.name)) {
        base.push(c.name);
      }
    }
    return base;
  }, [categories]);

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      return;
    }
    await singleFlight.run('add-category', async () => {
      await onCreateCategory(newCategoryName.trim());
      setSelectedCategory(newCategoryName.trim());
      setNewCategoryName('');
      setCategoryModalVisible(false);
    });
  };

  const renderNoteCard = useCallback<SortableGridRenderItem<Note>>(
    ({ item: note }) => {
      const summary = summarizeNoteCard(note);
      const cardBg = resolveNoteCardBackground(note.color_tint, mode);
      const badge = getNotePrimaryBadge(note);
      const badgeColors = resolveBadgeColors(badge.variant, mode);
      const hasFailedImg = Boolean(failedImages[note.id]);
      const hasGalleryImage = Boolean(summary.firstImage && !hasFailedImg);
      const isSelected = selectedIds.includes(note.id);
      const isGrid = layoutMode === 'grid';

      return (
        <Sortable.Touchable
          onTap={() =>
            selectionMode ? toggleSelectNoteId(note.id) : onSelectNote(note)
          }
          style={[
            styles.noteCard,
            isGrid && styles.noteCardGridGallery,
            {
              backgroundColor: cardBg,
              borderColor: theme.colors.border,
              overflow: 'hidden',
            },
          ]}
        >
          <NoteBackgroundPattern colorTint={note.color_tint} compact />
          {isSelected ? (
            <View
              pointerEvents="none"
              style={[
                styles.selectedOverlay,
                { borderColor: theme.colors.danger },
              ]}
            />
          ) : null}

          {/* Photo Gallery Edge-to-Edge Top Cover in Grid Mode */}
          {isGrid && hasGalleryImage && summary.firstImage ? (
            <Image
              source={{ uri: summary.firstImage.url }}
              style={styles.cardGalleryCover}
              resizeMode="cover"
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [note.id]: true }))
              }
            />
          ) : null}

          <View style={styles.cardContentTop}>
            {/* Card Header: Title + Pin or Batch Selection Indicator */}
            <View style={styles.cardHeaderRow}>
              <Text
                numberOfLines={2}
                style={[styles.cardTitle, { color: theme.colors.textPrimary }]}
              >
                {note.title || t.common.untitledNote}
              </Text>
              {selectionMode ? (
                <View
                  style={[
                    styles.selectCheckBadge,
                    {
                      backgroundColor: isSelected
                        ? theme.colors.danger
                        : theme.colors.surfaceMuted,
                      borderColor: isSelected
                        ? theme.colors.danger
                        : theme.colors.border,
                    },
                  ]}
                >
                  {isSelected ? (
                    <Feather name="check" size={11} color="#FFFFFF" />
                  ) : null}
                </View>
              ) : (
                <Sortable.Touchable
                  onTap={() => onTogglePinNote(note)}
                  style={styles.pinButton}
                >
                  <FontAwesome5
                    name="thumbtack"
                    size={12}
                    color={
                      note.is_pinned
                        ? theme.colors.primaryDeep
                        : theme.colors.textMuted
                    }
                  />
                </Sortable.Touchable>
              )}
            </View>

            {/* Bootstrap Colored Category Badge */}
            <View style={styles.categoryBadgeRow}>
              <View
                style={[
                  styles.categoryBadge,
                  {
                    backgroundColor: badgeColors.background,
                    borderColor: badgeColors.border,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.categoryBadgeText,
                    { color: badgeColors.text },
                  ]}
                >
                  {translateCategoryName(badge.name, language)}
                </Text>
              </View>
            </View>

            {/* Image Thumbnail Preview in List Mode */}
            {!isGrid && hasGalleryImage && summary.firstImage ? (
              <Image
                source={{ uri: summary.firstImage.url }}
                style={styles.cardThumbnail}
                resizeMode="cover"
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [note.id]: true }))
                }
              />
            ) : null}

            {/* Dynamic Body Preview: Checklist / Bullets / Snippet */}
            <View
              style={[
                styles.cardPreviewArea,
                isGrid && hasGalleryImage && styles.cardPreviewCompact,
              ]}
            >
              {summary.checklistItems.length > 0 ? (
                summary.checklistItems
                  .slice(0, isGrid && hasGalleryImage ? 2 : 4)
                  .map((item) => (
                    <View key={item.id} style={styles.checklistRow}>
                      <View
                        style={[
                          styles.miniCheckbox,
                          {
                            backgroundColor: item.checked
                              ? theme.colors.primaryDeep
                              : 'transparent',
                            borderColor: item.checked
                              ? theme.colors.primaryDeep
                              : theme.colors.textMuted,
                          },
                        ]}
                      >
                        {item.checked ? (
                          <Feather name="check" size={9} color="#FFFFFF" />
                        ) : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.checklistText,
                          {
                            color: item.checked
                              ? theme.colors.textMuted
                              : theme.colors.textSecondary,
                            textDecorationLine: item.checked
                              ? 'line-through'
                              : 'none',
                          },
                        ]}
                      >
                        {item.text}
                      </Text>
                    </View>
                  ))
              ) : summary.bulletItems.length > 0 ? (
                summary.bulletItems
                  .slice(0, isGrid && hasGalleryImage ? 2 : 3)
                  .map((bullet, idx) => (
                    <Text
                      key={idx}
                      numberOfLines={isGrid && hasGalleryImage ? 1 : 2}
                      style={[
                        styles.bulletText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      • {bullet}
                    </Text>
                  ))
              ) : (
                <Text
                  numberOfLines={isGrid && hasGalleryImage ? 2 : 4}
                  style={[
                    styles.snippetText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {summary.snippet || t.home.tapToWrite}
                </Text>
              )}
            </View>
          </View>

          {/* Card Footer: Timestamp + Monochrome Type Indicator */}
          <View style={styles.cardFooterRow}>
            <Text
              style={[styles.timestampText, { color: theme.colors.textMuted }]}
            >
              {formatRelativeTime(note.updated_at, new Date(), language)}
            </Text>
            <Feather
              name={
                summary.checklistItems.length > 0
                  ? 'check-square'
                  : summary.firstImage
                  ? 'image'
                  : 'file-text'
              }
              size={13}
              color={theme.colors.textMuted}
            />
          </View>
        </Sortable.Touchable>
      );
    },
    [
      failedImages,
      language,
      layoutMode,
      mode,
      onSelectNote,
      onTogglePinNote,
      selectedIds,
      selectionMode,
      t.common.untitledNote,
      t.home.tapToWrite,
      theme.colors,
      toggleSelectNoteId,
    ]
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Top App Bar matching Figma 82:316 */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: theme.colors.background,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        {selectionMode ? (
          <>
            <View style={styles.batchLeftGroup}>
              <ScalePressable
                onPress={handleExitSelectionMode}
                style={[
                  styles.batchCancelBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Feather
                  name="x"
                  size={15}
                  color={theme.colors.textPrimary}
                />
              </ScalePressable>
              <Text
                numberOfLines={1}
                style={[
                  styles.batchCountText,
                  { color: theme.colors.textPrimary },
                ]}
              >
                {selectedIds.length} {t.home.batchSelectedSuffix}
              </Text>
            </View>
            <View style={styles.topBarActions}>
              <ScalePressable
                onPress={() => {
                  const allVisibleIds = [
                    ...pinned.map((n) => n.id),
                    ...others.map((n) => n.id),
                  ];
                  if (selectedIds.length >= allVisibleIds.length) {
                    handleExitSelectionMode();
                  } else {
                    setSelectedIds(allVisibleIds);
                  }
                }}
                style={[
                  styles.selectAllBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text
                  style={[
                    styles.selectAllText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t.home.selectAll}
                </Text>
              </ScalePressable>
              <ScalePressable
                disabled={selectedIds.length === 0 || batchDeleting}
                onPress={handleBatchDelete}
                style={[
                  styles.batchDeleteBtn,
                  {
                    backgroundColor: theme.colors.dangerSurface,
                    opacity: selectedIds.length === 0 || batchDeleting ? 0.5 : 1,
                  },
                ]}
              >
                {batchDeleting ? (
                  <ActivityIndicator size="small" color={theme.colors.danger} />
                ) : (
                  <>
                    <Feather
                      name="trash-2"
                      size={15}
                      color={theme.colors.danger}
                    />
                    <Text
                      style={[
                        styles.batchDeleteText,
                        { color: theme.colors.danger },
                      ]}
                    >
                      {t.home.batchDelete}
                    </Text>
                  </>
                )}
              </ScalePressable>
            </View>
          </>
        ) : (
          <>
            <Text
              style={[styles.topBarTitle, { color: theme.colors.textPrimary }]}
            >
              {t.home.headerTitlePrefix}
              <Text style={{ color: theme.colors.primary }}>
                {t.home.headerTitleSuffix}
              </Text>
            </Text>
            <View style={styles.topBarActions}>
              {isHoldingCard ? (
                <View
                  style={[
                    styles.batchDeleteBtn,
                    { backgroundColor: theme.colors.dangerSurface },
                  ]}
                >
                  <Feather
                    name="trash-2"
                    size={15}
                    color={theme.colors.danger}
                  />
                  <Text
                    style={[
                      styles.batchDeleteText,
                      { color: theme.colors.danger },
                    ]}
                  >
                    {t.home.batchDelete}
                  </Text>
                </View>
              ) : (
                <ScalePressable
                  disabled={isSyncing || singleFlight.isPending('sync-all')}
                  onPress={async () => {
                    await singleFlight.run('sync-all', async () => {
                      const online = await checkNow(true);
                      if (online && onSyncAll) {
                        await onSyncAll();
                      }
                    });
                  }}
                  style={[
                    styles.networkStatusPill,
                    {
                      backgroundColor:
                        netStatus === 'offline'
                          ? '#FEF3C7'
                          : theme.colors.calloutBackground,
                      borderColor:
                        netStatus === 'offline'
                          ? '#F59E0B'
                          : theme.colors.border,
                    },
                  ]}
                >
                  {isSyncing || netStatus === 'checking' ? (
                    <ActivityIndicator
                      size={10}
                      color={theme.colors.primaryDeep}
                    />
                  ) : (
                    <>
                      <View
                        style={[
                          styles.networkStatusDot,
                          {
                            backgroundColor:
                              netStatus === 'online' ? '#16A34A' : '#D97706',
                          },
                        ]}
                      />
                      <FontAwesome5
                        name="cloud"
                        size={10}
                        color={
                          netStatus === 'offline'
                            ? '#92400E'
                            : theme.colors.primaryDeep
                        }
                      />
                    </>
                  )}
                  <Text
                    style={[
                      styles.networkStatusText,
                      {
                        color:
                          netStatus === 'offline'
                            ? '#92400E'
                            : theme.colors.primaryDeep,
                      },
                    ]}
                  >
                    {isSyncing
                      ? t.home.statusSyncing
                      : netStatus === 'checking'
                      ? t.home.statusChecking
                      : netStatus === 'online'
                      ? t.home.synced
                      : t.home.statusOffline}
                    {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
                  </Text>
                </ScalePressable>
              )}
              <ScalePressable
                onPress={() => onNavigateTab('profile')}
                style={[
                  styles.avatarCircle,
                  {
                    backgroundColor: theme.colors.primaryHighlight,
                    overflow: 'hidden',
                  },
                ]}
              >
                {avatarUrl ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="cover"
                  />
                ) : (
                  <Text
                    style={[
                      styles.avatarText,
                      { color: theme.colors.primaryDeep },
                    ]}
                  >
                    {userInitials}
                  </Text>
                )}
              </ScalePressable>
            </View>
          </>
        )}
      </View>

      <Animated.ScrollView
        ref={scrollableRef}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {isLoading ? (
          <HomeNotesSkeleton layoutMode={layoutMode} />
        ) : (
          <>
            {/* Search & Layout Toggle Bar matching Figma 82:316 */}
            <Animated.View
              entering={FadeInDown.duration(220)}
              style={[
                styles.searchBar,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Feather
                name="search"
                size={16}
                color={theme.colors.textMuted}
                style={{ marginRight: 8 }}
              />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={t.home.searchPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                style={[styles.searchInput, { color: theme.colors.textPrimary }]}
              />
              <ScalePressable
                onPress={onToggleLayoutMode}
                style={[
                  styles.layoutToggleBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Feather
                  name={layoutMode === 'grid' ? 'grid' : 'list'}
                  size={14}
                  color={theme.colors.primaryDeep}
                  style={{ marginRight: 5 }}
                />
                <Text
                  style={[
                    styles.layoutToggleText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {layoutMode === 'grid' ? t.home.grid : t.home.list}
                </Text>
              </ScalePressable>
            </Animated.View>

            {/* Horizontal Category Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {categoryChips.map((chip) => {
                const active = selectedCategory === chip;
                const iconName = getCategoryIconName(chip);
                const chipDisplay =
                  chip === 'Semua'
                    ? t.home.allCategory
                    : translateCategoryName(chip, language);
                return (
                  <ScalePressable
                    key={chip}
                    onPress={() => setSelectedCategory(chip)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active
                          ? theme.colors.primaryHighlight
                          : theme.colors.surface,
                        borderColor: active
                          ? theme.colors.primary
                          : theme.colors.border,
                      },
                    ]}
                  >
                    {iconName ? (
                      <FontAwesome5
                        name={iconName}
                        size={11}
                        color={
                          active
                            ? theme.colors.primaryDeep
                            : theme.colors.textSecondary
                        }
                        style={{ marginRight: 5 }}
                      />
                    ) : null}
                    <Text
                      style={[
                        styles.filterChipText,
                        {
                          color: active
                            ? theme.colors.primaryDeep
                            : theme.colors.textSecondary,
                        },
                      ]}
                    >
                      {chipDisplay}
                    </Text>
                  </ScalePressable>
                );
              })}

              <ScalePressable
                onPress={() => setCategoryModalVisible(true)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Feather
                  name="plus"
                  size={12}
                  color={theme.colors.primaryDeep}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={[
                    styles.filterChipText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.home.addCategory}
                </Text>
              </ScalePressable>
            </ScrollView>

            {/* PINNED Section (Hold & Drag Sortable Grid/List) */}
            {pinned.length > 0 ? (
              <Animated.View
                entering={FadeInDown.delay(40).duration(240)}
                style={styles.sectionBlock}
              >
                <View style={styles.sectionHeaderRow}>
                  <FontAwesome5
                    name="thumbtack"
                    size={11}
                    color={theme.colors.primaryDeep}
                  />
                  <Text
                    style={[
                      styles.sectionHeaderTitle,
                      { color: theme.colors.primaryDeep },
                    ]}
                  >
                    {t.home.pinned}
                  </Text>
                  <View
                    style={[
                      styles.sectionCountBadge,
                      { backgroundColor: theme.colors.chipBackground },
                    ]}
                  >
                    <Text
                      style={[
                        styles.sectionCountText,
                        { color: theme.colors.primaryDeep },
                      ]}
                    >
                      {pinned.length}
                    </Text>
                  </View>
                </View>
                <Sortable.Grid
                  columns={layoutMode === 'grid' ? 2 : 1}
                  data={pinned}
                  keyExtractor={keyExtractor}
                  renderItem={renderNoteCard}
                  rowGap={12}
                  columnGap={12}
                  dragActivationDelay={200}
                  reorderTriggerOrigin="touch"
                  activeItemScale={1.03}
                  inactiveItemOpacity={0.75}
                  activeItemShadowOpacity={0.18}
                  showDropIndicator
                  dropIndicatorStyle={{
                    backgroundColor: 'rgba(14, 165, 233, 0.12)',
                    borderColor: theme.colors.primary,
                    borderRadius: 18,
                    borderStyle: 'dashed',
                    borderWidth: 2,
                    flex: 1,
                  }}
                  scrollableRef={scrollableRef}
                  onDragStart={() => setIsHoldingCard(true)}
                  onDragEnd={({ data, fromIndex, toIndex, key }) => {
                    setIsHoldingCard(false);
                    if (fromIndex !== toIndex) {
                      onReorderSectionNotes('pinned', data);
                    } else if (selectionMode) {
                      toggleSelectNoteId(key);
                    } else {
                      enterSelectionWithNoteId(key);
                    }
                  }}
                />
              </Animated.View>
            ) : null}

            {/* LAINNYA Section (Hold & Drag Sortable Grid/List + Lazy Loading) */}
            <Animated.View
              entering={FadeInDown.delay(80).duration(240)}
              style={styles.sectionBlock}
            >
              <View style={styles.sectionHeaderRow}>
                <Text
                  style={[
                    styles.sectionHeaderTitle,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t.home.others}
                </Text>
                <View
                  style={[
                    styles.sectionCountBadge,
                    { backgroundColor: theme.colors.chipBackground },
                  ]}
                >
                  <Text
                    style={[
                      styles.sectionCountText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {others.length}
                  </Text>
                </View>
              </View>
              {others.length === 0 && pinned.length === 0 ? (
                <View
                  style={[
                    styles.emptyStateBox,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.emptyStateTitle,
                      { color: theme.colors.textPrimary },
                    ]}
                  >
                    {t.home.emptyTitle}
                  </Text>
                  <Text
                    style={[
                      styles.emptyStateDesc,
                      { color: theme.colors.textMuted },
                    ]}
                  >
                    {t.home.emptyDesc}
                  </Text>
                </View>
              ) : (
                <>
                  <Sortable.Grid
                    columns={layoutMode === 'grid' ? 2 : 1}
                    data={paginatedOthers.visibleItems}
                    keyExtractor={keyExtractor}
                    renderItem={renderNoteCard}
                    rowGap={12}
                    columnGap={12}
                    dragActivationDelay={200}
                    reorderTriggerOrigin="touch"
                    activeItemScale={1.03}
                    inactiveItemOpacity={0.75}
                    activeItemShadowOpacity={0.18}
                    showDropIndicator
                    dropIndicatorStyle={{
                      backgroundColor: 'rgba(14, 165, 233, 0.12)',
                      borderColor: theme.colors.primary,
                      borderRadius: 18,
                      borderStyle: 'dashed',
                      borderWidth: 2,
                      flex: 1,
                    }}
                    scrollableRef={scrollableRef}
                    onDragStart={() => setIsHoldingCard(true)}
                    onDragEnd={({ data, fromIndex, toIndex, key }) => {
                      setIsHoldingCard(false);
                      if (fromIndex !== toIndex) {
                        onReorderSectionNotes('others', [
                          ...data,
                          ...others.slice(data.length),
                        ]);
                      } else if (selectionMode) {
                        toggleSelectNoteId(key);
                      } else {
                        enterSelectionWithNoteId(key);
                      }
                    }}
                  />
                  {paginatedOthers.hasMore ? (
                    <ScalePressable
                      onPress={() =>
                        setVisibleOthersCount((prev) =>
                          nextPageCount(prev, others.length, DEFAULT_PAGE_SIZE)
                        )
                      }
                      style={styles.lazyLoadFooter}
                    >
                      <ActivityIndicator
                        size="small"
                        color={theme.colors.primary}
                      />
                      <Text
                        style={[
                          styles.lazyLoadText,
                          { color: theme.colors.textMuted },
                        ]}
                      >
                        {t.common.loadingMore} ({paginatedOthers.remainingCount})
                      </Text>
                    </ScalePressable>
                  ) : null}
                </>
              )}
            </Animated.View>

            {/* Separate NOTION Section: distinct card per connected workspace */}
            {(() => {
              const connectedNotionAccounts =
                notionConnection?.accounts && notionConnection.accounts.length > 0
                  ? notionConnection.accounts
                  : notionConnection?.connected
                    ? [
                        {
                          accountId: notionConnection.activeAccountId || 'default',
                          workspaceName:
                            notionConnection.workspaceName || t.home.notionHubTitle,
                          botName:
                            notionConnection.botName || 'CATAT.IN Integration',
                          selectedTargetId: notionConnection.selectedTargetId,
                          selectedTargetTitle:
                            notionConnection.selectedTargetTitle,
                          targets: notionConnection.targets,
                          connectedAt:
                            notionConnection.connectedAt ||
                            new Date().toISOString(),
                        },
                      ]
                    : [];

              return (
                <Animated.View
                  entering={FadeInDown.delay(120).duration(240)}
                  style={styles.sectionBlock}
                >
                  <View style={styles.sectionHeaderRow}>
                    <Text
                      style={[
                        styles.sectionHeaderTitle,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {t.home.notionSectionTitle}
                    </Text>
                    <View
                      style={[
                        styles.sectionCountBadge,
                        { backgroundColor: theme.colors.chipBackground },
                      ]}
                    >
                      <Text
                        style={[
                          styles.sectionCountText,
                          { color: theme.colors.primaryDeep },
                        ]}
                      >
                        {connectedNotionAccounts.length}
                      </Text>
                    </View>
                  </View>

                  {connectedNotionAccounts.length === 0 ? (
                    <ScalePressable
                      onPress={() => onNavigateTab('notion')}
                      style={[
                        styles.notionConnectBanner,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.border,
                        },
                      ]}
                    >
                      <View style={styles.notionLauncherLeft}>
                        <NotionLogo size={38} />
                        <View style={styles.notionConnectInfo}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.notionConnectTitle,
                              { color: theme.colors.textPrimary },
                            ]}
                          >
                            {t.home.notionConnectHintTitle}
                          </Text>
                          <Text
                            numberOfLines={2}
                            style={[
                              styles.notionConnectDesc,
                              { color: theme.colors.textMuted },
                            ]}
                          >
                            {t.home.notionConnectHintDesc}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.notionSetupBtn,
                          { backgroundColor: theme.colors.primaryHighlight },
                        ]}
                      >
                        <Feather
                          name="chevron-right"
                          size={16}
                          color={theme.colors.primaryDeep}
                        />
                      </View>
                    </ScalePressable>
                  ) : (
                    <View style={styles.notionAccountsStack}>
                      {connectedNotionAccounts.map((acct, idx) => {
                        const acctPageCount = notionPages.filter((p) =>
                          p.accountId
                            ? p.accountId === acct.accountId
                            : idx === 0
                        ).length;
                        const isDefaultWorkspace =
                          connectedNotionAccounts.length > 1 &&
                          acct.accountId === notionConnection?.activeAccountId;

                        return (
                          <ScalePressable
                            key={acct.accountId}
                            onPress={() =>
                              onOpenNotionWorkspace
                                ? onOpenNotionWorkspace(acct.accountId)
                                : onNavigateTab('notion')
                            }
                            style={[
                              styles.notionConnectBanner,
                              {
                                backgroundColor: theme.colors.surface,
                                borderColor: isDefaultWorkspace
                                  ? theme.colors.primary
                                  : theme.colors.border,
                              },
                            ]}
                          >
                            <View style={styles.notionLauncherLeft}>
                              <NotionLogo size={38} />
                              <View style={styles.notionConnectInfo}>
                                <View style={styles.notionAccountTitleRow}>
                                  <Text
                                    numberOfLines={1}
                                    style={[
                                      styles.notionConnectTitle,
                                      {
                                        color: theme.colors.textPrimary,
                                        marginBottom: 0,
                                        flexShrink: 1,
                                      },
                                    ]}
                                  >
                                    {acct.workspaceName || t.home.notionHubTitle}
                                  </Text>
                                  {isDefaultWorkspace ? (
                                    <View
                                      style={[
                                        styles.notionDefaultPill,
                                        {
                                          backgroundColor:
                                            theme.colors.primaryHighlight,
                                        },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.notionDefaultPillText,
                                          { color: theme.colors.primaryDeep },
                                        ]}
                                      >
                                        {t.profile.notionActiveUploadBadge}
                                      </Text>
                                    </View>
                                  ) : null}
                                </View>
                                <Text
                                  numberOfLines={1}
                                  style={[
                                    styles.notionConnectDesc,
                                    { color: theme.colors.textMuted },
                                  ]}
                                >
                                  {acctPageCount > 0
                                    ? `${acctPageCount} ${t.home.notionPagesSuffix} · ${acct.botName}`
                                    : `${t.home.notionLiveSyncBadge} · ${acct.botName}`}
                                </Text>
                              </View>
                            </View>
                            <View
                              style={[
                                styles.notionSetupBtn,
                                { backgroundColor: theme.colors.primaryHighlight },
                              ]}
                            >
                              <Feather
                                name="chevron-right"
                                size={16}
                                color={theme.colors.primaryDeep}
                              />
                            </View>
                          </ScalePressable>
                        );
                      })}
                    </View>
                  )}
                </Animated.View>
              );
            })()}
          </>
        )}
      </Animated.ScrollView>

      {/* Floating Action Button (+) */}
      <ScalePressable
        disabled={singleFlight.isPending('create-note')}
        onPress={() =>
          void singleFlight.run('create-note', async () => {
            onCreateNote();
          })
        }
        scaleTo={0.92}
        style={[styles.fab, { backgroundColor: theme.colors.primary }]}
      >
        <Feather name="plus" size={26} color="#FFFFFF" />
      </ScalePressable>

      {/* Bottom Navigation Bar matching Figma 82:316 */}
      <View
        style={[
          styles.bottomNav,
          {
            backgroundColor: theme.colors.surface,
            borderTopColor: theme.colors.border,
          },
        ]}
      >
        <ScalePressable
          onPress={() => onNavigateTab('notes')}
          style={styles.bottomNavItem}
        >
          <Feather name="align-left" size={18} color={theme.colors.primary} />
          <Text
            style={[
              styles.bottomNavLabel,
              {
                color: theme.colors.primary,
                fontFamily: FONT_FAMILIES.bold,
              },
            ]}
          >
            {t.home.navNotes}
          </Text>
        </ScalePressable>

        <ScalePressable
          disabled={singleFlight.isPending('create-note')}
          onPress={() =>
            void singleFlight.run('create-note', async () => {
              if (onCreateChecklistNote) {
                onCreateChecklistNote();
              } else {
                onCreateNote();
              }
            })
          }
          style={styles.bottomNavItem}
        >
          <Feather
            name="check-square"
            size={18}
            color={theme.colors.textMuted}
          />
          <Text
            style={[styles.bottomNavLabel, { color: theme.colors.textMuted }]}
          >
            {t.home.navChecklist}
          </Text>
        </ScalePressable>

        <ScalePressable
          onPress={() => onNavigateTab('trash')}
          style={styles.bottomNavItem}
        >
          <Feather name="trash-2" size={18} color={theme.colors.textMuted} />
          <Text
            style={[styles.bottomNavLabel, { color: theme.colors.textMuted }]}
          >
            {t.home.navTrash}
          </Text>
        </ScalePressable>
      </View>

      {/* Add Category Modal */}
      <Modal
        visible={categoryModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCategoryModalVisible(false)}
      >
        <DismissibleModalBackdrop
          onDismiss={() => setCategoryModalVisible(false)}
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
              {t.home.newCategoryTitle}
            </Text>
            <TextInput
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              placeholder={t.home.newCategoryPlaceholder}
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
              <ScalePressable
                onPress={() => setCategoryModalVisible(false)}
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
              </ScalePressable>
              <ScalePressable
                disabled={singleFlight.isPending('add-category')}
                onPress={handleAddCategory}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    opacity: singleFlight.isPending('add-category') ? 0.65 : 1,
                  },
                ]}
              >
                <Text
                  style={{ color: '#FFFFFF', fontFamily: FONT_FAMILIES.bold }}
                >
                  {t.common.save}
                </Text>
              </ScalePressable>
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
    height: 60,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderBottomWidth: 1,
  },
  topBarTitle: {
    flexShrink: 1,
    fontSize: 17,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 8,
  },
  avatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 110,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9999,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
  },
  layoutToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    marginLeft: 8,
  },
  layoutToggleText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  chipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 16,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  syncedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
  },
  syncedBadgeText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  sectionBlock: {
    marginBottom: 20,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  sectionHeaderTitle: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.extrabold,
    letterSpacing: 0.6,
  },
  sectionCountBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  sectionCountText: {
    fontSize: 10,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  noteCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
  },
  noteCardGridGallery: {
    minHeight: 156,
    maxHeight: 272,
    justifyContent: 'space-between',
  },
  cardContentTop: {
    flexShrink: 1,
    overflow: 'hidden',
  },
  cardGalleryCover: {
    height: 112,
    marginHorizontal: -14,
    marginTop: -14,
    marginBottom: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: FONT_FAMILIES.bold,
    lineHeight: 19,
    marginRight: 6,
  },
  pinButton: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryBadgeRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontFamily: FONT_FAMILIES.bold,
  },
  cardThumbnail: {
    width: '100%',
    height: 92,
    borderRadius: 10,
    marginBottom: 8,
  },
  cardPreviewArea: {
    minHeight: 40,
    marginBottom: 8,
    gap: 5,
    overflow: 'hidden',
  },
  cardPreviewCompact: {
    minHeight: 24,
    marginBottom: 6,
  },
  checklistRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniCheckbox: {
    width: 14,
    height: 14,
    borderRadius: 3,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  checklistText: {
    flex: 1,
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
  },
  bulletText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 16,
  },
  snippetText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 17,
  },
  cardFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  timestampText: {
    fontSize: 10.5,
    fontFamily: FONT_FAMILIES.regular,
  },
  lazyLoadFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  lazyLoadText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.medium,
  },
  emptyStateBox: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
  },
  emptyStateTitle: {
    fontSize: 15,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 6,
  },
  emptyStateDesc: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 78,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0EA5E9',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 5,
  },
  bottomNav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 62,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  bottomNavItem: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomNavLabel: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.medium,
    marginTop: 2,
  },
  bottomNavNotionIcon: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomNavNotionLetter: {
    fontSize: 10,
    fontFamily: FONT_FAMILIES.extrabold,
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
  batchLeftGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  batchCancelBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  batchCountText: {
    flexShrink: 1,
    fontSize: 13.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  selectAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  selectAllText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.semibold,
  },
  batchDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
  },
  batchDeleteText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  selectCheckBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 17,
    borderWidth: 2,
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    zIndex: 5,
  },
  networkStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
  },
  networkStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  networkStatusText: {
    fontSize: 10.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionLauncherLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  notionLauncherIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notionLauncherLetter: {
    fontSize: 17,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  notionConnectBanner: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  notionConnectInfo: {
    flex: 1,
  },
  notionConnectTitle: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 2,
  },
  notionConnectDesc: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 16,
  },
  notionSetupBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notionAccountsStack: {
    gap: 10,
  },
  notionAccountTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  notionDefaultPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  notionDefaultPillText: {
    fontSize: 10,
    fontFamily: FONT_FAMILIES.bold,
  },
});
