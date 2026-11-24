import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather, FontAwesome5 } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ScalePressable } from '../components/ScalePressable';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  computeUserNoteStats,
  getInitials,
  updateUserProfile,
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
  onLogout: () => Promise<void>;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  activeNotes,
  trashNotes,
  categories,
  onBack,
  onProfileUpdated,
  onLogout,
}) => {
  const { theme, mode, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [fullName, setFullName] = useState(profile.full_name || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const stats = computeUserNoteStats(activeNotes, trashNotes, categories);
  const initials = getInitials(fullName || profile.email);

  const handleSaveProfile = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateUserProfile(profile.id, {
        full_name: fullName.trim() || 'Pengguna CATAT.IN',
      });
      onProfileUpdated({ ...updated, email: profile.email });
      setFeedback(t.profile.profileSaved);
    } catch (err: unknown) {
      setFeedback(
        err instanceof Error ? err.message : 'Gagal memperbarui profil.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Top App Bar */}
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
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Hero Profile Card */}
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
          <View
            style={[
              styles.avatarLarge,
              { backgroundColor: theme.colors.primaryHighlight },
            ]}
          >
            <Text
              style={[
                styles.avatarLargeText,
                { color: theme.colors.primaryDeep },
              ]}
            >
              {initials}
            </Text>
          </View>

          <Text style={[styles.profileName, { color: theme.colors.textPrimary }]}>
            {fullName || 'Pengguna CATAT.IN'}
          </Text>
          <Text style={[styles.profileEmail, { color: theme.colors.textMuted }]}>
            {profile.email || 'user@catat.in'}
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
        </Animated.View>

        {/* Note Statistics Grid */}
        <Animated.View
          entering={FadeInDown.delay(60).duration(260)}
          style={styles.statsGrid}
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
            <Text style={[styles.statValue, { color: theme.colors.primaryDeep }]}>
              {stats.pinnedCount}
            </Text>
            <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
              {t.profile.pinnedNotes}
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
            <Text style={[styles.statValue, { color: theme.colors.textPrimary }]}>
              {stats.categoryCount}
            </Text>
            <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
              {t.profile.categories}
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

        {/* Edit Profile Information */}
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
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            {t.profile.accountInfo}
          </Text>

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

          <Text style={[styles.fieldLabel, { color: theme.colors.textSecondary }]}>
            {t.profile.fullName}
          </Text>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder={t.profile.fullName}
            placeholderTextColor={theme.colors.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.surfaceMuted,
                color: theme.colors.textPrimary,
              },
            ]}
          />

          <ScalePressable
            onPress={handleSaveProfile}
            disabled={saving}
            style={[
              styles.saveBtn,
              { backgroundColor: theme.colors.primary },
            ]}
          >
            <Text style={styles.saveBtnText}>
              {saving ? t.profile.saving : t.profile.saveChanges}
            </Text>
          </ScalePressable>
        </Animated.View>

        {/* Language Preference Card (EN / ID) */}
        <Animated.View
          entering={FadeInDown.delay(140).duration(260)}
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
          entering={FadeInDown.delay(180).duration(260)}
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

        {/* Logout Card */}
        <ScalePressable
          onPress={onLogout}
          style={[
            styles.logoutButton,
            {
              backgroundColor: theme.colors.dangerSurface,
              borderColor: theme.colors.danger,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name="log-out" size={16} color={theme.colors.danger} />
            <Text style={[styles.logoutButtonText, { color: theme.colors.danger }]}>
              {t.profile.logout}
            </Text>
          </View>
        </ScalePressable>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  avatarLarge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarLargeText: {
    fontSize: 24,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  profileName: {
    fontSize: 18,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 2,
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
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 16,
  },
  statCard: {
    width: '48.5%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 22,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 11.5,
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
  feedbackText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    marginBottom: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    marginBottom: 6,
  },
  input: {
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
    marginBottom: 12,
  },
  saveBtn: {
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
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
  logoutButton: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  logoutButtonText: {
    fontSize: 13.5,
    fontFamily: FONT_FAMILIES.extrabold,
  },
});
