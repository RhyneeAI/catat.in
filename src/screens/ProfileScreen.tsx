import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { DismissibleModalBackdrop } from '../components/DismissibleModalBackdrop';
import { ScalePressable } from '../components/ScalePressable';
import { useLanguage } from '../context/LanguageContext';
import { useNetwork } from '../context/NetworkContext';
import { useTheme } from '../context/ThemeContext';
import { MAX_DEVICES_PER_ACCOUNT } from '../services/deviceService';
import { decodeBase64ToUint8Array } from '../services/notesService';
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
import { useSingleFlight } from '../utils/actionGuard';

interface ProfileScreenProps {
  profile: UserProfile;
  activeNotes: Note[];
  trashNotes: Note[];
  categories: Category[];
  activeDeviceCount?: number;
  connectedServicesCount?: number;
  onBack: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onOpenAccountSecurity: () => void;
  onOpenConnectedServices: () => void;
  onOpenSyncSettings: () => void;
  onLogout: () => Promise<void>;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  activeNotes,
  trashNotes,
  categories,
  activeDeviceCount = 1,
  connectedServicesCount = 0,
  onBack,
  onProfileUpdated,
  onOpenAccountSecurity,
  onOpenConnectedServices,
  onOpenSyncSettings,
  onLogout,
}) => {
  const { theme, mode, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const singleFlight = useSingleFlight(500);
  const {
    status: networkStatus,
    forcedOffline,
    pendingSyncCount,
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
  const [greetingIndex] = useState(() => Math.floor(Math.random() * 5));

  useEffect(() => {
    setFullName(clampUsername(profile.full_name || ''));
    setAvatarUrl(profile.avatar_url || null);
  }, [profile.avatar_url, profile.full_name]);

  const currentEmail = profile.email || '';
  const stats = computeUserNoteStats(activeNotes, trashNotes, categories);
  const initials = getInitials(fullName || currentEmail);

  const handleAutoSaveName = async () => {
    setIsEditingName(false);
    const trimmed = normalizeUsername(fullName) || 'Pengguna CATAT.IN';
    if (trimmed === normalizeUsername(profile.full_name || '')) {
      setFullName(trimmed);
      return;
    }
    await singleFlight.run('save-name', async () => {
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
    });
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
    await singleFlight.run('upload-avatar', async () => {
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
    });
  };

  const syncStatusLabel = forcedOffline
    ? t.home.statusOffline
    : networkStatus === 'checking'
      ? t.home.statusChecking
      : networkStatus === 'online'
        ? t.home.statusOnline
        : t.home.statusOffline;

  const isSyncHealthy = !forcedOffline && networkStatus === 'online';

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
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
          <Feather
            name="chevron-left"
            size={24}
            color={theme.colors.textPrimary}
          />
        </ScalePressable>
        <Text style={[styles.topBarTitle, { color: theme.colors.textPrimary }]}>
          {t.profile.title}
        </Text>
        <ScalePressable
          disabled={singleFlight.isPending('logout')}
          onPress={() => void singleFlight.run('logout', () => onLogout())}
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
          entering={FadeInDown.duration(240)}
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
                style={[
                  styles.usernameLimitText,
                  { color: theme.colors.textMuted },
                ]}
              >
                {t.profile.usernameLimitHint} ({fullName.length}/
                {MAX_USERNAME_LENGTH})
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
            <Feather
              name="smile"
              size={12}
              color={theme.colors.primaryDeep}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.cloudBadgeText,
                { color: theme.colors.primaryDeep },
              ]}
            >
              {
                t.profile.greetingMessages[
                  greetingIndex % t.profile.greetingMessages.length
                ]
              }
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

        {/* Simplified 2-Card Statistics: Active Notes & In Trash */}
        <Animated.View
          entering={FadeInDown.delay(45).duration(240)}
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

        {/* Group 1: Quick Preferences (Language & Theme) */}
        <Animated.View entering={FadeInDown.delay(75).duration(240)}>
          <Text
            style={[
              styles.groupHeaderLabel,
              { color: theme.colors.textMuted },
            ]}
          >
            {t.profile.menuPrefsSection}
          </Text>
          <View
            style={[
              styles.groupedCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            {/* Language Switch Row */}
            <View style={styles.preferenceRow}>
              <View style={styles.rowLeftIconText}>
                <View
                  style={[
                    styles.menuIconWrap,
                    { backgroundColor: theme.colors.calloutBackground },
                  ]}
                >
                  <Feather
                    name="globe"
                    size={16}
                    color={theme.colors.primaryDeep}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.rowTitle,
                      { color: theme.colors.textPrimary },
                    ]}
                  >
                    {t.profile.languageTitle}
                  </Text>
                  <Text
                    style={[styles.rowSub, { color: theme.colors.textMuted }]}
                  >
                    {t.profile.languageDesc}
                  </Text>
                </View>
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

            <View
              style={[
                styles.divider,
                { backgroundColor: theme.colors.border },
              ]}
            />

            {/* Dark Mode Toggle Row */}
            <View style={styles.preferenceRow}>
              <View style={styles.rowLeftIconText}>
                <View
                  style={[
                    styles.menuIconWrap,
                    { backgroundColor: theme.colors.calloutBackground },
                  ]}
                >
                  <Feather
                    name={mode === 'dark' ? 'moon' : 'sun'}
                    size={16}
                    color={theme.colors.primaryDeep}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.rowTitle,
                      { color: theme.colors.textPrimary },
                    ]}
                  >
                    {t.profile.darkMode}
                  </Text>
                  <Text
                    style={[styles.rowSub, { color: theme.colors.textMuted }]}
                  >
                    {t.profile.activeThemePrefix}{' '}
                    {mode === 'dark' ? 'Dark Slate' : 'Light Ice'}
                  </Text>
                </View>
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
          </View>
        </Animated.View>

        {/* Group 2: Navigation Hub to Sub-screens */}
        <Animated.View entering={FadeInDown.delay(105).duration(240)}>
          <Text
            style={[
              styles.groupHeaderLabel,
              { color: theme.colors.textMuted },
            ]}
          >
            {t.profile.menuSettingsSection}
          </Text>
          <View
            style={[
              styles.groupedCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            {/* 1. Account & Security */}
            <ScalePressable
              onPress={onOpenAccountSecurity}
              style={styles.navMenuRow}
            >
              <View
                style={[
                  styles.menuIconWrap,
                  { backgroundColor: theme.colors.calloutBackground },
                ]}
              >
                <Feather
                  name="shield"
                  size={16}
                  color={theme.colors.primaryDeep}
                />
              </View>
              <View style={styles.navMenuTextCol}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.textPrimary }]}
                >
                  {t.profile.accountSecurityTitle}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.rowSub, { color: theme.colors.textMuted }]}
                >
                  {currentEmail || t.profile.accountSecurityDesc}
                </Text>
              </View>
              <View
                style={[
                  styles.menuBadgePill,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text
                  style={[
                    styles.menuBadgeText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {`${activeDeviceCount}/${MAX_DEVICES_PER_ACCOUNT}`}
                </Text>
              </View>
              <Feather
                name="chevron-right"
                size={18}
                color={theme.colors.textMuted}
              />
            </ScalePressable>

            <View
              style={[
                styles.divider,
                { backgroundColor: theme.colors.border },
              ]}
            />

            {/* 2. Connected Services */}
            <ScalePressable
              onPress={onOpenConnectedServices}
              style={styles.navMenuRow}
            >
              <View
                style={[
                  styles.menuIconWrap,
                  { backgroundColor: theme.colors.calloutBackground },
                ]}
              >
                <Feather
                  name="link-2"
                  size={16}
                  color={theme.colors.primaryDeep}
                />
              </View>
              <View style={styles.navMenuTextCol}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.textPrimary }]}
                >
                  {t.profile.connectedServicesTitle}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.rowSub, { color: theme.colors.textMuted }]}
                >
                  {t.profile.connectedServicesDesc}
                </Text>
              </View>
              <View
                style={[
                  styles.menuBadgePill,
                  {
                    backgroundColor:
                      connectedServicesCount > 0
                        ? mode === 'dark'
                          ? 'rgba(34, 197, 94, 0.18)'
                          : '#DCFCE7'
                        : theme.colors.surfaceMuted,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.menuBadgeText,
                    {
                      color:
                        connectedServicesCount > 0
                          ? mode === 'dark'
                            ? '#86EFAC'
                            : '#15803D'
                          : theme.colors.textSecondary,
                    },
                  ]}
                >
                  {`${connectedServicesCount} ${t.profile.servicesConnectedSuffix}`}
                </Text>
              </View>
              <Feather
                name="chevron-right"
                size={18}
                color={theme.colors.textMuted}
              />
            </ScalePressable>

            <View
              style={[
                styles.divider,
                { backgroundColor: theme.colors.border },
              ]}
            />

            {/* 3. Sync & Offline */}
            <ScalePressable
              onPress={onOpenSyncSettings}
              style={styles.navMenuRow}
            >
              <View
                style={[
                  styles.menuIconWrap,
                  { backgroundColor: theme.colors.calloutBackground },
                ]}
              >
                <Feather
                  name={isSyncHealthy ? 'cloud' : 'cloud-off'}
                  size={16}
                  color={theme.colors.primaryDeep}
                />
              </View>
              <View style={styles.navMenuTextCol}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.textPrimary }]}
                >
                  {t.profile.syncSettingsTitle}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.rowSub, { color: theme.colors.textMuted }]}
                >
                  {pendingSyncCount > 0
                    ? `${pendingSyncCount} ${t.profile.offlinePendingLabel}`
                    : t.profile.syncSettingsDesc}
                </Text>
              </View>
              <View
                style={[
                  styles.menuBadgePill,
                  {
                    backgroundColor: isSyncHealthy
                      ? mode === 'dark'
                        ? 'rgba(34, 197, 94, 0.18)'
                        : '#DCFCE7'
                      : '#FEF3C7',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.menuBadgeText,
                    {
                      color: isSyncHealthy
                        ? mode === 'dark'
                          ? '#86EFAC'
                          : '#15803D'
                        : '#92400E',
                    },
                  ]}
                >
                  {syncStatusLabel}
                </Text>
              </View>
              <Feather
                name="chevron-right"
                size={18}
                color={theme.colors.textMuted}
              />
            </ScalePressable>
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
        <DismissibleModalBackdrop
          disabled={uploadingAvatar}
          onDismiss={() => setPendingAvatar(null)}
          style={styles.previewBackdrop}
        >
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
                disabled={uploadingAvatar}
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
  inlineNameEditWrap: {
    width: '88%',
    alignItems: 'center',
    marginBottom: 6,
  },
  inlineNameEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
    width: '100%',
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
  usernameLimitText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.medium,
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
    marginBottom: 18,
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
  groupHeaderLabel: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.extrabold,
    letterSpacing: 0.7,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  groupedCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 18,
  },
  preferenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  rowLeftIconText: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 13.5,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 1,
  },
  rowSub: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
  },
  divider: {
    height: 1,
    marginLeft: 46,
  },
  navMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  navMenuTextCol: {
    flex: 1,
  },
  menuBadgePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  menuBadgeText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.bold,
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
});
