import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { DismissibleModalBackdrop } from '../components/DismissibleModalBackdrop';
import { ScalePressable } from '../components/ScalePressable';
import { TrashNotesSkeleton } from '../components/SkeletonLoader';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { translateCategoryName } from '../i18n/translations';
import {
  calculateTrashRetention,
  DEFAULT_PAGE_SIZE,
  getNotePrimaryBadge,
  nextPageCount,
  paginateItems,
  summarizeNoteCard,
} from '../services/notesService';
import { FONT_FAMILIES, resolveBadgeColors } from '../theme/theme';
import { LayoutMode, Note } from '../types/models';
import { useSingleFlight } from '../utils/actionGuard';

interface TrashScreenProps {
  trashNotes: Note[];
  isLoading?: boolean;
  layoutMode?: LayoutMode;
  onToggleLayoutMode?: () => void;
  onBack: () => void;
  onRestoreNote: (noteId: string) => Promise<void>;
  onPermanentDeleteNote: (note: Note) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
  onNavigateProfile: () => void;
  userInitials?: string;
  avatarUrl?: string | null;
}

export const TrashScreen: React.FC<TrashScreenProps> = ({
  trashNotes,
  isLoading = false,
  layoutMode: controlledLayoutMode,
  onToggleLayoutMode,
  onBack,
  onRestoreNote,
  onPermanentDeleteNote,
  onEmptyTrash,
  onNavigateProfile,
  userInitials = 'CI',
  avatarUrl = null,
}) => {
  const { theme, mode } = useTheme();
  const { language, t } = useLanguage();
  const singleFlight = useSingleFlight(500);
  const [localLayoutMode, setLocalLayoutMode] = useState<LayoutMode>('grid');
  const layoutMode = controlledLayoutMode ?? localLayoutMode;
  const handleToggleLayout = onToggleLayoutMode
    ? onToggleLayoutMode
    : () => setLocalLayoutMode((prev) => (prev === 'grid' ? 'list' : 'grid'));
  const isGrid = layoutMode === 'grid';
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [visibleCount, setVisibleCount] = useState<number>(DEFAULT_PAGE_SIZE);
  const [pendingDeleteAction, setPendingDeleteAction] = useState<
    { type: 'single'; note: Note } | { type: 'emptyAll' } | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmPermanentDelete = async () => {
    if (!pendingDeleteAction || deleting) {
      return;
    }
    await singleFlight.run('confirm-delete', async () => {
      setDeleting(true);
      try {
        if (pendingDeleteAction.type === 'single') {
          await onPermanentDeleteNote(pendingDeleteAction.note);
        } else {
          await onEmptyTrash();
        }
        setPendingDeleteAction(null);
      } finally {
        setDeleting(false);
      }
    });
  };

  const paginatedTrash = useMemo(
    () => paginateItems(trashNotes, visibleCount),
    [trashNotes, visibleCount]
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!paginatedTrash.hasMore) {
        return;
      }
      const { layoutMeasurement, contentOffset, contentSize } =
        event.nativeEvent;
      if (
        layoutMeasurement.height + contentOffset.y >=
        contentSize.height - 140
      ) {
        setVisibleCount((prev) =>
          nextPageCount(prev, trashNotes.length, DEFAULT_PAGE_SIZE)
        );
      }
    },
    [paginatedTrash.hasMore, trashNotes.length]
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Top App Bar matching Figma 82:165 */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <ScalePressable onPress={onBack} style={styles.backBtn}>
          <Feather name="chevron-left" size={24} color={theme.colors.textPrimary} />
        </ScalePressable>
        <Text style={[styles.topBarTitle, { color: theme.colors.textPrimary }]}>
          {t.trash.title}
        </Text>
        <ScalePressable
          onPress={onNavigateProfile}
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
            <Text style={[styles.avatarText, { color: theme.colors.primaryDeep }]}>
              {userInitials}
            </Text>
          )}
        </ScalePressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {isLoading ? (
          <TrashNotesSkeleton layoutMode={layoutMode} />
        ) : (
          <>
            {/* Counter, Grid/List Toggle & Empty Trash Row */}
            <View style={styles.headerCounterRow}>
              <View style={styles.rowCenter}>
                <Feather
                  name="trash-2"
                  size={13}
                  color={theme.colors.textSecondary}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.counterLabel,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {trashNotes.length} {t.trash.inTrashSuffix}
                </Text>
              </View>
              <View style={styles.headerActionsGroup}>
                <ScalePressable
                  onPress={handleToggleLayout}
                  style={[
                    styles.layoutToggleBtn,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Feather
                    name={isGrid ? 'grid' : 'list'}
                    size={13}
                    color={theme.colors.primaryDeep}
                    style={{ marginRight: 5 }}
                  />
                  <Text
                    style={[
                      styles.layoutToggleText,
                      { color: theme.colors.primaryDeep },
                    ]}
                  >
                    {isGrid ? t.home.grid : t.home.list}
                  </Text>
                </ScalePressable>

                {trashNotes.length > 0 ? (
                  <ScalePressable
                    onPress={() => setPendingDeleteAction({ type: 'emptyAll' })}
                    style={[
                      styles.emptyTrashBtn,
                      { backgroundColor: theme.colors.dangerSurface },
                    ]}
                  >
                    <Feather
                      name="x-square"
                      size={12}
                      color={theme.colors.danger}
                      style={{ marginRight: 5 }}
                    />
                    <Text
                      style={[
                        styles.emptyTrashBtnText,
                        { color: theme.colors.danger },
                      ]}
                    >
                      {t.trash.emptyAll}
                    </Text>
                  </ScalePressable>
                ) : null}
              </View>
            </View>

            {/* 30-Day Retention Info Banner matching Figma 82:182 */}
            <View
              style={[
                styles.retentionBanner,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Feather
                name="info"
                size={15}
                color={theme.colors.primaryDeep}
                style={{ marginRight: 10 }}
              />
              <Text
                style={[
                  styles.retentionBannerText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {t.trash.retentionPrefix}
                <Text
                  style={{
                    fontFamily: FONT_FAMILIES.bold,
                    color: theme.colors.textPrimary,
                  }}
                >
                  {t.trash.retentionHighlight}
                </Text>
              </Text>
            </View>

            {/* Trash Cards List (Lazy Loaded) */}
            {trashNotes.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[styles.emptyTitle, { color: theme.colors.textPrimary }]}
                >
                  {t.trash.emptyTitle}
                </Text>
                <Text
                  style={[styles.emptyDesc, { color: theme.colors.textMuted }]}
                >
                  {t.trash.emptyDesc}
                </Text>
              </View>
            ) : (
              <>
                <View style={isGrid ? styles.gridWrap : styles.listWrap}>
                  {paginatedTrash.visibleItems.map((note, idx) => {
                    const retention = calculateTrashRetention(
                      note.deleted_at || new Date().toISOString(),
                      new Date(),
                      language
                    );
                    const summary = summarizeNoteCard(note);
                    const badge = getNotePrimaryBadge(note);
                    const badgeColors = resolveBadgeColors(badge.variant, mode);
                    const hasImgErr = Boolean(failedImages[note.id]);

                    return (
                      <Animated.View
                        key={note.id}
                        entering={FadeInDown.delay(Math.min(idx, 5) * 35).duration(
                          220
                        )}
                        style={[
                          styles.trashCard,
                          isGrid ? styles.cardGrid : styles.cardList,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: theme.colors.border,
                          },
                        ]}
                      >
                        {/* Top Meta Row: Category + Remaining Days */}
                        <View style={styles.cardMetaRow}>
                          <View style={styles.leftMetaGroup}>
                            <View
                              style={[
                                styles.categoryChip,
                                {
                                  backgroundColor: badgeColors.background,
                                  borderColor: badgeColors.border,
                                  borderWidth: 1,
                                },
                              ]}
                            >
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.categoryChipText,
                                  { color: badgeColors.text },
                                ]}
                              >
                                {translateCategoryName(badge.name, language)}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.retentionBadge,
                                retention.isUrgent
                                  ? { backgroundColor: theme.colors.dangerSurface }
                                  : { backgroundColor: 'transparent' },
                              ]}
                            >
                              <Feather
                                name={
                                  retention.isUrgent ? 'alert-triangle' : 'clock'
                                }
                                size={11}
                                color={
                                  retention.isUrgent
                                    ? theme.colors.danger
                                    : theme.colors.textMuted
                                }
                                style={{ marginRight: 4 }}
                              />
                              <Text
                                style={[
                                  styles.retentionBadgeText,
                                  {
                                    color: retention.isUrgent
                                      ? theme.colors.danger
                                      : theme.colors.textMuted,
                                  },
                                ]}
                              >
                                {retention.badgeText}
                              </Text>
                            </View>
                          </View>
                        </View>

                        {/* Title */}
                        <Text
                          numberOfLines={isGrid ? 2 : 3}
                          style={[
                            styles.cardTitle,
                            isGrid && styles.cardTitleGrid,
                            { color: theme.colors.textPrimary },
                          ]}
                        >
                          {note.title || t.common.untitledNote}
                        </Text>

                        {/* Preview Content */}
                        {summary.checklistItems.length > 0 ? (
                          <View style={styles.checklistWrap}>
                            {summary.checklistItems
                              .slice(0, isGrid ? 2 : 3)
                              .map((item) => (
                                <View key={item.id} style={styles.checklistPreviewRow}>
                                  <Feather
                                    name="check-square"
                                    size={12}
                                    color={theme.colors.textMuted}
                                    style={{ marginRight: 6 }}
                                  />
                                  <Text
                                    numberOfLines={1}
                                    style={[
                                      styles.checklistPreviewItem,
                                      { color: theme.colors.textMuted },
                                    ]}
                                  >
                                    {item.text}
                                  </Text>
                                </View>
                              ))}
                          </View>
                        ) : (
                          <Text
                            numberOfLines={2}
                            style={[
                              styles.snippetText,
                              { color: theme.colors.textSecondary },
                            ]}
                          >
                            {summary.snippet || t.trash.noPreview}
                          </Text>
                        )}

                        {summary.firstImage && !hasImgErr ? (
                          <View
                            style={[
                              styles.imagePreviewBox,
                              isGrid && styles.imagePreviewBoxGrid,
                            ]}
                          >
                            <Image
                              source={{ uri: summary.firstImage.url }}
                              style={styles.previewImage}
                              resizeMode="cover"
                              onError={() =>
                                setFailedImages((prev) => ({
                                  ...prev,
                                  [note.id]: true,
                                }))
                              }
                            />
                            <View style={styles.imageOverlayBadge}>
                              <Feather
                                name="image"
                                size={11}
                                color="#FFFFFF"
                                style={{ marginRight: 5 }}
                              />
                              <Text style={styles.imageOverlayText}>
                                {t.trash.sketchAttached}
                              </Text>
                            </View>
                          </View>
                        ) : null}

                        {/* Bottom Action Row: Deleted Ago + Pulihkan + Permanent Delete */}
                        <View
                          style={[
                            styles.cardActionRow,
                            isGrid && styles.cardActionRowGrid,
                            { borderTopColor: theme.colors.border },
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.deletedAgoText,
                              { color: theme.colors.textMuted },
                            ]}
                          >
                            {retention.deletedAgoText}
                          </Text>

                          <View
                            style={[
                              styles.actionButtonsGroup,
                              isGrid && styles.actionButtonsGroupGrid,
                            ]}
                          >
                            <ScalePressable
                              disabled={singleFlight.isPending(`restore-${note.id}`)}
                              onPress={() =>
                                void singleFlight.run(`restore-${note.id}`, () =>
                                  onRestoreNote(note.id)
                                )
                              }
                              style={[
                                styles.restoreBtn,
                                {
                                  backgroundColor: theme.colors.primaryHighlight,
                                  opacity: singleFlight.isPending(`restore-${note.id}`)
                                    ? 0.55
                                    : 1,
                                },
                              ]}
                            >
                              <Feather
                                name="rotate-ccw"
                                size={12}
                                color={theme.colors.primaryDeep}
                                style={{ marginRight: 5 }}
                              />
                              <Text
                                style={[
                                  styles.restoreBtnText,
                                  { color: theme.colors.primaryDeep },
                                ]}
                              >
                                {t.trash.restore}
                              </Text>
                            </ScalePressable>

                            <ScalePressable
                              onPress={() =>
                                setPendingDeleteAction({ type: 'single', note })
                              }
                              style={styles.deletePermBtn}
                            >
                              <Feather
                                name="trash-2"
                                size={15}
                                color={theme.colors.danger}
                              />
                            </ScalePressable>
                          </View>
                        </View>
                      </Animated.View>
                    );
                  })}
                </View>

                {paginatedTrash.hasMore ? (
                  <ScalePressable
                    onPress={() =>
                      setVisibleCount((prev) =>
                        nextPageCount(prev, trashNotes.length, DEFAULT_PAGE_SIZE)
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
                      {t.common.loadingMore} ({paginatedTrash.remainingCount})
                    </Text>
                  </ScalePressable>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(pendingDeleteAction)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setPendingDeleteAction(null);
        }}
      >
        <DismissibleModalBackdrop
          disabled={deleting}
          onDismiss={() => setPendingDeleteAction(null)}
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
            <View
              style={[
                styles.modalIconWrap,
                { backgroundColor: theme.colors.dangerSurface },
              ]}
            >
              <Feather
                name="alert-triangle"
                size={22}
                color={theme.colors.danger}
              />
            </View>
            <Text
              style={[styles.modalTitle, { color: theme.colors.textPrimary }]}
            >
              {pendingDeleteAction?.type === 'emptyAll'
                ? t.trash.confirmEmptyTitle
                : t.trash.confirmSingleTitle}
            </Text>
            <Text
              style={[
                styles.modalDesc,
                { color: theme.colors.textSecondary },
              ]}
            >
              {pendingDeleteAction?.type === 'emptyAll'
                ? t.trash.confirmEmptyDesc
                : t.trash.confirmSingleDesc}
            </Text>
            <View style={styles.modalActions}>
              <ScalePressable
                onPress={() => {
                  if (!deleting) setPendingDeleteAction(null);
                }}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text
                  style={[
                    styles.modalBtnText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t.common.cancel}
                </Text>
              </ScalePressable>
              <ScalePressable
                disabled={deleting}
                onPress={handleConfirmPermanentDelete}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: theme.colors.danger,
                    opacity: deleting ? 0.7 : 1,
                  },
                ]}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>
                    {t.trash.confirmDeleteBtn}
                  </Text>
                )}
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
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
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
  avatarCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  headerCounterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  headerActionsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  layoutToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
  },
  layoutToggleText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  counterLabel: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.extrabold,
    letterSpacing: 0.4,
  },
  emptyTrashBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  emptyTrashBtnText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  retentionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  retentionBannerText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 17,
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 32,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 4,
  },
  emptyDesc: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  listWrap: {
    gap: 12,
  },
  trashCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  cardGrid: {
    width: '48.5%',
    minWidth: 148,
    justifyContent: 'space-between',
  },
  cardList: {
    width: '100%',
    padding: 16,
  },
  cardMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  leftMetaGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  categoryChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  categoryChipText: {
    fontSize: 10.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  retentionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  retentionBadgeText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  cardTitle: {
    fontSize: 15,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 6,
  },
  cardTitleGrid: {
    fontSize: 14,
    lineHeight: 19,
  },
  snippetText: {
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 18,
    marginBottom: 10,
  },
  checklistWrap: {
    gap: 4,
    marginBottom: 10,
  },
  checklistPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checklistPreviewItem: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
    textDecorationLine: 'line-through',
  },
  imagePreviewBox: {
    height: 110,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 12,
    backgroundColor: '#1E293B',
  },
  imagePreviewBoxGrid: {
    height: 84,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  imageOverlayBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  imageOverlayText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontFamily: FONT_FAMILIES.semibold,
  },
  cardActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  cardActionRowGrid: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
  },
  deletedAgoText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.regular,
  },
  actionButtonsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionButtonsGroupGrid: {
    justifyContent: 'space-between',
    gap: 6,
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  restoreBtnText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  deletePermBtn: {
    padding: 4,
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
  modalIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 6,
  },
  modalDesc: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 19,
    marginBottom: 18,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalBtn: {
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  modalBtnText: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
  },
});
