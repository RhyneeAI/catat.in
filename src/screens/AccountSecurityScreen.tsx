import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ScalePressable } from '../components/ScalePressable';
import { SettingsTopBar } from '../components/SettingsTopBar';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  fetchCurrentAuthStatus,
  requestEmailChange,
  updateRecoveredPassword,
  verifyEmailChangeOtp,
} from '../services/authService';
import {
  DeviceRecord,
  MAX_DEVICES_PER_ACCOUNT,
  fetchRegisteredDevices,
  getOrCreateInstallationDevice,
  removeRegisteredDevice,
} from '../services/deviceService';
import { formatRelativeTime } from '../services/notesService';
import { FONT_FAMILIES } from '../theme/theme';
import { UserProfile } from '../types/models';
import { useSingleFlight } from '../utils/actionGuard';

interface AccountSecurityScreenProps {
  profile: UserProfile;
  initialDevices?: DeviceRecord[];
  onBack: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onDevicesChanged?: (devices: DeviceRecord[]) => void;
}

export const AccountSecurityScreen: React.FC<AccountSecurityScreenProps> = ({
  profile,
  initialDevices,
  onBack,
  onProfileUpdated,
  onDevicesChanged,
}) => {
  const { theme } = useTheme();
  const { language, t } = useLanguage();
  const singleFlight = useSingleFlight(500);

  const [currentEmail, setCurrentEmail] = useState(profile.email || '');
  const [pendingNewEmail, setPendingNewEmail] = useState<string | null>(null);
  const [checkingEmailStatus, setCheckingEmailStatus] = useState(false);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [showOtpEntry, setShowOtpEntry] = useState(false);
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailNotice, setEmailNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const [isEditingPassword, setIsEditingPassword] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const [devices, setDevices] = useState<DeviceRecord[]>(initialDevices ?? []);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>('');
  const [loadingDevices, setLoadingDevices] = useState<boolean>(
    !initialDevices || initialDevices.length === 0
  );
  const [removingDeviceId, setRemovingDeviceId] = useState<string | null>(null);
  const [deviceNotice, setDeviceNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const onProfileUpdatedRef = useRef(onProfileUpdated);
  onProfileUpdatedRef.current = onProfileUpdated;
  const onDevicesChangedRef = useRef(onDevicesChanged);
  onDevicesChangedRef.current = onDevicesChanged;
  const pendingNewEmailRef = useRef<string | null>(pendingNewEmail);
  pendingNewEmailRef.current = pendingNewEmail;

  const fetchAuthStatusInternal = useCallback(
    async (opts?: { reportEmailCheck?: boolean }) => {
      if (opts?.reportEmailCheck) {
        setCheckingEmailStatus(true);
      }
      try {
        const status = await fetchCurrentAuthStatus();
        const hadPendingEmail = Boolean(pendingNewEmailRef.current);
        setPendingNewEmail(status.pendingNewEmail);

        if (opts?.reportEmailCheck) {
          setEmailNotice({
            text: status.pendingNewEmail
              ? t.profile.stillPendingVerification
              : t.profile.emailVerifiedSuccess,
            isError: false,
          });
        } else if (hadPendingEmail && !status.pendingNewEmail) {
          setEmailNotice({
            text: t.profile.emailVerifiedSuccess,
            isError: false,
          });
        }

        if (status.email) {
          setCurrentEmail(status.email);
          if (status.email !== profileRef.current.email) {
            onProfileUpdatedRef.current({
              ...profileRef.current,
              email: status.email,
            });
          }
        }
      } catch {
        // Ignore transient offline errors
      } finally {
        if (opts?.reportEmailCheck) {
          setCheckingEmailStatus(false);
        }
      }
    },
    [t.profile.emailVerifiedSuccess, t.profile.stillPendingVerification]
  );

  const refreshDevicesList = useCallback(async () => {
    try {
      const [localDev, list] = await Promise.all([
        getOrCreateInstallationDevice(),
        fetchRegisteredDevices(profile.id),
      ]);
      setCurrentDeviceId(localDev.deviceId);
      setDevices(list);
      onDevicesChangedRef.current?.(list);
    } catch {
      // Keep cached/initial device list if offline
    } finally {
      setLoadingDevices(false);
    }
  }, [profile.id]);

  useEffect(() => {
    void fetchAuthStatusInternal();
    void refreshDevicesList();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void fetchAuthStatusInternal();
        void refreshDevicesList();
      }
    });
    return () => sub.remove();
  }, [fetchAuthStatusInternal, refreshDevicesList]);

  const handleRequestEmailChange = async () => {
    if (emailSaving) return;
    const trimmed = newEmailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailNotice({ text: t.profile.invalidEmailError, isError: true });
      return;
    }
    if (currentEmail && trimmed === currentEmail.trim().toLowerCase()) {
      setEmailNotice({ text: t.profile.sameEmailError, isError: true });
      return;
    }
    await singleFlight.run('request-email-change', async () => {
      setEmailSaving(true);
      setEmailNotice(null);
      try {
        await requestEmailChange(trimmed, currentEmail);
        setPendingNewEmail(trimmed);
        setIsEditingEmail(false);
        setNewEmailInput('');
        setOtpInput('');
        setEmailNotice({ text: t.profile.emailChangeSent, isError: false });
      } catch (err: unknown) {
        setEmailNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Failed to request email change.',
          isError: true,
        });
      } finally {
        setEmailSaving(false);
      }
    });
  };

  const handleVerifyEmailOtp = async () => {
    if (!pendingNewEmail || emailSaving) return;
    await singleFlight.run('verify-email-otp', async () => {
      setEmailSaving(true);
      setEmailNotice(null);
      try {
        await verifyEmailChangeOtp(pendingNewEmail, otpInput);
        const refreshedEmail = pendingNewEmail;
        setPendingNewEmail(null);
        setOtpInput('');
        setCurrentEmail(refreshedEmail);
        onProfileUpdated({ ...profile, email: refreshedEmail });
        setEmailNotice({
          text: t.profile.emailVerifiedSuccess,
          isError: false,
        });
        await fetchAuthStatusInternal();
      } catch (err: unknown) {
        setEmailNotice({
          text:
            err instanceof Error
              ? err.message
              : 'Invalid verification code.',
          isError: true,
        });
      } finally {
        setEmailSaving(false);
      }
    });
  };

  const handleUpdatePassword = async () => {
    if (savingPassword) return;
    await singleFlight.run('update-password', async () => {
      setPasswordNotice(null);
      setSavingPassword(true);
      try {
        await updateRecoveredPassword(newPasswordInput, confirmPasswordInput);
        setNewPasswordInput('');
        setConfirmPasswordInput('');
        setIsEditingPassword(false);
        setPasswordNotice({
          text: t.profile.profileSaved,
          isError: false,
        });
      } catch (err: unknown) {
        setPasswordNotice({
          text:
            err instanceof Error ? err.message : 'Failed to update password.',
          isError: true,
        });
      } finally {
        setSavingPassword(false);
      }
    });
  };

  const handleRemoveDevice = async (device: DeviceRecord) => {
    if (removingDeviceId || device.deviceId === currentDeviceId) return;
    await singleFlight.run(`remove-device-${device.deviceId}`, async () => {
      setRemovingDeviceId(device.deviceId);
      setDeviceNotice(null);
      try {
        const remaining = await removeRegisteredDevice(
          profile.id,
          device.deviceId
        );
        setDevices(remaining);
        onDevicesChanged?.(remaining);
        setDeviceNotice({
          text: t.profile.deviceRemovedNotice,
          isError: false,
        });
      } catch (err: unknown) {
        setDeviceNotice({
          text:
            err instanceof Error ? err.message : 'Failed to remove device.',
          isError: true,
        });
      } finally {
        setRemovingDeviceId(null);
      }
    });
  };

  const renderPlatformIcon = (platform: string) => {
    if (platform === 'web') return 'globe';
    return 'smartphone';
  };

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <SettingsTopBar title={t.profile.accountSecurityTitle} onBack={onBack} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Email Change & Re-Verification Card */}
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
          <View style={styles.sectionHeaderRow}>
            <Text
              style={[
                styles.sectionTitle,
                { color: theme.colors.textPrimary, marginBottom: 0 },
              ]}
            >
              {t.profile.emailSectionTitle}
            </Text>
            {!isEditingEmail ? (
              <ScalePressable
                onPress={() => {
                  setIsEditingEmail(true);
                  setEmailNotice(null);
                }}
                style={[
                  styles.pillActionBtn,
                  { backgroundColor: theme.colors.primaryHighlight },
                ]}
              >
                <Feather
                  name="mail"
                  size={12}
                  color={theme.colors.primaryDeep}
                  style={{ marginRight: 5 }}
                />
                <Text
                  style={[
                    styles.pillActionText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.changeEmailBtn}
                </Text>
              </ScalePressable>
            ) : null}
          </View>

          <Text style={[styles.subLabel, { color: theme.colors.textMuted }]}>
            {t.profile.currentEmail}
          </Text>
          <Text style={[styles.emailValue, { color: theme.colors.textPrimary }]}>
            {currentEmail || 'user@catat.in'}
          </Text>

          {isEditingEmail ? (
            <View style={styles.formBox}>
              <TextInput
                value={newEmailInput}
                onChangeText={setNewEmailInput}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder={t.profile.newEmailPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                style={[
                  styles.textInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />
              <View style={styles.formActionRow}>
                <ScalePressable
                  onPress={() => {
                    if (!emailSaving) {
                      setIsEditingEmail(false);
                      setNewEmailInput('');
                    }
                  }}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {t.common.cancel}
                  </Text>
                </ScalePressable>
                <ScalePressable
                  disabled={emailSaving}
                  onPress={handleRequestEmailChange}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: theme.colors.primary,
                      opacity: emailSaving ? 0.7 : 1,
                    },
                  ]}
                >
                  {emailSaving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {t.profile.sendVerificationBtn}
                    </Text>
                  )}
                </ScalePressable>
              </View>
            </View>
          ) : null}

          {pendingNewEmail ? (
            <View
              style={[
                styles.pendingVerifyBox,
                {
                  backgroundColor: theme.colors.calloutBackground,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View style={styles.pendingVerifyHeader}>
                <Feather
                  name="shield"
                  size={14}
                  color={theme.colors.primaryDeep}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.pendingVerifyTitle,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.pendingVerificationTitle}: {pendingNewEmail}
                </Text>
              </View>
              <Text
                style={[
                  styles.pendingVerifyDesc,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {t.profile.pendingVerificationDesc}
              </Text>

              <ScalePressable
                disabled={checkingEmailStatus}
                onPress={() =>
                  void singleFlight.run('check-email-status', () =>
                    fetchAuthStatusInternal({ reportEmailCheck: true })
                  )
                }
                style={[
                  styles.primaryCheckStatusBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    opacity: checkingEmailStatus ? 0.7 : 1,
                  },
                ]}
              >
                {checkingEmailStatus ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Feather
                      name="refresh-cw"
                      size={13}
                      color="#FFFFFF"
                      style={{ marginRight: 6 }}
                    />
                    <Text style={styles.primaryCheckStatusText}>
                      {t.profile.refreshStatusBtn}
                    </Text>
                  </>
                )}
              </ScalePressable>

              <ScalePressable
                onPress={() => setShowOtpEntry((prev) => !prev)}
                style={styles.refreshStatusLink}
              >
                <Text
                  style={[
                    styles.refreshStatusText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.showOtpToggle}
                </Text>
              </ScalePressable>

              {showOtpEntry ? (
                <View style={styles.otpRow}>
                  <TextInput
                    value={otpInput}
                    onChangeText={setOtpInput}
                    keyboardType="number-pad"
                    maxLength={8}
                    placeholder={t.profile.otpPlaceholder}
                    placeholderTextColor={theme.colors.textMuted}
                    style={[
                      styles.otpInput,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                        color: theme.colors.textPrimary,
                      },
                    ]}
                  />
                  <ScalePressable
                    disabled={emailSaving || otpInput.trim().length < 6}
                    onPress={handleVerifyEmailOtp}
                    style={[
                      styles.verifyOtpBtn,
                      {
                        backgroundColor: theme.colors.primaryDeep,
                        opacity:
                          emailSaving || otpInput.trim().length < 6 ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text style={styles.verifyOtpBtnText}>
                      {t.profile.verifyOtpBtn}
                    </Text>
                  </ScalePressable>
                </View>
              ) : null}
            </View>
          ) : null}

          {emailNotice ? (
            <Text
              style={[
                styles.noticeText,
                {
                  color: emailNotice.isError
                    ? theme.colors.danger
                    : theme.colors.primaryDeep,
                },
              ]}
            >
              {emailNotice.text}
            </Text>
          ) : null}
        </Animated.View>

        {/* Change Password Card */}
        <Animated.View
          entering={FadeInDown.delay(40).duration(220)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text
              style={[
                styles.sectionTitle,
                { color: theme.colors.textPrimary, marginBottom: 0 },
              ]}
            >
              {t.auth.changePasswordTitle}
            </Text>
            {!isEditingPassword ? (
              <ScalePressable
                onPress={() => {
                  setIsEditingPassword(true);
                  setPasswordNotice(null);
                }}
                style={[
                  styles.pillActionBtn,
                  { backgroundColor: theme.colors.primaryHighlight },
                ]}
              >
                <Feather
                  name="key"
                  size={12}
                  color={theme.colors.primaryDeep}
                  style={{ marginRight: 5 }}
                />
                <Text
                  style={[
                    styles.pillActionText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.auth.changePasswordBtn}
                </Text>
              </ScalePressable>
            ) : null}
          </View>

          <Text style={[styles.hintText, { color: theme.colors.textMuted }]}>
            {t.auth.passwordRuleHint}
          </Text>

          {isEditingPassword ? (
            <View style={styles.formBox}>
              <TextInput
                value={newPasswordInput}
                onChangeText={setNewPasswordInput}
                placeholder={t.auth.newPasswordPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry
                style={[
                  styles.textInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />
              <TextInput
                value={confirmPasswordInput}
                onChangeText={setConfirmPasswordInput}
                placeholder={t.auth.confirmPasswordPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry
                style={[
                  styles.textInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />
              <View style={styles.formActionRow}>
                <ScalePressable
                  onPress={() => {
                    if (!savingPassword) {
                      setIsEditingPassword(false);
                      setNewPasswordInput('');
                      setConfirmPasswordInput('');
                    }
                  }}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[
                      styles.secondaryBtnText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {t.common.cancel}
                  </Text>
                </ScalePressable>
                <ScalePressable
                  disabled={savingPassword}
                  onPress={handleUpdatePassword}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: theme.colors.primary,
                      opacity: savingPassword ? 0.7 : 1,
                    },
                  ]}
                >
                  {savingPassword ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {t.auth.savePassword}
                    </Text>
                  )}
                </ScalePressable>
              </View>
            </View>
          ) : null}

          {passwordNotice ? (
            <Text
              style={[
                styles.noticeText,
                {
                  color: passwordNotice.isError
                    ? theme.colors.danger
                    : theme.colors.primaryDeep,
                },
              ]}
            >
              {passwordNotice.text}
            </Text>
          ) : null}
        </Animated.View>

        {/* Active Devices Card (Max 2 Devices) */}
        <Animated.View
          entering={FadeInDown.delay(80).duration(220)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary, marginBottom: 2 },
                ]}
              >
                {t.profile.devicesSectionTitle}
              </Text>
              <Text style={[styles.hintText, { color: theme.colors.textMuted }]}>
                {t.profile.devicesSectionDesc}
              </Text>
            </View>
            <View
              style={[
                styles.deviceCountPill,
                { backgroundColor: theme.colors.calloutBackground },
              ]}
            >
              <Text
                style={[
                  styles.deviceCountText,
                  { color: theme.colors.primaryDeep },
                ]}
              >
                {`${devices.length}/${MAX_DEVICES_PER_ACCOUNT}`}
              </Text>
            </View>
          </View>

          {loadingDevices ? (
            <ActivityIndicator
              size="small"
              color={theme.colors.primary}
              style={{ marginTop: 12 }}
            />
          ) : (
            <View style={styles.devicesList}>
              {devices.map((dev) => {
                const isCurrent = dev.deviceId === currentDeviceId;
                const isRemoving = removingDeviceId === dev.deviceId;
                return (
                  <View
                    key={dev.deviceId}
                    style={[
                      styles.deviceRow,
                      {
                        backgroundColor: theme.colors.surfaceMuted,
                        borderColor: isCurrent
                          ? theme.colors.primary
                          : theme.colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.deviceIconBox,
                        { backgroundColor: theme.colors.surface },
                      ]}
                    >
                      <Feather
                        name={renderPlatformIcon(dev.platform)}
                        size={16}
                        color={theme.colors.primaryDeep}
                      />
                    </View>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <View style={styles.deviceNameRow}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.deviceName,
                            { color: theme.colors.textPrimary },
                          ]}
                        >
                          {dev.deviceName}
                        </Text>
                        {isCurrent ? (
                          <View
                            style={[
                              styles.currentDevicePill,
                              { backgroundColor: theme.colors.primaryHighlight },
                            ]}
                          >
                            <Text
                              style={[
                                styles.currentDeviceText,
                                { color: theme.colors.primaryDeep },
                              ]}
                            >
                              {t.profile.currentDeviceBadge}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.deviceMeta,
                          { color: theme.colors.textMuted },
                        ]}
                      >
                        {`${dev.platform.toUpperCase()} · ${t.profile.deviceLastActive} ${formatRelativeTime(dev.lastActiveAt, new Date(), language)}`}
                      </Text>
                    </View>
                    {!isCurrent ? (
                      <ScalePressable
                        disabled={Boolean(removingDeviceId)}
                        onPress={() => void handleRemoveDevice(dev)}
                        style={[
                          styles.removeDeviceBtn,
                          {
                            backgroundColor: theme.colors.dangerSurface,
                            opacity: isRemoving ? 0.65 : 1,
                          },
                        ]}
                      >
                        {isRemoving ? (
                          <ActivityIndicator
                            size="small"
                            color={theme.colors.danger}
                          />
                        ) : (
                          <Text
                            style={[
                              styles.removeDeviceText,
                              { color: theme.colors.danger },
                            ]}
                          >
                            {t.profile.removeDeviceBtn}
                          </Text>
                        )}
                      </ScalePressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          {deviceNotice ? (
            <Text
              style={[
                styles.noticeText,
                {
                  color: deviceNotice.isError
                    ? theme.colors.danger
                    : theme.colors.primaryDeep,
                },
              ]}
            >
              {deviceNotice.text}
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
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 12,
  },
  pillActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  pillActionText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  subLabel: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.medium,
    marginBottom: 2,
  },
  emailValue: {
    fontSize: 13.5,
    fontFamily: FONT_FAMILIES.semibold,
  },
  hintText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
  },
  formBox: {
    marginTop: 12,
    gap: 10,
  },
  textInput: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
  },
  formActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
  },
  primaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 116,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  pendingVerifyBox: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  pendingVerifyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  pendingVerifyTitle: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  pendingVerifyDesc: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 16,
    marginBottom: 10,
  },
  primaryCheckStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 9,
  },
  primaryCheckStatusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  refreshStatusLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 10,
  },
  refreshStatusText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  otpRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  otpInput: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.semibold,
  },
  verifyOtpBtn: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyOtpBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  noticeText: {
    marginTop: 10,
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    lineHeight: 17,
  },
  deviceCountPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  deviceCountText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  devicesList: {
    gap: 10,
    marginTop: 4,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  deviceIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  deviceNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  deviceName: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
    flexShrink: 1,
  },
  currentDevicePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  currentDeviceText: {
    fontSize: 10,
    fontFamily: FONT_FAMILIES.bold,
  },
  deviceMeta: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.regular,
  },
  removeDeviceBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  removeDeviceText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
});
