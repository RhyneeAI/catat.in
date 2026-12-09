import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { NotionLogo } from '../components/NotionLogo';
import { ScalePressable } from '../components/ScalePressable';
import { SkeletonBox } from '../components/SkeletonLoader';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  DEFAULT_PAGE_SIZE,
  formatRelativeTime,
  nextPageCount,
  paginateItems,
} from '../services/notesService';
import {
  NotionConnectionState,
  NotionWorkspaceTarget,
} from '../services/notionService';
import { FONT_FAMILIES } from '../theme/theme';
import { LayoutMode } from '../types/models';
import { useSingleFlight } from '../utils/actionGuard';

interface NotionHubScreenProps {
  notionConnection: NotionConnectionState;
  notionPages: NotionWorkspaceTarget[];
  notionLoading: boolean;
  initialAccountId?: string;
  layoutMode: LayoutMode;
  onToggleLayoutMode: () => void;
  onRefreshNotionPages: () => void;
  onSelectNotionPage: (page: NotionWorkspaceTarget) => void;
  onOpenProfile: () => void;
  onBack: () => void;
}

export const NotionHubScreen: React.FC<NotionHubScreenProps> = ({
  notionConnection,
  notionPages,
  notionLoading,
  initialAccountId,
  layoutMode,
  onToggleLayoutMode,
  onRefreshNotionPages,
  onSelectNotionPage,
  onOpenProfile,
  onBack,
}) => {
  const { theme } = useTheme();
  const { language, t } = useLanguage();
  const singleFlight = useSingleFlight(450);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    initialAccountId || 'all'
  );
  const [visibleCount, setVisibleCount] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    setSelectedAccountId(initialAccountId || 'all');
  }, [initialAccountId]);

  const connectedAccounts = useMemo(() => {
    if (notionConnection.accounts && notionConnection.accounts.length > 0) {
      return notionConnection.accounts;
    }
    if (notionConnection.connected && notionConnection.workspaceName) {
      return [
        {
          accountId: notionConnection.activeAccountId || 'default',
          workspaceName: notionConnection.workspaceName,
          botName: notionConnection.botName || 'CATAT.IN Integration',
          selectedTargetId: notionConnection.selectedTargetId,
          selectedTargetTitle: notionConnection.selectedTargetTitle,
          targets: notionConnection.targets,
          connectedAt: notionConnection.connectedAt || new Date().toISOString(),
        },
      ];
    }
    return [];
  }, [notionConnection]);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notionPages.filter((p) => {
      if (
        selectedAccountId !== 'all' &&
        p.accountId &&
        p.accountId !== selectedAccountId
      ) {
        return false;
      }
      if (q && !p.title.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [notionPages, searchQuery, selectedAccountId]);

  useEffect(() => {
    setVisibleCount(DEFAULT_PAGE_SIZE);
  }, [searchQuery, selectedAccountId]);

  const headerWorkspaceSubtitle = useMemo(() => {
    if (!notionConnection.connected) return null;
    if (selectedAccountId !== 'all') {
      const matched = connectedAccounts.find(
        (a) => a.accountId === selectedAccountId
      );
      if (matched?.workspaceName) return matched.workspaceName;
    }
    if (connectedAccounts.length > 1) {
      return connectedAccounts.map((acct) => acct.workspaceName).join(' · ');
    }
    return notionConnection.workspaceName;
  }, [connectedAccounts, notionConnection, selectedAccountId]);

  const paginatedPages = useMemo(
    () => paginateItems(filteredPages, visibleCount),
    [filteredPages, visibleCount]
  );

  const handleLoadMore = () => {
    if (!paginatedPages.hasMore) return;
    setVisibleCount((curr) =>
      nextPageCount(curr, filteredPages.length, DEFAULT_PAGE_SIZE)
    );
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 80) {
      handleLoadMore();
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: theme.colors.background,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.leftGroup}>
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
          <NotionLogo size={28} />
          <View style={{ flexShrink: 1 }}>
            <View style={styles.titleRow}>
              <Text
                numberOfLines={1}
                style={[styles.topTitle, { color: theme.colors.textPrimary }]}
              >
                {t.home.notionHubTitle}
              </Text>
              {notionConnection.connected ? (
                <View
                  style={[
                    styles.headerCountBadge,
                    { backgroundColor: theme.colors.chipBackground },
                  ]}
                >
                  <Text
                    style={[
                      styles.headerCountText,
                      { color: theme.colors.primaryDeep },
                    ]}
                  >
                    {filteredPages.length}
                  </Text>
                </View>
              ) : null}
            </View>
            {headerWorkspaceSubtitle ? (
              <Text
                numberOfLines={1}
                style={[styles.topSub, { color: theme.colors.textMuted }]}
              >
                {headerWorkspaceSubtitle}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.rightGroup}>
          {notionConnection.connected ? (
            <ScalePressable
              onPress={() =>
                void singleFlight.run('refresh-notion-pages', async () => {
                  onRefreshNotionPages();
                })
              }
              disabled={notionLoading}
              style={[
                styles.refreshBtn,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  borderColor: theme.colors.border,
                  opacity: notionLoading ? 0.7 : 1,
                },
              ]}
            >
              {notionLoading ? (
                <ActivityIndicator
                  size={12}
                  color={theme.colors.primaryDeep}
                />
              ) : (
                <Feather
                  name="refresh-cw"
                  size={13}
                  color={theme.colors.primaryDeep}
                />
              )}
              <Text
                style={[
                  styles.refreshBtnText,
                  { color: theme.colors.primaryDeep },
                ]}
              >
                {t.home.notionRefreshBtn}
              </Text>
            </ScalePressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        onScroll={handleScroll}
        scrollEventThrottle={100}
      >
        <View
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
            placeholder={t.home.notionSearchPlaceholder}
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
        </View>

        {connectedAccounts.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.workspaceChipsRow}
          >
            <ScalePressable
              onPress={() => setSelectedAccountId('all')}
              style={[
                styles.workspaceChip,
                {
                  backgroundColor:
                    selectedAccountId === 'all'
                      ? theme.colors.primary
                      : theme.colors.surface,
                  borderColor:
                    selectedAccountId === 'all'
                      ? theme.colors.primary
                      : theme.colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.workspaceChipText,
                  {
                    color:
                      selectedAccountId === 'all'
                        ? '#FFFFFF'
                        : theme.colors.textSecondary,
                  },
                ]}
              >
                {t.home.notionAllWorkspacesChip}
              </Text>
            </ScalePressable>

            {connectedAccounts.map((acct) => {
              const active = selectedAccountId === acct.accountId;
              return (
                <ScalePressable
                  key={acct.accountId}
                  onPress={() => setSelectedAccountId(acct.accountId)}
                  style={[
                    styles.workspaceChip,
                    {
                      backgroundColor: active
                        ? theme.colors.primary
                        : theme.colors.surface,
                      borderColor: active
                        ? theme.colors.primary
                        : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.workspaceChipText,
                      {
                        color: active ? '#FFFFFF' : theme.colors.textSecondary,
                      },
                    ]}
                  >
                    {acct.workspaceName}
                  </Text>
                </ScalePressable>
              );
            })}
          </ScrollView>
        ) : null}

        {!notionConnection.connected ? (
          <Animated.View
            entering={FadeInDown.duration(220)}
            style={[
              styles.emptyCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={{ marginBottom: 4 }}>
              <NotionLogo size={44} />
            </View>
            <Text
              style={[styles.emptyTitle, { color: theme.colors.textPrimary }]}
            >
              {t.home.notionConnectHintTitle}
            </Text>
            <Text
              style={[styles.emptyDesc, { color: theme.colors.textMuted }]}
            >
              {t.home.notionConnectHintDesc}
            </Text>
            <ScalePressable
              onPress={onOpenProfile}
              style={[
                styles.setupBtn,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Text style={styles.setupBtnText}>
                {t.home.notionOpenProfileBtn}
              </Text>
            </ScalePressable>
          </Animated.View>
        ) : notionLoading && notionPages.length === 0 ? (
          <View
            style={
              layoutMode === 'grid' ? styles.gridWrap : styles.listWrap
            }
          >
            {[0, 1, 2, 3].map((idx) => (
              <View
                key={`notion-skel-${idx}`}
                style={[
                  styles.pageCard,
                  layoutMode === 'grid' ? styles.cardGrid : styles.cardList,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    gap: 10,
                  },
                ]}
              >
                <SkeletonBox width="78%" height={16} borderRadius={6} />
                <SkeletonBox width={72} height={18} borderRadius={6} />
                <SkeletonBox width="45%" height={12} borderRadius={5} />
              </View>
            ))}
          </View>
        ) : filteredPages.length === 0 ? (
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
              style={[styles.emptyDesc, { color: theme.colors.textMuted }]}
            >
              {t.home.notionEmptyPages}
            </Text>
          </View>
        ) : (
          <View>
            <View
              style={
                layoutMode === 'grid' ? styles.gridWrap : styles.listWrap
              }
            >
              {paginatedPages.visibleItems.map((page) => (
                <ScalePressable
                  key={page.id}
                  onPress={() => onSelectNotionPage(page)}
                  style={[
                    styles.pageCard,
                    layoutMode === 'grid' ? styles.cardGrid : styles.cardList,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <View style={styles.cardTopRow}>
                    <Text style={styles.cardEmoji}>
                      {page.iconEmoji || '📄'}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.cardTitle,
                        { color: theme.colors.textPrimary },
                      ]}
                    >
                      {page.title || t.common.untitledNote}
                    </Text>
                  </View>
                  <View style={styles.badgeRow}>
                    <View
                      style={[
                        styles.badgePill,
                        {
                          backgroundColor: theme.colors.calloutBackground,
                          borderColor: theme.colors.border,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.badgeText,
                          { color: theme.colors.primaryDeep },
                        ]}
                      >
                        {page.workspaceName || t.home.notionLiveSyncBadge}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.cardFooter}>
                    <Text
                      style={[styles.cardTime, { color: theme.colors.textMuted }]}
                    >
                      {page.lastEditedTime
                        ? formatRelativeTime(
                          page.lastEditedTime,
                          new Date(),
                          language
                        )
                        : notionConnection.workspaceName || 'Notion'}
                    </Text>
                    <Feather
                      name="chevron-right"
                      size={14}
                      color={theme.colors.textMuted}
                    />
                  </View>
                </ScalePressable>
              ))}
            </View>
            {paginatedPages.hasMore ? (
              <ScalePressable
                onPress={handleLoadMore}
                style={[
                  styles.lazyFooterBtn,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.lazyFooterText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {`${t.common.loadingMore} (${paginatedPages.remainingCount})`}
                </Text>
              </ScalePressable>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    height: 60,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rightGroup: {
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
  notionLogoBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notionLogoLetter: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerCountBadge: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 7,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCountText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  topTitle: {
    fontSize: 16,
    fontFamily: FONT_FAMILIES.extrabold,
    flexShrink: 1,
  },
  topSub: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.medium,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
  },
  refreshBtnText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9999,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 46,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
  },
  workspaceChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  workspaceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1,
  },
  workspaceChipText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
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
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  largeLogoBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  largeLogoText: {
    fontSize: 20,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: FONT_FAMILIES.bold,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.regular,
    textAlign: 'center',
    lineHeight: 18,
  },
  setupBtn: {
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 9999,
  },
  setupBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  listWrap: {
    gap: 12,
  },
  pageCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  cardGrid: {
    width: '48%',
    minWidth: 148,
  },
  cardList: {
    width: '100%',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 8,
  },
  cardEmoji: {
    fontSize: 15,
    lineHeight: 19,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: FONT_FAMILIES.bold,
    lineHeight: 19,
  },
  badgeRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: FONT_FAMILIES.bold,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTime: {
    fontSize: 10.5,
    fontFamily: FONT_FAMILIES.regular,
  },
  lazyFooterBtn: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 9999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  lazyFooterText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
});
