import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { GoogleLogo } from '../components/GoogleLogo';
import { NotionLogo } from '../components/NotionLogo';
import { ScalePressable } from '../components/ScalePressable';
import { SettingsTopBar } from '../components/SettingsTopBar';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  fetchCurrentAuthStatus,
  getAuthRedirectUrl,
  launchOAuthFlow,
  linkGoogleAccount,
} from '../services/authService';
import {
  DEFAULT_NOTION_CONNECTION,
  MAX_NOTION_ACCOUNTS,
  NotionConnectionState,
  connectNotionWithToken,
  disconnectNotion,
  loadNotionConnection,
  refreshNotionTargets,
  switchActiveNotionAccount,
} from '../services/notionService';
import { FONT_FAMILIES } from '../theme/theme';
import { useSingleFlight } from '../utils/actionGuard';

interface ConnectedServicesScreenProps {
  userId: string;
  initialGoogleConnected?: boolean;
  initialNotionConnection?: NotionConnectionState;
  onBack: () => void;
  onGoogleStatusChanged?: (connected: boolean) => void;
  onNotionChanged?: (connection: NotionConnectionState) => void;
}

export const ConnectedServicesScreen: React.FC<ConnectedServicesScreenProps> = ({
  userId,
  initialGoogleConnected = false,
  initialNotionConnection,
  onBack,
  onGoogleStatusChanged,
  onNotionChanged,
}) => {
  const { theme, mode } = useTheme();
  const { t } = useLanguage();
  const singleFlight = useSingleFlight(500);

  const [googleConnected, setGoogleConnected] = useState(initialGoogleConnected);
  const [loadingGoogleStatus, setLoadingGoogleStatus] = useState(true);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const [notionState, setNotionState] = useState<NotionConnectionState>(
    initialNotionConnection ?? DEFAULT_NOTION_CONNECTION
  );
  const [notionTokenInput, setNotionTokenInput] = useState('');
  const [showNotionToken, setShowNotionToken] = useState(false);
  const [showAddNotionForm, setShowAddNotionForm] = useState(false);
  const [notionBusy, setNotionBusy] = useState(false);
  const [notionNotice, setNotionNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const onGoogleStatusChangedRef = useRef(onGoogleStatusChanged);
  onGoogleStatusChangedRef.current = onGoogleStatusChanged;
  const onNotionChangedRef = useRef(onNotionChanged);
  onNotionChangedRef.current = onNotionChanged;

  const refreshGoogleStatus = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoadingGoogleStatus(true);
    try {
      const status = await fetchCurrentAuthStatus();
      setGoogleConnected(status.googleConnected);
      onGoogleStatusChangedRef.current?.(status.googleConnected);
    } catch {
      // Ignore transient network errors
    } finally {
      if (showSpinner) setLoadingGoogleStatus(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void refreshGoogleStatus(true);
    void loadNotionConnection(userId).then((conn) => {
      if (!active) return;
      setNotionState(conn);
      onNotionChangedRef.current?.(conn);
    });
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshGoogleStatus(false);
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [refreshGoogleStatus, userId]);

  const handleConnectGoogle = async () => {
    if (linkingGoogle) return;
    await singleFlight.run('connect-google', async () => {
      setLinkingGoogle(true);
      setGoogleNotice(null);
      try {
        const initialUrl =
          Platform.OS === 'web'
            ? undefined
            : (await Linking.getInitialURL().catch(() => null)) ?? undefined;
        const redirectTo = getAuthRedirectUrl(initialUrl);
        const data = await linkGoogleAccount(redirectTo);
        if (data?.url) {
          await launchOAuthFlow(data.url, redirectTo);
        }
        await refreshGoogleStatus(false);
      } catch (err: unknown) {
        setGoogleNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Failed to connect Google account.',
          isError: true,
        });
      } finally {
        setLinkingGoogle(false);
      }
    });
  };

  const handleConnectNotion = async () => {
    if (notionBusy) return;
    await singleFlight.run('connect-notion', async () => {
      setNotionNotice(null);
      setNotionBusy(true);
      try {
        const next = await connectNotionWithToken(userId, notionTokenInput);
        setNotionState(next);
        onNotionChangedRef.current?.(next);
        setNotionTokenInput('');
        setShowAddNotionForm(false);
        setNotionNotice({
          text: t.profile.notionConnectedSuccess,
          isError: false,
        });
      } catch (err: unknown) {
        setNotionNotice({
          text:
            err instanceof Error ? err.message : 'Failed to connect Notion.',
          isError: true,
        });
      } finally {
        setNotionBusy(false);
      }
    });
  };

  const handleRefreshNotionTargets = async (accountId?: string) => {
    if (notionBusy) return;
    await singleFlight.run(`refresh-notion-${accountId ?? 'active'}`, async () => {
      setNotionNotice(null);
      setNotionBusy(true);
      try {
        const next = await refreshNotionTargets(userId, { accountId });
        setNotionState(next);
        onNotionChangedRef.current?.(next);
      } catch (err: unknown) {
        setNotionNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Failed to refresh Notion pages.',
          isError: true,
        });
      } finally {
        setNotionBusy(false);
      }
    });
  };

  const handleSwitchActiveNotionAccount = async (accountId: string) => {
    if (notionBusy) return;
    await singleFlight.run(`switch-notion-${accountId}`, async () => {
      setNotionBusy(true);
      try {
        const next = await switchActiveNotionAccount(userId, accountId);
        setNotionState(next);
        onNotionChangedRef.current?.(next);
      } finally {
        setNotionBusy(false);
      }
    });
  };

  const handleDisconnectNotion = async (accountId?: string) => {
    if (notionBusy) return;
    await singleFlight.run(`disconnect-notion-${accountId ?? 'all'}`, async () => {
      setNotionBusy(true);
      try {
        const cleared = await disconnectNotion(
          userId,
          undefined,
          undefined,
          accountId
        );
        setNotionState(cleared);
        onNotionChangedRef.current?.(cleared);
        setNotionNotice({
          text: t.profile.notionDisconnectedSuccess,
          isError: false,
        });
      } finally {
        setNotionBusy(false);
      }
    });
  };

  const connectedNotionAccounts =
    notionState.accounts && notionState.accounts.length > 0
      ? notionState.accounts
      : notionState.connected && notionState.workspaceName
        ? [
            {
              accountId: notionState.activeAccountId || 'default',
              workspaceName: notionState.workspaceName,
              botName: notionState.botName || 'CATAT.IN Integration',
              selectedTargetId: notionState.selectedTargetId,
              selectedTargetTitle: notionState.selectedTargetTitle,
              targets: notionState.targets,
              connectedAt: notionState.connectedAt || new Date().toISOString(),
            },
          ]
        : [];
  const canAddMoreNotionAccounts =
    connectedNotionAccounts.length < MAX_NOTION_ACCOUNTS;

  const renderStatusPill = (connected: boolean) => (
    <View
      style={[
        styles.statusBadge,
        {
          backgroundColor: connected
            ? mode === 'dark'
              ? 'rgba(34, 197, 94, 0.18)'
              : '#DCFCE7'
            : theme.colors.surfaceMuted,
          borderColor: connected ? '#22C55E' : theme.colors.border,
        },
      ]}
    >
      <View
        style={[
          styles.statusDot,
          {
            backgroundColor: connected ? '#16A34A' : theme.colors.textMuted,
          },
        ]}
      />
      <Text
        style={[
          styles.statusText,
          {
            color: connected
              ? mode === 'dark'
                ? '#86EFAC'
                : '#15803D'
              : theme.colors.textSecondary,
          },
        ]}
      >
        {connected ? t.profile.googleConnected : t.profile.googleNotConnected}
      </Text>
    </View>
  );

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <SettingsTopBar
        title={t.profile.connectedServicesTitle}
        onBack={onBack}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Google Connection Status Card */}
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
          <View style={styles.serviceHeaderRow}>
            <View style={{ marginRight: 10 }}>
              <GoogleLogo size={36} withBadge />
            </View>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary },
                ]}
              >
                {t.profile.googleSectionTitle}
              </Text>
              <Text style={[styles.serviceDesc, { color: theme.colors.textMuted }]}>
                {t.profile.googleSectionDesc}
              </Text>
            </View>
            {loadingGoogleStatus ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              renderStatusPill(googleConnected)
            )}
          </View>

          {!loadingGoogleStatus && !googleConnected ? (
            <ScalePressable
              onPress={handleConnectGoogle}
              style={[
                styles.connectBtn,
                {
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.surfaceMuted,
                  opacity: linkingGoogle ? 0.65 : 1,
                },
              ]}
            >
              {linkingGoogle ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <>
                  <Feather
                    name="link"
                    size={13}
                    color={theme.colors.primaryDeep}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={[
                      styles.connectBtnText,
                      { color: theme.colors.primaryDeep },
                    ]}
                  >
                    {t.profile.googleConnectBtn}
                  </Text>
                </>
              )}
            </ScalePressable>
          ) : null}

          {googleNotice ? (
            <Text
              style={[
                styles.noticeText,
                {
                  color: googleNotice.isError
                    ? theme.colors.danger
                    : theme.colors.primaryDeep,
                },
              ]}
            >
              {googleNotice.text}
            </Text>
          ) : null}
        </Animated.View>

        {/* Notion Integration Connection Setup Card */}
        <Animated.View
          entering={FadeInDown.delay(45).duration(220)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.serviceHeaderRow}>
            <View style={{ marginRight: 10 }}>
              <NotionLogo size={36} />
            </View>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary },
                ]}
              >
                {t.profile.notionSectionTitle}
              </Text>
              <Text style={[styles.serviceDesc, { color: theme.colors.textMuted }]}>
                {t.profile.notionSectionDesc}
              </Text>
            </View>
            <View
              style={[
                styles.notionSlotPill,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <Text
                style={[
                  styles.notionSlotText,
                  { color: theme.colors.primaryDeep },
                ]}
              >
                {`${connectedNotionAccounts.length}/${MAX_NOTION_ACCOUNTS}`}
              </Text>
            </View>
          </View>

          {connectedNotionAccounts.length > 0 ? (
            <View style={styles.notionConnectedBox}>
              {connectedNotionAccounts.map((acct) => {
                const isDefaultAcct =
                  acct.accountId === notionState.activeAccountId ||
                  connectedNotionAccounts.length === 1;
                return (
                  <View
                    key={acct.accountId}
                    style={[
                      styles.notionAccountItem,
                      {
                        backgroundColor: theme.colors.surfaceMuted,
                        borderColor: isDefaultAcct
                          ? theme.colors.primary
                          : theme.colors.border,
                      },
                    ]}
                  >
                    <View style={styles.notionAccountHeader}>
                      <View
                        style={[
                          styles.notionWorkspacePill,
                          { backgroundColor: theme.colors.calloutBackground },
                        ]}
                      >
                        <Feather
                          name="layers"
                          size={12}
                          color={theme.colors.primaryDeep}
                          style={{ marginRight: 5 }}
                        />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.notionWorkspaceText,
                            { color: theme.colors.primaryDeep },
                          ]}
                        >
                          {acct.workspaceName || 'Notion Workspace'}
                        </Text>
                      </View>
                      {isDefaultAcct ? (
                        <View
                          style={[
                            styles.defaultAccountPill,
                            { backgroundColor: theme.colors.primaryHighlight },
                          ]}
                        >
                          <Text
                            style={[
                              styles.defaultAccountText,
                              { color: theme.colors.primaryDeep },
                            ]}
                          >
                            {t.profile.notionActiveUploadBadge}
                          </Text>
                        </View>
                      ) : (
                        <ScalePressable
                          disabled={notionBusy}
                          onPress={() =>
                            void handleSwitchActiveNotionAccount(acct.accountId)
                          }
                          style={[
                            styles.defaultAccountPill,
                            { backgroundColor: theme.colors.surface },
                          ]}
                        >
                          <Text
                            style={[
                              styles.defaultAccountText,
                              { color: theme.colors.textSecondary },
                            ]}
                          >
                            {t.profile.notionSetDefaultBtn}
                          </Text>
                        </ScalePressable>
                      )}
                    </View>

                    <View style={styles.notionFooterActions}>
                      <ScalePressable
                        disabled={notionBusy}
                        onPress={() => void handleRefreshNotionTargets(acct.accountId)}
                        style={[
                          styles.notionActionBtn,
                          { backgroundColor: theme.colors.surface },
                        ]}
                      >
                        {notionBusy ? (
                          <ActivityIndicator
                            size="small"
                            color={theme.colors.primary}
                          />
                        ) : (
                          <>
                            <Feather
                              name="refresh-cw"
                              size={12}
                              color={theme.colors.primaryDeep}
                              style={{ marginRight: 5 }}
                            />
                            <Text
                              style={[
                                styles.notionActionText,
                                { color: theme.colors.primaryDeep },
                              ]}
                            >
                              {t.profile.notionRefreshBtn}
                            </Text>
                          </>
                        )}
                      </ScalePressable>

                      <ScalePressable
                        disabled={notionBusy}
                        onPress={() => void handleDisconnectNotion(acct.accountId)}
                        style={[
                          styles.notionActionBtn,
                          { backgroundColor: theme.colors.dangerSurface },
                        ]}
                      >
                        <Feather
                          name="x-circle"
                          size={12}
                          color={theme.colors.danger}
                          style={{ marginRight: 5 }}
                        />
                        <Text
                          style={[
                            styles.notionActionText,
                            { color: theme.colors.danger },
                          ]}
                        >
                          {t.profile.notionDisconnectBtn}
                        </Text>
                      </ScalePressable>
                    </View>
                  </View>
                );
              })}

              {canAddMoreNotionAccounts ? (
                !showAddNotionForm ? (
                  <ScalePressable
                    onPress={() => setShowAddNotionForm(true)}
                    style={[
                      styles.connectBtn,
                      {
                        marginTop: 2,
                        borderColor: theme.colors.border,
                        backgroundColor: theme.colors.surfaceMuted,
                      },
                    ]}
                  >
                    <Feather
                      name="plus-circle"
                      size={13}
                      color={theme.colors.primaryDeep}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      style={[
                        styles.connectBtnText,
                        { color: theme.colors.primaryDeep },
                      ]}
                    >
                      {t.profile.notionAddAccountBtn}
                    </Text>
                  </ScalePressable>
                ) : null
              ) : (
                <Text
                  style={[
                    styles.notionLimitHint,
                    { color: theme.colors.textMuted },
                  ]}
                >
                  {t.profile.notionFreePlanLimit}
                </Text>
              )}
            </View>
          ) : null}

          {connectedNotionAccounts.length === 0 ||
          (canAddMoreNotionAccounts && showAddNotionForm) ? (
            <View style={styles.notionSetupBox}>
              <View
                style={[
                  styles.notionGuideBox,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.notionGuideTitle,
                    { color: theme.colors.textPrimary },
                  ]}
                >
                  {t.profile.notionSetupGuideTitle}
                </Text>
                <Text
                  style={[
                    styles.notionGuideStep,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t.profile.notionSetupStep1}
                </Text>
                <Text
                  style={[
                    styles.notionGuideStep,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t.profile.notionSetupStep2}
                </Text>
                <Text
                  style={[
                    styles.notionGuideStep,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t.profile.notionSetupStep3}
                </Text>
              </View>

              <View
                style={[
                  styles.notionTokenInputRow,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <TextInput
                  value={notionTokenInput}
                  onChangeText={setNotionTokenInput}
                  placeholder={t.profile.notionTokenPlaceholder}
                  placeholderTextColor={theme.colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry={!showNotionToken}
                  style={[
                    styles.notionTokenInput,
                    { color: theme.colors.textPrimary },
                  ]}
                />
                <ScalePressable
                  onPress={() => setShowNotionToken((prev) => !prev)}
                  style={{ paddingHorizontal: 8 }}
                >
                  <Feather
                    name={showNotionToken ? 'eye-off' : 'eye'}
                    size={15}
                    color={theme.colors.textMuted}
                  />
                </ScalePressable>
              </View>

              <View style={styles.notionFooterActions}>
                {connectedNotionAccounts.length > 0 ? (
                  <ScalePressable
                    disabled={notionBusy}
                    onPress={() => {
                      setShowAddNotionForm(false);
                      setNotionTokenInput('');
                    }}
                    style={[
                      styles.notionActionBtn,
                      { backgroundColor: theme.colors.surfaceMuted },
                    ]}
                  >
                    <Text
                      style={[
                        styles.notionActionText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {t.common.cancel}
                    </Text>
                  </ScalePressable>
                ) : null}

                <ScalePressable
                  disabled={notionBusy}
                  onPress={handleConnectNotion}
                  style={[
                    styles.notionConnectBtn,
                    {
                      flex: 2,
                      backgroundColor: theme.colors.primary,
                      opacity: notionBusy ? 0.7 : 1,
                    },
                  ]}
                >
                  {notionBusy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Feather
                        name="link-2"
                        size={14}
                        color="#FFFFFF"
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.notionConnectBtnText}>
                        {t.profile.notionConnectBtn}
                      </Text>
                    </>
                  )}
                </ScalePressable>
              </View>
            </View>
          ) : null}

          {notionNotice ? (
            <Text
              style={[
                styles.noticeText,
                {
                  color: notionNotice.isError
                    ? theme.colors.danger
                    : theme.colors.primaryDeep,
                },
              ]}
            >
              {notionNotice.text}
            </Text>
          ) : null}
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
    marginBottom: 16,
  },
  serviceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 2,
  },
  serviceDesc: {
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
  connectBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  connectBtnText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionSetupBox: {
    marginTop: 12,
    gap: 10,
  },
  notionGuideBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  notionGuideTitle: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 2,
  },
  notionGuideStep: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 16,
  },
  notionTokenInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingLeft: 12,
  },
  notionTokenInput: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.regular,
  },
  notionConnectBtn: {
    height: 40,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notionConnectBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionConnectedBox: {
    marginTop: 12,
    gap: 10,
  },
  notionSlotPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  notionSlotText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionAccountItem: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  notionAccountHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  defaultAccountPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  defaultAccountText: {
    fontSize: 10.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionLimitHint: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.medium,
    textAlign: 'center',
  },
  notionWorkspacePill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  notionWorkspaceText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionFooterActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  notionActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
  },
  notionActionText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  noticeText: {
    marginTop: 10,
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    lineHeight: 17,
  },
});
