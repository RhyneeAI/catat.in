import React, { useMemo, useState } from 'react';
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
import { useTheme } from '../context/ThemeContext';
import {
  filterAndSplitNotes,
  formatRelativeTime,
  getNotePrimaryBadge,
  summarizeNoteCard,
} from '../services/notesService';
import {
  resolveBadgeColors,
  resolveNoteCardBackground,
} from '../theme/theme';
import { Category, LayoutMode, Note } from '../types/models';

interface HomeNotesScreenProps {
  notes: Note[];
  categories: Category[];
  layoutMode: LayoutMode;
  onToggleLayoutMode: () => void;
  onSelectNote: (note: Note) => void;
  onCreateNote: () => void;
  onTogglePinNote: (note: Note) => void;
  onMoveNote: (
    noteId: string,
    section: 'pinned' | 'others',
    direction: 'prev' | 'next'
  ) => void;
  onCreateCategory: (name: string) => Promise<void>;
  onNavigateTab: (tab: 'notes' | 'compose' | 'trash' | 'profile') => void;
  userInitials?: string;
}

export const HomeNotesScreen: React.FC<HomeNotesScreenProps> = ({
  notes,
  categories,
  layoutMode,
  onToggleLayoutMode,
  onSelectNote,
  onCreateNote,
  onTogglePinNote,
  onMoveNote,
  onCreateCategory,
  onNavigateTab,
  userInitials = 'CI',
}) => {
  const { theme, mode } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [reorderMode, setReorderMode] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const { pinned, others } = useMemo(
    () =>
      filterAndSplitNotes(notes, {
        searchQuery,
        categoryName: selectedCategory,
      }),
    [notes, searchQuery, selectedCategory]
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
    await onCreateCategory(newCategoryName.trim());
    setSelectedCategory(newCategoryName.trim());
    setNewCategoryName('');
    setCategoryModalVisible(false);
  };

  const renderNoteCard = (
    note: Note,
    section: 'pinned' | 'others',
    index: number,
    totalInSection: number
  ) => {
    const summary = summarizeNoteCard(note);
    const cardBg = resolveNoteCardBackground(note.color_tint, mode);
    const badge = getNotePrimaryBadge(note);
    const badgeColors = resolveBadgeColors(badge.variant, mode);
    const hasFailedImg = Boolean(failedImages[note.id]);

    return (
      <Pressable
        key={note.id}
        onPress={() => onSelectNote(note)}
        style={[
          styles.noteCard,
          layoutMode === 'grid' ? styles.noteCardGrid : styles.noteCardList,
          {
            backgroundColor: cardBg,
            borderColor: reorderMode ? theme.colors.primary : theme.colors.border,
          },
        ]}
      >
        {/* Reorder Controls when Reorder Mode is active */}
        {reorderMode ? (
          <View
            style={[
              styles.cardReorderBar,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Pressable
              onPress={() => onMoveNote(note.id, section, 'prev')}
              disabled={index === 0}
              style={{ opacity: index === 0 ? 0.35 : 1, paddingHorizontal: 6 }}
            >
              <Text style={{ color: theme.colors.primaryDeep, fontWeight: '800' }}>
                {layoutMode === 'grid' ? '←' : '↑'}
              </Text>
            </Pressable>
            <Text style={{ fontSize: 10, color: theme.colors.textMuted }}>
              Pindah
            </Text>
            <Pressable
              onPress={() => onMoveNote(note.id, section, 'next')}
              disabled={index === totalInSection - 1}
              style={{
                opacity: index === totalInSection - 1 ? 0.35 : 1,
                paddingHorizontal: 6,
              }}
            >
              <Text style={{ color: theme.colors.primaryDeep, fontWeight: '800' }}>
                {layoutMode === 'grid' ? '→' : '↓'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Card Header: Title + Pin */}
        <View style={styles.cardHeaderRow}>
          <Text
            numberOfLines={2}
            style={[styles.cardTitle, { color: theme.colors.textPrimary }]}
          >
            {note.title || 'Catatan Tanpa Judul'}
          </Text>
          <Pressable
            onPress={() => onTogglePinNote(note)}
            hitSlop={8}
            style={styles.pinButton}
          >
            <Text
              style={{
                fontSize: 13,
                color: note.is_pinned
                  ? theme.colors.primaryDeep
                  : theme.colors.textMuted,
              }}
            >
              📌
            </Text>
          </Pressable>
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
              {badge.name}
            </Text>
          </View>
        </View>

        {/* Image Thumbnail Preview if available */}
        {summary.firstImage && !hasFailedImg ? (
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
        <View style={styles.cardPreviewArea}>
          {summary.checklistItems.length > 0 ? (
            summary.checklistItems.map((item) => (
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
                    <Text style={styles.miniCheckmark}>✓</Text>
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
                      textDecorationLine: item.checked ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {item.text}
                </Text>
              </View>
            ))
          ) : summary.bulletItems.length > 0 ? (
            summary.bulletItems.map((bullet, idx) => (
              <Text
                key={idx}
                numberOfLines={2}
                style={[styles.bulletText, { color: theme.colors.textSecondary }]}
              >
                • {bullet}
              </Text>
            ))
          ) : (
            <Text
              numberOfLines={4}
              style={[styles.snippetText, { color: theme.colors.textSecondary }]}
            >
              {summary.snippet || 'Ketuk untuk mulai menulis...'}
            </Text>
          )}
        </View>

        {/* Card Footer: Timestamp + Type Indicator */}
        <View style={styles.cardFooterRow}>
          <Text style={[styles.timestampText, { color: theme.colors.textMuted }]}>
            {formatRelativeTime(note.updated_at)}
          </Text>
          <Text style={[styles.footerIcon, { color: theme.colors.textMuted }]}>
            {summary.checklistItems.length > 0
              ? '☑'
              : summary.firstImage
              ? '🖼'
              : '📄'}
          </Text>
        </View>
      </Pressable>
    );
  };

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
        <Text style={[styles.topBarTitle, { color: theme.colors.textPrimary }]}>
          HOME<Text style={{ color: theme.colors.primary }}>NOTES</Text>
        </Text>
        <View style={styles.topBarActions}>
          <Pressable
            onPress={() => setReorderMode((prev) => !prev)}
            style={[
              styles.reorderTopBtn,
              {
                backgroundColor: reorderMode
                  ? theme.colors.primary
                  : theme.colors.surfaceMuted,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: reorderMode ? '#FFFFFF' : theme.colors.primaryDeep,
              }}
            >
              {reorderMode ? '✓ Selesai' : '⇅ Urutkan'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onNavigateTab('profile')}
            style={[
              styles.avatarCircle,
              { backgroundColor: theme.colors.primaryHighlight },
            ]}
          >
            <Text style={[styles.avatarText, { color: theme.colors.primaryDeep }]}>
              {userInitials}
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Search & Layout Toggle Bar */}
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Text style={[styles.searchIcon, { color: theme.colors.textMuted }]}>
            🔍
          </Text>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Cari catatan, checklist, label..."
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.searchInput, { color: theme.colors.textPrimary }]}
          />
          <Pressable
            onPress={onToggleLayoutMode}
            style={[
              styles.layoutToggleBtn,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Text
              style={[
                styles.layoutToggleText,
                { color: theme.colors.primaryDeep },
              ]}
            >
              {layoutMode === 'grid' ? '⊞ Grid' : '☰ List'}
            </Text>
          </Pressable>
        </View>

        {/* Horizontal Category Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          {categoryChips.map((chip) => {
            const active = selectedCategory === chip;
            return (
              <Pressable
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
                  {chip}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => setCategoryModalVisible(true)}
            style={[
              styles.filterChip,
              {
                backgroundColor: theme.colors.surfaceMuted,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.filterChipText,
                { color: theme.colors.primaryDeep },
              ]}
            >
              + Kategori
            </Text>
          </Pressable>

          <View
            style={[
              styles.syncedBadge,
              { backgroundColor: theme.colors.calloutBackground },
            ]}
          >
            <Text
              style={[
                styles.syncedBadgeText,
                { color: theme.colors.primaryDeep },
              ]}
            >
              ☁ Tersinkron
            </Text>
          </View>
        </ScrollView>

        {/* PINNED Section */}
        {pinned.length > 0 ? (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text
                style={[
                  styles.sectionHeaderTitle,
                  { color: theme.colors.primaryDeep },
                ]}
              >
                📌 PINNED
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
            <View
              style={
                layoutMode === 'grid' ? styles.gridWrap : styles.listWrap
              }
            >
              {pinned.map((note, idx) =>
                renderNoteCard(note, 'pinned', idx, pinned.length)
              )}
            </View>
          </View>
        ) : null}

        {/* LAINNYA Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text
              style={[
                styles.sectionHeaderTitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              LAINNYA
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
                Belum ada catatan
              </Text>
              <Text
                style={[
                  styles.emptyStateDesc,
                  { color: theme.colors.textMuted },
                ]}
              >
                Ketuk tombol + di kanan bawah untuk membuat catatan baru.
              </Text>
            </View>
          ) : (
            <View
              style={
                layoutMode === 'grid' ? styles.gridWrap : styles.listWrap
              }
            >
              {others.map((note, idx) =>
                renderNoteCard(note, 'others', idx, others.length)
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating Action Button (+) */}
      <Pressable
        onPress={onCreateNote}
        style={[styles.fab, { backgroundColor: theme.colors.primary }]}
      >
        <Text style={styles.fabIcon}>+</Text>
      </Pressable>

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
        <Pressable
          onPress={() => onNavigateTab('notes')}
          style={styles.bottomNavItem}
        >
          <Text style={{ fontSize: 16, color: theme.colors.primary }}>☰</Text>
          <Text
            style={[
              styles.bottomNavLabel,
              { color: theme.colors.primary, fontWeight: '700' },
            ]}
          >
            Notes
          </Text>
        </Pressable>

        <Pressable
          onPress={() => onCreateNote()}
          style={styles.bottomNavItem}
        >
          <Text style={{ fontSize: 16, color: theme.colors.textMuted }}>✎</Text>
          <Text
            style={[styles.bottomNavLabel, { color: theme.colors.textMuted }]}
          >
            Compose
          </Text>
        </Pressable>

        <Pressable
          onPress={() => onNavigateTab('trash')}
          style={styles.bottomNavItem}
        >
          <Text style={{ fontSize: 16, color: theme.colors.textMuted }}>🗑</Text>
          <Text
            style={[styles.bottomNavLabel, { color: theme.colors.textMuted }]}
          >
            Trash
          </Text>
        </Pressable>
      </View>

      {/* Add Category Modal */}
      <Modal
        visible={categoryModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCategoryModalVisible(false)}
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
              Tambah Kategori Baru
            </Text>
            <TextInput
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              placeholder="Mis. Skripsi, Desain, Keuangan..."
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
                onPress={() => setCategoryModalVisible(false)}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text style={{ color: theme.colors.textSecondary }}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={handleAddCategory}
                style={[
                  styles.modalBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  Simpan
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
    height: 60,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reorderTopBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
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
    fontWeight: '800',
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
  searchIcon: {
    fontSize: 14,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
  },
  layoutToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginLeft: 8,
  },
  layoutToggleText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 16,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  syncedBadge: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
  },
  syncedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sectionBlock: {
    marginBottom: 20,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionHeaderTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  sectionCountBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  sectionCountText: {
    fontSize: 10,
    fontWeight: '800',
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  listWrap: {
    flexDirection: 'column',
    gap: 12,
  },
  noteCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
  },
  noteCardGrid: {
    width: '48.5%',
  },
  noteCardList: {
    width: '100%',
  },
  cardReorderBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginBottom: 8,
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
    fontWeight: '700',
    lineHeight: 19,
    marginRight: 6,
  },
  pinButton: {
    padding: 2,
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
    fontWeight: '700',
  },
  cardThumbnail: {
    width: '100%',
    height: 76,
    borderRadius: 10,
    marginBottom: 8,
  },
  cardPreviewArea: {
    minHeight: 48,
    marginBottom: 10,
    gap: 5,
  },
  checklistRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniCheckbox: {
    width: 13,
    height: 13,
    borderRadius: 3,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  miniCheckmark: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
  },
  checklistText: {
    flex: 1,
    fontSize: 11.5,
  },
  bulletText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  snippetText: {
    fontSize: 12,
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
  },
  footerIcon: {
    fontSize: 12,
  },
  emptyStateBox: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
  },
  emptyStateTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptyStateDesc: {
    fontSize: 12,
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
  fabIcon: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '600',
    lineHeight: 30,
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
    marginTop: 2,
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
