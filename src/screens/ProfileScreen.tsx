import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather, FontAwesome5 } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ScalePressable } from '../components/ScalePressable';
import { useLanguage } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { useTheme } from '../context/ThemeContext';
import {
  fetchCurrentAuthStatus,
  getAuthRedirectUrl,
  launchOAuthFlow,
  linkGoogleAccount,
  requestEmailChange,
  updateRecoveredPassword,
  verifyEmailChangeOtp,
} from '../services/authService';
import { decodeBase64ToUint8Array } from '../services/notesService';
import {
  DEFAULT_NOTION_CONNECTION,
  NotionConnectionState,
  connectNotionWithToken,
  disconnectNotion,
  loadNotionConnection,
  refreshNotionTargets,
  selectNotionTarget,
} from '../services/notionService';
import {
  MAX_USERNAME_LENGTH,
  clampUsername,
  computeUserNoteStats,
  getInitials,
  normalizeUsername,
  updateUserProfile,
  uploadProfileAvatar,
} from '../services/profileService';
import { FONT_FAMILIES } from '../theme/theme';
import { Category, Note, UserProfile } from '../types/models';

interface ProfileScreenProps {
  profile: UserProfile;
  activeNotes: Note[];
  trashNotes: Note[];
  categories: Category[];
  onBack: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onSyncNow?: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  activeNotes,
  trashNotes,
  categories,
  onBack,
  onProfileUpdated,
  onSyncNow,
  onLogout,
}) => {
  const { theme, mode, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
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
  const [fullName, setFullName] = useState(
    clampUsername(profile.full_name || '')
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    profile.avatar_url || null
  );
  const [isEditingName, setIsEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [pendingAvatar, setPendingAvatar] =
    useState<ImagePicker.ImagePickerAsset | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [currentEmail, setCurrentEmail] = useState(profile.email || '');
  const [pendingNewEmail, setPendingNewEmail] = useState<string | null>(null);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [loadingGoogleStatus, setLoadingGoogleStatus] = useState(true);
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
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [isEditingPassword, setIsEditingPassword] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);
  const [notionState, setNotionState] = useState<NotionConnectionState>(
    DEFAULT_NOTION_CONNECTION
  );
  const [notionTokenInput, setNotionTokenInput] = useState('');
  const [showNotionToken, setShowNotionToken] = useState(false);
  const [notionBusy, setNotionBusy] = useState(false);
  const [notionNotice, setNotionNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const onProfileUpdatedRef = useRef(onProfileUpdated);
  onProfileUpdatedRef.current = onProfileUpdated;
  const pendingNewEmailRef = useRef<string | null>(pendingNewEmail);
  pendingNewEmailRef.current = pendingNewEmail;

  const stats = computeUserNoteStats(activeNotes, trashNotes, categories);
  const initials = getInitials(fullName || currentEmail);

  const fetchAuthStatusInternal = useCallback(
    async (opts?: { showGoogleSpinner?: boolean; reportEmailCheck?: boolean }) => {
      if (opts?.showGoogleSpinner) {
        setLoadingGoogleStatus(true);
      }
      if (opts?.reportEmailCheck) {
        setCheckingEmailStatus(true);
      }
      try {
        const status = await fetchCurrentAuthStatus();
        const hadPendingEmail = Boolean(pendingNewEmailRef.current);
        setGoogleConnected(status.googleConnected);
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
        // Ignore transient offline errors when checking identity metadata
      } finally {
        if (opts?.showGoogleSpinner) {
          setLoadingGoogleStatus(false);
        }
        if (opts?.reportEmailCheck) {
          setCheckingEmailStatus(false);
        }
      }
    },
    [t.profile.emailVerifiedSuccess, t.profile.stillPendingVerification]
  );

  useEffect(() => {
    void fetchAuthStatusInternal({ showGoogleSpinner: true });
    void loadNotionConnection(profile.id).then(setNotionState);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void fetchAuthStatusInternal();
      }
    });
    return () => sub.remove();
  }, [profile.id, fetchAuthStatusInternal]);

  const handleAutoSaveName = async () => {
    setIsEditingName(false);
    const trimmed = normalizeUsername(fullName) || 'Pengguna CATAT.IN';
    if (trimmed === normalizeUsername(profile.full_name || '')) {
      setFullName(trimmed);
      return;
    }
    setSavingName(true);
    setFeedback(null);
    try {
      const updated = await updateUserProfile(profile.id, {
        full_name: trimmed,
      });
      setFullName(trimmed);
      onProfileUpdated({ ...updated, email: currentEmail || profile.email });
      setFeedback(t.profile.profileSaved);
    } catch (err: unknown) {
      setFeedback(
        err instanceof Error ? err.message : 'Failed to update username.'
      );
    } finally {
      setSavingName(false);
    }
  };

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
        text: err instanceof Error ? err.message : 'Failed to request email change.',
        isError: true,
      });
    } finally {
      setEmailSaving(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!pendingNewEmail || emailSaving) return;
    setEmailSaving(true);
    setEmailNotice(null);
    try {
      await verifyEmailChangeOtp(pendingNewEmail, otpInput);
      const refreshedEmail = pendingNewEmail;
      setPendingNewEmail(null);
      setOtpInput('');
      setCurrentEmail(refreshedEmail);
      onProfileUpdated({ ...profile, email: refreshedEmail });
      setEmailNotice({ text: t.profile.emailVerifiedSuccess, isError: false });
      await fetchAuthStatusInternal();
    } catch (err: unknown) {
      setEmailNotice({
        text: err instanceof Error ? err.message : 'Invalid verification code.',
        isError: true,
      });
    } finally {
      setEmailSaving(false);
    }
  };

  const handleConnectGoogle = async () => {
    if (linkingGoogle) return;
    setLinkingGoogle(true);
    setEmailNotice(null);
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
      await fetchAuthStatusInternal({ showGoogleSpinner: false });
    } catch (err: unknown) {
      setEmailNotice({
        text: err instanceof Error ? err.message : 'Failed to connect Google account.',
        isError: true,
      });
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (savingPassword) return;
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
  };

  const handleConnectNotion = async () => {
    if (notionBusy) return;
    setNotionNotice(null);
    setNotionBusy(true);
    try {
      const next = await connectNotionWithToken(profile.id, notionTokenInput);
      setNotionState(next);
      setNotionTokenInput('');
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
  };

  const handleRefreshNotionTargets = async () => {
    if (notionBusy) return;
    setNotionNotice(null);
    setNotionBusy(true);
    try {
      const next = await refreshNotionTargets(profile.id);
      setNotionState(next);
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
  };

  const handleSelectNotionTarget = async (targetId: string) => {
    const next = await selectNotionTarget(profile.id, targetId);
    setNotionState(next);
  };

  const handleDisconnectNotion = async () => {
    if (notionBusy) return;
    setNotionBusy(true);
    try {
      const cleared = await disconnectNotion(profile.id);
      setNotionState(cleared);
      setNotionNotice({
        text: t.profile.notionDisconnectedSuccess,
        isError: false,
      });
    } finally {
      setNotionBusy(false);
    }
  };

  const handlePickAvatar = async () => {
    setFeedback(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setFeedback('Izin galeri diperlukan untuk mengganti foto profil.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]) {
      return;
    }
    setPendingAvatar(result.assets[0]);
  };

  const handleConfirmUploadAvatar = async () => {
    if (!pendingAvatar || uploadingAvatar) {
      return;
    }
    const ext = pendingAvatar.mimeType?.split('/')[1] || 'jpg';
    const fileName = pendingAvatar.fileName || `avatar_${Date.now()}.${ext}`;

    setUploadingAvatar(true);
    try {
      let fileBody: Uint8Array | ArrayBuffer;
      if (pendingAvatar.base64) {
        fileBody = decodeBase64ToUint8Array(pendingAvatar.base64);
      } else {
        const res = await fetch(pendingAvatar.uri);
        fileBody = await res.arrayBuffer();
      }
      const publicUrl = await uploadProfileAvatar(
        profile.id,
        fileName,
        fileBody,
        pendingAvatar.mimeType || 'image/jpeg'
      );
      const updated = await updateUserProfile(profile.id, {
        avatar_url: publicUrl,
      });
      setAvatarUrl(publicUrl);
      setPendingAvatar(null);
      onProfileUpdated({ ...updated, email: profile.email });
      setFeedback(t.profile.profileSaved);
    } catch (err: unknown) {
      setFeedback(
        err instanceof Error ? err.message : 'Failed to update profile photo.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Top App Bar with Logout on the Right */}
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
          {t.profile.title}
        </Text>
        <ScalePressable
          onPress={onLogout}
          style={[
            styles.navbarLogoutBtn,
            { backgroundColor: theme.colors.dangerSurface },
          ]}
        >
          <Feather name="log-out" size={13} color={theme.colors.danger} />
          <Text style={[styles.navbarLogoutText, { color: theme.colors.danger }]}>
            {t.profile.logout}
          </Text>
        </ScalePressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Hero Profile Card with Editable Avatar + Inline Pencil Name Edit */}
        <Animated.View
          entering={FadeInDown.duration(260)}
          style={[
            styles.profileCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <ScalePressable onPress={handlePickAvatar} style={styles.avatarWrap}>
            <View
              style={[
                styles.avatarLarge,
                { backgroundColor: theme.colors.primaryHighlight },
              ]}
            >
              {uploadingAvatar ? (
                <ActivityIndicator color={theme.colors.primaryDeep} />
              ) : avatarUrl ? (
                <Image
                  source={{ uri: avatarUrl }}
                  style={styles.avatarImage}
                  resizeMode="cover"
                />
              ) : (
                <Text
                  style={[
                    styles.avatarLargeText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {initials}
                </Text>
              )}
            </View>
            <View
              style={[
                styles.avatarCameraBadge,
                {
                  backgroundColor: theme.colors.primary,
                  borderColor: theme.colors.surface,
                },
              ]}
            >
              <Feather name="camera" size={12} color="#FFFFFF" />
            </View>
          </ScalePressable>

          {/* Inline Editable Full Name with 30-Char Limit & Pencil Icon */}
          {isEditingName ? (
            <View style={styles.inlineNameEditWrap}>
              <View style={styles.inlineNameEditRow}>
                <TextInput
                  value={fullName}
                  onChangeText={(text) => setFullName(clampUsername(text))}
                  maxLength={MAX_USERNAME_LENGTH}
                  autoFocus
                  returnKeyType="done"
                  onBlur={handleAutoSaveName}
                  onSubmitEditing={handleAutoSaveName}
                  placeholder={t.profile.fullName}
                  placeholderTextColor={theme.colors.textMuted}
                  style={[
                    styles.inlineNameInput,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      color: theme.colors.textPrimary,
                      borderColor: theme.colors.primary,
                    },
                  ]}
                />
                <ScalePressable
                  onPress={handleAutoSaveName}
                  style={[
                    styles.inlineSaveIconBtn,
                    { backgroundColor: theme.colors.primary },
                  ]}
                >
                  <Feather name="check" size={15} color="#FFFFFF" />
                </ScalePressable>
              </View>
              <Text
                style={[styles.usernameLimitText, { color: theme.colors.textMuted }]}
              >
                {t.profile.usernameLimitHint} ({fullName.length}/{MAX_USERNAME_LENGTH})
              </Text>
            </View>
          ) : (
            <View style={styles.inlineNameRow}>
              <Text
                style={[styles.profileName, { color: theme.colors.textPrimary }]}
              >
                {fullName || 'CATAT.IN'}
              </Text>
              <ScalePressable
                onPress={() => setIsEditingName(true)}
                style={[
                  styles.pencilEditBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                {savingName ? (
                  <ActivityIndicator size="small" color={theme.colors.primary} />
                ) : (
                  <Feather
                    name="edit-2"
                    size={13}
                    color={theme.colors.primaryDeep}
                  />
                )}
              </ScalePressable>
            </View>
          )}

          <Text style={[styles.profileEmail, { color: theme.colors.textMuted }]}>
            {currentEmail || 'user@catat.in'}
          </Text>

          <View
            style={[
              styles.cloudBadge,
              { backgroundColor: theme.colors.calloutBackground },
            ]}
          >
            <FontAwesome5
              name="cloud"
              size={11}
              color={theme.colors.primaryDeep}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.cloudBadgeText,
                { color: theme.colors.primaryDeep },
              ]}
            >
              {t.profile.cloudActive}
            </Text>
          </View>

          {feedback ? (
            <Text
              style={[
                styles.feedbackText,
                { color: theme.colors.primaryDeep },
              ]}
            >
              {feedback}
            </Text>
          ) : null}
        </Animated.View>

        {/* Simplified 2-Card Statistics: Catatan Aktif & Di Sampah */}
        <Animated.View
          entering={FadeInDown.delay(60).duration(260)}
          style={styles.statsRow}
        >
          <View
            style={[
              styles.statCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text style={[styles.statValue, { color: theme.colors.primary }]}>
              {stats.activeCount}
            </Text>
            <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
              {t.profile.activeNotes}
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text style={[styles.statValue, { color: theme.colors.danger }]}>
              {stats.trashCount}
            </Text>
            <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
              {t.profile.inTrash}
            </Text>
          </View>
        </Animated.View>

        {/* Email Change & Re-Verification Card */}
        <Animated.View
          entering={FadeInDown.delay(90).duration(260)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.accountSectionHeader}>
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
                  styles.changeEmailBtn,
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
                    styles.changeEmailBtnText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.changeEmailBtn}
                </Text>
              </ScalePressable>
            ) : null}
          </View>

          <Text
            style={[
              styles.accountSubLabel,
              { color: theme.colors.textMuted },
            ]}
          >
            {t.profile.currentEmail}
          </Text>
          <Text
            style={[styles.accountEmailValue, { color: theme.colors.textPrimary }]}
          >
            {currentEmail || 'user@catat.in'}
          </Text>

          {isEditingEmail ? (
            <View style={styles.emailEditBox}>
              <TextInput
                value={newEmailInput}
                onChangeText={setNewEmailInput}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder={t.profile.newEmailPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                style={[
                  styles.emailInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />
              <View style={styles.emailActionRow}>
                <ScalePressable
                  onPress={() => {
                    if (!emailSaving) {
                      setIsEditingEmail(false);
                      setNewEmailInput('');
                    }
                  }}
                  style={[
                    styles.emailSecondaryBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[
                      styles.emailSecondaryText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {t.common.cancel}
                  </Text>
                </ScalePressable>
                <ScalePressable
                  onPress={handleRequestEmailChange}
                  style={[
                    styles.emailPrimaryBtn,
                    {
                      backgroundColor: theme.colors.primary,
                      opacity: emailSaving ? 0.7 : 1,
                    },
                  ]}
                >
                  {emailSaving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.emailPrimaryText}>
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
                onPress={() =>
                  void fetchAuthStatusInternal({ reportEmailCheck: true })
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
                <View style={[styles.otpRow, { marginTop: 10 }]}>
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
                styles.emailNoticeText,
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

        {/* Google Connection Status Card */}
        <Animated.View
          entering={FadeInDown.delay(100).duration(260)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.googleRow}>
            <View
              style={[
                styles.googleIconBox,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Text style={styles.googleLetter}>G</Text>
            </View>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary, marginBottom: 2 },
                ]}
              >
                {t.profile.googleSectionTitle}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontFamily: FONT_FAMILIES.regular,
                  color: theme.colors.textMuted,
                }}
              >
              </Text>
            </View>
            {loadingGoogleStatus ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              <View
                style={[
                  styles.googleStatusBadge,
                  {
                    backgroundColor: googleConnected
                      ? mode === 'dark'
                        ? 'rgba(34, 197, 94, 0.18)'
                        : '#DCFCE7'
                      : theme.colors.surfaceMuted,
                    borderColor: googleConnected
                      ? '#22C55E'
                      : theme.colors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.googleStatusDot,
                    {
                      backgroundColor: googleConnected
                        ? '#16A34A'
                        : theme.colors.textMuted,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.googleStatusText,
                    {
                      color: googleConnected
                        ? mode === 'dark'
                          ? '#86EFAC'
                          : '#15803D'
                        : theme.colors.textSecondary,
                    },
                  ]}
                >
                  {googleConnected
                    ? t.profile.googleConnected
                    : t.profile.googleNotConnected}
                </Text>
              </View>
            )}
          </View>

          {!loadingGoogleStatus && !googleConnected ? (
            <ScalePressable
              onPress={handleConnectGoogle}
              style={[
                styles.connectGoogleBtn,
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
                      styles.connectGoogleText,
                      { color: theme.colors.primaryDeep },
                    ]}
                  >
                    {t.profile.googleConnectBtn}
                  </Text>
                </>
              )}
            </ScalePressable>
          ) : null}
        </Animated.View>

        {/* Notion Integration Connection Setup Card */}
        <Animated.View
          entering={FadeInDown.delay(103).duration(260)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.googleRow}>
            <View
              style={[
                styles.notionIconBox,
                {
                  backgroundColor: theme.colors.textPrimary,
                },
              ]}
            >
              <Text
                style={[styles.notionLetter, { color: theme.colors.surface }]}
              >
                N
              </Text>
            </View>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary, marginBottom: 2 },
                ]}
              >
                {t.profile.notionSectionTitle}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontFamily: FONT_FAMILIES.regular,
                  color: theme.colors.textMuted,
                }}
              >
              </Text>
            </View>
            <View
              style={[
                styles.googleStatusBadge,
                {
                  backgroundColor: notionState.connected
                    ? mode === 'dark'
                      ? 'rgba(34, 197, 94, 0.18)'
                      : '#DCFCE7'
                    : theme.colors.surfaceMuted,
                  borderColor: notionState.connected
                    ? '#22C55E'
                    : theme.colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.googleStatusDot,
                  {
                    backgroundColor: notionState.connected
                      ? '#16A34A'
                      : theme.colors.textMuted,
                  },
                ]}
              />
              <Text
                style={[
                  styles.googleStatusText,
                  {
                    color: notionState.connected
                      ? mode === 'dark'
                        ? '#86EFAC'
                        : '#15803D'
                      : theme.colors.textSecondary,
                  },
                ]}
              >
                {notionState.connected
                  ? t.profile.googleConnected
                  : t.profile.googleNotConnected}
              </Text>
            </View>
          </View>

          {notionState.connected ? (
            <View style={styles.notionConnectedBox}>
              <View
                style={[
                  styles.notionWorkspacePill,
                  { backgroundColor: theme.colors.calloutBackground },
                ]}
              >
                <Feather
                  name="layers"
                  size={13}
                  color={theme.colors.primaryDeep}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.notionWorkspaceText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.notionWorkspaceLabel}:{' '}
                  {notionState.workspaceName || 'Notion Workspace'}
                </Text>
              </View>

              <Text
                style={[
                  styles.notionTargetsTitle,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {t.profile.notionTargetsLabel}
              </Text>

              {notionState.targets.length === 0 ? (
                <Text
                  style={[
                    styles.notionNoTargetsText,
                    { color: theme.colors.textMuted },
                  ]}
                >
                  {t.profile.notionNoTargets}
                </Text>
              ) : (
                <View style={styles.notionTargetsList}>
                  {notionState.targets.map((target) => {
                    const isSelected = notionState.selectedTargetId === target.id;
                    return (
                      <ScalePressable
                        key={target.id}
                        onPress={() => handleSelectNotionTarget(target.id)}
                        style={[
                          styles.notionTargetChip,
                          {
                            backgroundColor: isSelected
                              ? theme.colors.primaryHighlight
                              : theme.colors.surfaceMuted,
                            borderColor: isSelected
                              ? theme.colors.primary
                              : theme.colors.border,
                          },
                        ]}
                      >
                        <Feather
                          name={
                            target.objectType === 'database'
                              ? 'database'
                              : 'file-text'
                          }
                          size={12}
                          color={
                            isSelected
                              ? theme.colors.primaryDeep
                              : theme.colors.textSecondary
                          }
                        />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.notionTargetText,
                            {
                              color: isSelected
                                ? theme.colors.primaryDeep
                                : theme.colors.textPrimary,
                            },
                          ]}
                        >
                          {target.title}
                        </Text>
                        {isSelected ? (
                          <Feather
                            name="check"
                            size={12}
                            color={theme.colors.primaryDeep}
                          />
                        ) : null}
                      </ScalePressable>
                    );
                  })}
                </View>
              )}

              <View style={styles.notionFooterActions}>
                <ScalePressable
                  onPress={handleRefreshNotionTargets}
                  style={[
                    styles.notionActionBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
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
                  onPress={handleDisconnectNotion}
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
          ) : (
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

              <ScalePressable
                onPress={handleConnectNotion}
                style={[
                  styles.notionConnectBtn,
                  {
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
          )}

          {notionNotice ? (
            <Text
              style={[
                styles.emailNoticeText,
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

        {/* Change Password Card */}
        <Animated.View
          entering={FadeInDown.delay(105).duration(260)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.accountSectionHeader}>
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
                  styles.changeEmailBtn,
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
                    styles.changeEmailBtnText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.auth.changePasswordBtn}
                </Text>
              </ScalePressable>
            ) : null}
          </View>

          <Text
            style={{
              fontSize: 12,
              fontFamily: FONT_FAMILIES.regular,
              color: theme.colors.textMuted,
            }}
          >
            {t.auth.passwordRuleHint}
          </Text>

          {isEditingPassword ? (
            <View style={styles.emailEditBox}>
              <TextInput
                value={newPasswordInput}
                onChangeText={setNewPasswordInput}
                placeholder={t.auth.newPasswordPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry
                style={[
                  styles.emailInput,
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
                  styles.emailInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    borderColor: theme.colors.border,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />
              <View style={styles.emailActionRow}>
                <ScalePressable
                  onPress={() => {
                    if (!savingPassword) {
                      setIsEditingPassword(false);
                      setNewPasswordInput('');
                      setConfirmPasswordInput('');
                    }
                  }}
                  style={[
                    styles.emailSecondaryBtn,
                    { backgroundColor: theme.colors.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[
                      styles.emailSecondaryText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {t.common.cancel}
                  </Text>
                </ScalePressable>
                <ScalePressable
                  onPress={handleUpdatePassword}
                  style={[
                    styles.emailPrimaryBtn,
                    {
                      backgroundColor: theme.colors.primary,
                      opacity: savingPassword ? 0.7 : 1,
                    },
                  ]}
                >
                  {savingPassword ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.emailPrimaryText}>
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
                styles.emailNoticeText,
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

        {/* Strict Offline / Online Sync Mode Card */}
        <Animated.View
          entering={FadeInDown.delay(108).duration(260)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.accountSectionHeader}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary, marginBottom: 2 },
                ]}
              >
                {t.profile.networkSectionTitle}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontFamily: FONT_FAMILIES.regular,
                  color: theme.colors.textMuted,
                }}
              >
                {t.profile.networkSectionDesc}
              </Text>
            </View>
            <View
              style={[
                styles.googleStatusBadge,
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
                  styles.googleStatusDot,
                  {
                    backgroundColor:
                      networkStatus === 'online' ? '#16A34A' : '#D97706',
                  },
                ]}
              />
              <Text
                style={[
                  styles.googleStatusText,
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

          <View style={[styles.preferenceRow, { marginTop: 6, marginBottom: 10 }]}>
            <Text
              style={{
                fontSize: 13,
                fontFamily: FONT_FAMILIES.semibold,
                color: theme.colors.textPrimary,
              }}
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
            style={{
              fontSize: 12,
              fontFamily: FONT_FAMILIES.medium,
              color:
                pendingSyncCount > 0
                  ? '#D97706'
                  : theme.colors.textSecondary,
              marginBottom: lastSyncedAt ? 4 : 10,
            }}
          >
            {pendingSyncCount > 0
              ? `${pendingSyncCount} ${t.profile.offlinePendingLabel}`
              : t.profile.allSyncedLabel}
          </Text>

          {lastSyncedAt ? (
            <Text
              style={{
                fontSize: 11,
                fontFamily: FONT_FAMILIES.regular,
                color: theme.colors.textMuted,
                marginBottom: 10,
              }}
            >
              {t.profile.lastSyncedLabel}{' '}
              {new Date(lastSyncedAt).toLocaleTimeString()}
            </Text>
          ) : null}

          <ScalePressable
            onPress={async () => {
              const online = await checkNow(true);
              if (online && onSyncNow) {
                await onSyncNow();
              }
            }}
            style={[
              styles.connectGoogleBtn,
              {
                marginTop: 2,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surfaceMuted,
                opacity: isSyncing || networkStatus === 'checking' ? 0.7 : 1,
              },
            ]}
          >
            {isSyncing || networkStatus === 'checking' ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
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
                    styles.connectGoogleText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.syncNowBtn}
                </Text>
              </>
            )}
          </ScalePressable>
        </Animated.View>

        {/* Language Preference Card (EN / ID) */}
        <Animated.View
          entering={FadeInDown.delay(110).duration(260)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.preferenceRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary, marginBottom: 2 },
                ]}
              >
                {t.profile.languageTitle}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontFamily: FONT_FAMILIES.regular,
                  color: theme.colors.textMuted,
                }}
              >
                {t.profile.languageDesc}
              </Text>
            </View>
            <View
              style={[
                styles.langSwitchContainer,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <ScalePressable
                onPress={() => setLanguage('id')}
                style={[
                  styles.langBtn,
                  language === 'id' && { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text
                  style={[
                    styles.langBtnText,
                    {
                      color:
                        language === 'id'
                          ? '#FFFFFF'
                          : theme.colors.textSecondary,
                    },
                  ]}
                >
                  ID
                </Text>
              </ScalePressable>
              <ScalePressable
                onPress={() => setLanguage('en')}
                style={[
                  styles.langBtn,
                  language === 'en' && { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text
                  style={[
                    styles.langBtnText,
                    {
                      color:
                        language === 'en'
                          ? '#FFFFFF'
                          : theme.colors.textSecondary,
                    },
                  ]}
                >
                  EN
                </Text>
              </ScalePressable>
            </View>
          </View>
        </Animated.View>

        {/* Theme Appearance Card (Light / Dark Mode) */}
        <Animated.View
          entering={FadeInDown.delay(150).duration(260)}
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.preferenceRow}>
            <View>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.textPrimary, marginBottom: 2 },
                ]}
              >
                {t.profile.darkMode}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  fontFamily: FONT_FAMILIES.regular,
                  color: theme.colors.textMuted,
                }}
              >
                {t.profile.activeThemePrefix}{' '}
                {mode === 'dark' ? 'Dark Slate' : 'Light Ice'}
              </Text>
            </View>
            <Switch
              value={mode === 'dark'}
              onValueChange={() => toggleTheme()}
              trackColor={{
                false: theme.colors.chipBackground,
                true: theme.colors.primary,
              }}
            />
          </View>
        </Animated.View>
      </ScrollView>

      {/* Cropped Avatar Preview & Explicit Save Confirmation Modal */}
      <Modal
        visible={Boolean(pendingAvatar)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!uploadingAvatar) setPendingAvatar(null);
        }}
      >
        <View style={styles.previewBackdrop}>
          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text
              style={[styles.previewTitle, { color: theme.colors.textPrimary }]}
            >
              {t.profile.avatarPreviewTitle}
            </Text>
            <Text
              style={[
                styles.previewDesc,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t.profile.avatarPreviewDesc}
            </Text>

            {pendingAvatar ? (
              <View
                style={[
                  styles.previewCircleWrap,
                  { borderColor: theme.colors.primary },
                ]}
              >
                <Image
                  source={{ uri: pendingAvatar.uri }}
                  style={styles.previewCircleImage}
                  resizeMode="cover"
                />
              </View>
            ) : null}

            <View style={styles.previewActions}>
              <ScalePressable
                onPress={() => {
                  if (!uploadingAvatar) setPendingAvatar(null);
                }}
                style={[
                  styles.previewSecondaryBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text
                  style={[
                    styles.previewSecondaryText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t.common.cancel}
                </Text>
              </ScalePressable>

              <ScalePressable
                onPress={() => {
                  if (uploadingAvatar) return;
                  setPendingAvatar(null);
                  void handlePickAvatar();
                }}
                style={[
                  styles.previewSecondaryBtn,
                  { backgroundColor: theme.colors.primaryHighlight },
                ]}
              >
                <Text
                  style={[
                    styles.previewSecondaryText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.profile.avatarRepick}
                </Text>
              </ScalePressable>

              <ScalePressable
                onPress={handleConfirmUploadAvatar}
                style={[
                  styles.previewSaveBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    opacity: uploadingAvatar ? 0.7 : 1,
                  },
                ]}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.previewSaveText}>
                    {t.profile.avatarSave}
                  </Text>
                )}
              </ScalePressable>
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
    paddingHorizontal: 14,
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
  navbarLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  navbarLogoutText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  profileCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarLarge: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarLargeText: {
    fontSize: 26,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  inlineNameEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
    width: '85%',
  },
  inlineNameInput: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
    fontFamily: FONT_FAMILIES.semibold,
    textAlign: 'center',
  },
  inlineSaveIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pencilEditBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: {
    fontSize: 18,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  profileEmail: {
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.regular,
    marginBottom: 10,
  },
  cloudBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  cloudBadgeText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
  },
  feedbackText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    marginTop: 10,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 24,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
  },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 12,
  },
  preferenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  langSwitchContainer: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  langBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  langBtnText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  previewCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
  previewTitle: {
    fontSize: 16,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 4,
    textAlign: 'center',
  },
  previewDesc: {
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.regular,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 18,
  },
  previewCircleWrap: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 3,
    overflow: 'hidden',
    marginBottom: 20,
  },
  previewCircleImage: {
    width: '100%',
    height: '100%',
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    width: '100%',
  },
  previewSecondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewSecondaryText: {
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  previewSaveBtn: {
    minWidth: 104,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewSaveText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  inlineNameEditWrap: {
    width: '88%',
    alignItems: 'center',
    marginBottom: 6,
  },
  usernameLimitText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.medium,
    marginTop: 4,
  },
  accountSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  changeEmailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  changeEmailBtnText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  accountSubLabel: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.medium,
    marginBottom: 2,
  },
  accountEmailValue: {
    fontSize: 13.5,
    fontFamily: FONT_FAMILIES.semibold,
  },
  emailEditBox: {
    marginTop: 12,
    gap: 10,
  },
  emailInput: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
  },
  emailActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  emailSecondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailSecondaryText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
  },
  emailPrimaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 116,
  },
  emailPrimaryText: {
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
  otpRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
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
  emailNoticeText: {
    marginTop: 10,
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    lineHeight: 17,
  },
  googleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  googleIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  googleLetter: {
    fontSize: 16,
    fontFamily: FONT_FAMILIES.extrabold,
    color: '#EA4335',
  },
  googleStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
  },
  googleStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  googleStatusText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  connectGoogleBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  connectGoogleText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  notionLetter: {
    fontSize: 17,
    fontFamily: FONT_FAMILIES.extrabold,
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
  notionWorkspacePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  notionWorkspaceText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  notionTargetsTitle: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.semibold,
  },
  notionNoTargetsText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
    lineHeight: 16,
  },
  notionTargetsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  notionTargetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: '100%',
  },
  notionTargetText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    flexShrink: 1,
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
});
