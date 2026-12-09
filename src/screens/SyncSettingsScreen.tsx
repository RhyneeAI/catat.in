import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ScalePressable } from '../components/ScalePressable';
import { SettingsTopBar } from '../components/SettingsTopBar';
import { useLanguage } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { useTheme } from '../context/ThemeContext';
import { FONT_FAMILIES } from '../theme/theme';
import { useSingleFlight } from '../utils/actionGuard';

interface SyncSettingsScreenProps {
  onBack: () => void;
  onSyncNow?: () => Promise<void>;
}

export const SyncSettingsScreen: React.FC<SyncSettingsScreenProps> = ({
  onBack,
  onSyncNow,
}) => {
  const { theme, mode } = useTheme();
  const { t } = useLanguage();
  const singleFlight = useSingleFlight(500);
  const {
    status: networkStatus,
    forcedOffline,
    pendingSyncCount,
    isSyncing,
    lastSyncedAt,
    lastLatencyMs,
    setForcedOffline,
    checkNow,
  } = useNetwork();
  const [syncingNow, setSyncingNow] = useState(false);
  const syncingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isBusy = syncingNow || isSyncing || networkStatus === 'checking';

  const handlePressSyncNow = async () => {
    if (syncingRef.current || isBusy) return;
    syncingRef.current = true;
    setSyncingNow(true);
    try {
      await singleFlight.run('sync-now', async () => {
        const online = await checkNow(true);
        if (online && onSyncNow) {
          await onSyncNow();
        }
      });
    } finally {
      syncingRef.current = false;
      if (mountedRef.current) {
        setSyncingNow(false);
      }
    }
  };

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <SettingsTopBar title={t.profile.syncSettingsTitle} onBack={onBack} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Animated.View
          entering={FadeInDown.duration(220)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary },
                ]}
              >
                {t.profile.networkSectionTitle}
              </Text>
              <Text style={[styles.descText, { color: theme.colors.textMuted }]}>
                {t.profile.networkSectionDesc}
              </Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    networkStatus === 'online'
                      ? mode === 'dark'
                        ? 'rgba(34, 197, 94, 0.18)'
                        : '#DCFCE7'
                      : '#FEF3C7',
                  borderColor:
                    networkStatus === 'online' ? '#22C55E' : '#F59E0B',
                },
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      networkStatus === 'online' ? '#16A34A' : '#D97706',
                  },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      networkStatus === 'online'
                        ? mode === 'dark'
                          ? '#86EFAC'
                          : '#15803D'
                        : '#92400E',
                  },
                ]}
              >
                {networkStatus === 'checking'
                  ? t.home.statusChecking
                  : networkStatus === 'online'
                    ? `${t.home.statusOnline}${
                        lastLatencyMs !== null ? ` · ${lastLatencyMs}ms` : ''
                      }`
                    : t.home.statusOffline}
              </Text>
            </View>
          </View>

          <View style={styles.toggleRow}>
            <Text
              style={[styles.toggleLabel, { color: theme.colors.textPrimary }]}
            >
              {t.profile.offlineModeToggle}
            </Text>
            <Switch
              value={forcedOffline}
              onValueChange={(val) => void setForcedOffline(val)}
              trackColor={{
                false: theme.colors.chipBackground,
                true: '#F59E0B',
              }}
            />
          </View>

          <Text
            style={[
              styles.pendingText,
              {
                color:
                  pendingSyncCount > 0
                    ? '#D97706'
                    : theme.colors.textSecondary,
                marginBottom: lastSyncedAt ? 4 : 12,
              },
            ]}
          >
            {pendingSyncCount > 0
              ? `${pendingSyncCount} ${t.profile.offlinePendingLabel}`
              : t.profile.allSyncedLabel}
          </Text>

          {lastSyncedAt ? (
            <Text
              style={[
                styles.lastSyncedText,
                { color: theme.colors.textMuted },
              ]}
            >
              {t.profile.lastSyncedLabel}{' '}
              {new Date(lastSyncedAt).toLocaleTimeString()}
            </Text>
          ) : null}

          <ScalePressable
            disabled={isBusy}
            onPress={() => void handlePressSyncNow()}
            style={[
              styles.syncBtn,
              {
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surfaceMuted,
                opacity: isBusy ? 0.65 : 1,
              },
            ]}
          >
            {isBusy ? (
              <>
                <ActivityIndicator
                  size="small"
                  color={theme.colors.primary}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.syncBtnText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.syncingNowBtn}
                </Text>
              </>
            ) : (
              <>
                <Feather
                  name="refresh-cw"
                  size={13}
                  color={theme.colors.primaryDeep}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.syncBtnText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.syncNowBtn}
                </Text>
              </>
            )}
          </ScalePressable>
        </Animated.View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 2,
  },
  descText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 10,
  },
  toggleLabel: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.semibold,
  },
  pendingText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.medium,
  },
  lastSyncedText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.regular,
    marginBottom: 12,
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  syncBtnText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
});
