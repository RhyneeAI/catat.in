import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather, FontAwesome5 } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as WebBrowser from 'expo-web-browser';
import { ScalePressable } from '../components/ScalePressable';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  AuthTabMode,
  changePasswordWithCredentials,
  requestPasswordResetOtp,
  signInWithEmail,
  signInWithGoogleOAuth,
  signUpWithEmail,
  verifyOtpAndUpdatePassword,
} from '../services/authService';
import { FONT_FAMILIES } from '../theme/theme';

interface AuthScreenProps {
  onAuthenticated: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const { theme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [tab, setTab] = useState<AuthTabMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const [forgotModalVisible, setForgotModalVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLinkSent, setResetLinkSent] = useState(false);
  const [showResetOtp, setShowResetOtp] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  const [changePwdExpanded, setChangePwdExpanded] = useState(false);
  const [changeEmail, setChangeEmail] = useState('');
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [changeNewPassword, setChangeNewPassword] = useState('');
  const [changeConfirmPassword, setChangeConfirmPassword] = useState('');
  const [changePwdLoading, setChangePwdLoading] = useState(false);
  const [changePwdNotice, setChangePwdNotice] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const handleSubmit = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      if (tab === 'login') {
        await signInWithEmail(email, password);
        onAuthenticated();
      } else {
        const res = await signUpWithEmail(
          email,
          password,
          fullName,
          undefined,
          confirmPassword
        );
        if (res.session) {
          onAuthenticated();
        } else {
          setInfoMessage('Pendaftaran berhasil! Silakan masuk dengan akun Anda.');
          setTab('login');
          setConfirmPassword('');
        }
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Terjadi kesalahan autentikasi.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setLoading(true);
    try {
      const data = await signInWithGoogleOAuth();
      if (data?.url) {
        await WebBrowser.openAuthSessionAsync(
          data.url,
          'catatin://auth/callback'
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memulai autentikasi Google OAuth.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetLink = async () => {
    setResetFeedback(null);
    setResetLoading(true);
    try {
      await requestPasswordResetOtp(resetEmail || email);
      setResetLinkSent(true);
      setResetFeedback(t.auth.resetLinkSentDesc);
    } catch (err: unknown) {
      setResetFeedback(
        err instanceof Error ? err.message : 'Gagal mengirim email pemulihan.'
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyResetOtp = async () => {
    setResetFeedback(null);
    setResetLoading(true);
    try {
      await verifyOtpAndUpdatePassword(
        resetEmail || email,
        otpCode,
        newPassword,
        undefined,
        confirmResetPassword
      );
      setForgotModalVisible(false);
      setResetLinkSent(false);
      setShowResetOtp(false);
      setOtpCode('');
      setNewPassword('');
      setConfirmResetPassword('');
      setInfoMessage('Kata sandi berhasil diperbarui.');
      onAuthenticated();
    } catch (err: unknown) {
      setResetFeedback(
        err instanceof Error ? err.message : 'Verifikasi OTP gagal.'
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handleChangePassword = async () => {
    if (changePwdLoading) return;
    setChangePwdNotice(null);
    setChangePwdLoading(true);
    try {
      const targetEmail = (changeEmail || email).trim();
      await changePasswordWithCredentials(
        targetEmail,
        currentPasswordInput,
        changeNewPassword,
        changeConfirmPassword
      );
      setCurrentPasswordInput('');
      setChangeNewPassword('');
      setChangeConfirmPassword('');
      setChangePwdExpanded(false);
      setInfoMessage(t.auth.changePasswordSuccess);
    } catch (err: unknown) {
      setChangePwdNotice({
        text: err instanceof Error ? err.message : 'Gagal mengubah password.',
        isError: true,
      });
    } finally {
      setChangePwdLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      {/* Top Right EN / ID Language Switch */}
      <View style={styles.topLangRow}>
        <View
          style={[
            styles.topLangSwitch,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <ScalePressable
            onPress={() => setLanguage('id')}
            style={[
              styles.topLangBtn,
              language === 'id' && { backgroundColor: theme.colors.primary },
            ]}
          >
            <Text
              style={[
                styles.topLangText,
                {
                  color:
                    language === 'id' ? '#FFFFFF' : theme.colors.textSecondary,
                },
              ]}
            >
              ID
            </Text>
          </ScalePressable>
          <ScalePressable
            onPress={() => setLanguage('en')}
            style={[
              styles.topLangBtn,
              language === 'en' && { backgroundColor: theme.colors.primary },
            ]}
          >
            <Text
              style={[
                styles.topLangText,
                {
                  color:
                    language === 'en' ? '#FFFFFF' : theme.colors.textSecondary,
                },
              ]}
            >
              EN
            </Text>
          </ScalePressable>
        </View>
      </View>

      {/* Header Branding matching Figma 82:570 */}
      <Animated.View
        entering={FadeInDown.duration(280)}
        style={styles.brandingSection}
      >
        <View style={[styles.logoBox, { backgroundColor: theme.colors.surface }]}>
          <View style={[styles.logoDot, { backgroundColor: theme.colors.primary }]} />
          <Text style={[styles.logoText, { color: theme.colors.textPrimary }]}>
            C.<Text style={{ color: theme.colors.primary }}>IN</Text>
          </Text>
        </View>

        <Text style={[styles.brandTitle, { color: theme.colors.textPrimary }]}>
          CATAT.<Text style={{ color: theme.colors.primary }}>IN</Text>
        </Text>

        <View
          style={[
            styles.syncPill,
            { backgroundColor: theme.colors.primaryHighlight },
          ]}
        >
          <FontAwesome5
            name="cloud"
            size={11}
            color={theme.colors.primaryDeep}
            style={{ marginRight: 6 }}
          />
          <Text style={[styles.syncPillText, { color: theme.colors.primaryDeep }]}>
            {t.auth.cloudSync}
          </Text>
        </View>

        <Text style={[styles.brandSubtitle, { color: theme.colors.textSecondary }]}>
          {t.auth.tagline}
        </Text>
      </Animated.View>

      {/* Main Auth Card */}
      <Animated.View
        entering={FadeInDown.delay(70).duration(280)}
        style={[
          styles.authCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
      >
        {/* Segmented Tab: Masuk / Daftar */}
        <View
          style={[
            styles.segmentedContainer,
            { backgroundColor: theme.colors.surfaceMuted },
          ]}
        >
          <ScalePressable
            onPress={() => {
              setTab('login');
              setErrorMessage(null);
            }}
            style={[
              styles.segmentTab,
              tab === 'login' && { backgroundColor: theme.colors.surface },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                {
                  color:
                    tab === 'login'
                      ? theme.colors.primaryDeep
                      : theme.colors.textSecondary,
                },
              ]}
            >
              {t.auth.loginTab}
            </Text>
          </ScalePressable>

          <ScalePressable
            onPress={() => {
              setTab('register');
              setErrorMessage(null);
            }}
            style={[
              styles.segmentTab,
              tab === 'register' && { backgroundColor: theme.colors.surface },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                {
                  color:
                    tab === 'register'
                      ? theme.colors.primaryDeep
                      : theme.colors.textSecondary,
                },
              ]}
            >
              {t.auth.registerTab}
            </Text>
          </ScalePressable>
        </View>

        {errorMessage ? (
          <View
            style={[
              styles.feedbackBanner,
              { backgroundColor: theme.colors.dangerSurface },
            ]}
          >
            <Text style={[styles.feedbackText, { color: theme.colors.danger }]}>
              {errorMessage}
            </Text>
          </View>
        ) : null}

        {infoMessage ? (
          <View
            style={[
              styles.feedbackBanner,
              { backgroundColor: theme.colors.calloutBackground },
            ]}
          >
            <Text style={[styles.feedbackText, { color: theme.colors.primaryDeep }]}>
              {infoMessage}
            </Text>
          </View>
        ) : null}

        {tab === 'register' ? (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
              {t.auth.fullName}
            </Text>
            <View
              style={[
                styles.inputWrapper,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <Feather
                name="user"
                size={15}
                color={theme.colors.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder={t.auth.fullNamePlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                style={[styles.input, { color: theme.colors.textPrimary }]}
              />
            </View>
          </View>
        ) : null}

        {/* Email Field */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
            {t.auth.email}
          </Text>
          <View
            style={[
              styles.inputWrapper,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Feather
              name="mail"
              size={15}
              color={theme.colors.textMuted}
              style={styles.inputIcon}
            />
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="nama@email.com"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              style={[styles.input, { color: theme.colors.textPrimary }]}
            />
          </View>
        </View>

        {/* Password Field */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
            {t.auth.password}
          </Text>
          <View
            style={[
              styles.inputWrapper,
              { backgroundColor: theme.colors.surfaceMuted },
            ]}
          >
            <Feather
              name="lock"
              size={15}
              color={theme.colors.textMuted}
              style={styles.inputIcon}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry={!showPassword}
              style={[styles.input, { color: theme.colors.textPrimary }]}
            />
            <Pressable onPress={() => setShowPassword((prev) => !prev)}>
              <Feather
                name={showPassword ? 'eye-off' : 'eye'}
                size={16}
                color={theme.colors.textMuted}
              />
            </Pressable>
          </View>
          {tab === 'register' ? (
            <Text style={[styles.ruleHintText, { color: theme.colors.textMuted }]}>
              {t.auth.passwordRuleHint}
            </Text>
          ) : null}
        </View>

        {tab === 'register' ? (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
              {t.auth.confirmPassword}
            </Text>
            <View
              style={[
                styles.inputWrapper,
                { backgroundColor: theme.colors.surfaceMuted },
              ]}
            >
              <Feather
                name="lock"
                size={15}
                color={theme.colors.textMuted}
                style={styles.inputIcon}
              />
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder={t.auth.confirmPasswordPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry={!showConfirmPassword}
                style={[styles.input, { color: theme.colors.textPrimary }]}
              />
              <Pressable onPress={() => setShowConfirmPassword((prev) => !prev)}>
                <Feather
                  name={showConfirmPassword ? 'eye-off' : 'eye'}
                  size={16}
                  color={theme.colors.textMuted}
                />
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Utility row: Ingat saya & Lupa password? */}
        <View style={styles.utilityRow}>
          <Pressable
            onPress={() => setRememberMe((prev) => !prev)}
            style={styles.rememberRow}
          >
            <View
              style={[
                styles.checkbox,
                {
                  borderColor: theme.colors.textMuted,
                  backgroundColor: rememberMe ? theme.colors.primary : 'transparent',
                },
              ]}
            >
              {rememberMe ? <Feather name="check" size={11} color="#FFFFFF" /> : null}
            </View>
            <Text style={[styles.rememberText, { color: theme.colors.textSecondary }]}>
              {t.auth.rememberMe}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setResetEmail(email);
              setForgotModalVisible(true);
            }}
          >
            <Text style={[styles.forgotLink, { color: theme.colors.primaryDeep }]}>
              {t.auth.forgotPassword}
            </Text>
          </Pressable>
        </View>

        {/* Primary CTA Button */}
        <ScalePressable
          onPress={handleSubmit}
          disabled={loading}
          style={[styles.primaryButton, { backgroundColor: theme.colors.primary }]}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.primaryButtonText}>
                {tab === 'login' ? t.auth.signInBtn : t.auth.signUpBtn}
              </Text>
              <Feather name="arrow-right" size={16} color="#FFFFFF" />
            </View>
          )}
        </ScalePressable>

        {/* Divider */}
        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: theme.colors.border }]} />
          <Text style={[styles.dividerText, { color: theme.colors.textMuted }]}>
            {t.auth.orContinueWith}
          </Text>
          <View style={[styles.dividerLine, { backgroundColor: theme.colors.border }]} />
        </View>

        {/* Continue with Google */}
        <ScalePressable
          onPress={handleGoogleLogin}
          style={[
            styles.googleButton,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Text style={styles.googleLogo}>G</Text>
          <Text style={[styles.googleButtonText, { color: theme.colors.textPrimary }]}>
            {t.auth.continueWithGoogle}
          </Text>
        </ScalePressable>

        {/* Bottom Switch */}
        <View style={styles.bottomSwitchRow}>
          <Text style={[styles.bottomSwitchLabel, { color: theme.colors.textSecondary }]}>
            {tab === 'login' ? t.auth.noAccount : t.auth.hasAccount}
          </Text>
          <Pressable onPress={() => setTab(tab === 'login' ? 'register' : 'login')}>
            <Text style={[styles.bottomSwitchAction, { color: theme.colors.primaryDeep }]}>
              {tab === 'login' ? t.auth.createAccount : t.auth.signInNow}
            </Text>
          </Pressable>
        </View>
      </Animated.View>

      {/* Change Password Section on Login Screen */}
      {tab === 'login' ? (
        <Animated.View
          entering={FadeInDown.delay(110).duration(280)}
          style={[
            styles.changePwdCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Pressable
            onPress={() => {
              setChangePwdExpanded((prev) => !prev);
              setChangePwdNotice(null);
              if (!changeEmail && email) {
                setChangeEmail(email);
              }
            }}
            style={styles.changePwdHeader}
          >
            <View style={styles.changePwdTitleRow}>
              <View
                style={[
                  styles.changePwdIconBox,
                  { backgroundColor: theme.colors.primaryHighlight },
                ]}
              >
                <Feather
                  name="key"
                  size={14}
                  color={theme.colors.primaryDeep}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.changePwdTitle,
                    { color: theme.colors.textPrimary },
                  ]}
                >
                  {t.auth.changePasswordTitle}
                </Text>
                <Text
                  style={[
                    styles.changePwdSubtitle,
                    { color: theme.colors.textMuted },
                  ]}
                >
                  {t.auth.changePasswordSubtitle}
                </Text>
              </View>
            </View>
            <Feather
              name={changePwdExpanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={theme.colors.textMuted}
            />
          </Pressable>

          {changePwdExpanded ? (
            <View style={styles.changePwdForm}>
              {changePwdNotice ? (
                <View
                  style={[
                    styles.feedbackBanner,
                    {
                      backgroundColor: changePwdNotice.isError
                        ? theme.colors.dangerSurface
                        : theme.colors.calloutBackground,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.feedbackText,
                      {
                        color: changePwdNotice.isError
                          ? theme.colors.danger
                          : theme.colors.primaryDeep,
                      },
                    ]}
                  >
                    {changePwdNotice.text}
                  </Text>
                </View>
              ) : null}

              <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
                {t.auth.email}
              </Text>
              <TextInput
                value={changeEmail}
                onChangeText={setChangeEmail}
                placeholder="nama@email.com"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />

              <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
                {t.auth.currentPassword}
              </Text>
              <TextInput
                value={currentPasswordInput}
                onChangeText={setCurrentPasswordInput}
                placeholder="••••••••"
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />

              <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
                {t.auth.newPasswordPlaceholder}
              </Text>
              <TextInput
                value={changeNewPassword}
                onChangeText={setChangeNewPassword}
                placeholder={t.auth.newPasswordPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />

              <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
                {t.auth.confirmPassword}
              </Text>
              <TextInput
                value={changeConfirmPassword}
                onChangeText={setChangeConfirmPassword}
                placeholder={t.auth.confirmPasswordPlaceholder}
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: theme.colors.surfaceMuted,
                    color: theme.colors.textPrimary,
                  },
                ]}
              />

              <Text style={[styles.ruleHintText, { color: theme.colors.textMuted }]}>
                {t.auth.passwordRuleHint}
              </Text>

              <ScalePressable
                onPress={handleChangePassword}
                disabled={changePwdLoading}
                style={[
                  styles.primaryButton,
                  {
                    backgroundColor: theme.colors.primary,
                    marginTop: 10,
                    opacity: changePwdLoading ? 0.7 : 1,
                  },
                ]}
              >
                {changePwdLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    {t.auth.changePasswordBtn}
                  </Text>
                )}
              </ScalePressable>
            </View>
          ) : null}
        </Animated.View>
      ) : null}

      {/* Security Footer */}
      <View style={styles.securityFooterRow}>
        <Feather name="shield" size={12} color={theme.colors.textMuted} />
        <Text style={[styles.securityFooter, { color: theme.colors.textMuted }]}>
          {t.auth.securityFooter}
        </Text>
      </View>

      {/* Forgot Password Modal */}
      <Modal
        visible={forgotModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setForgotModalVisible(false)}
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
            <Text style={[styles.modalTitle, { color: theme.colors.textPrimary }]}>
              {t.auth.resetTitle}
            </Text>
            <Text style={[styles.modalSubtitle, { color: theme.colors.textSecondary }]}>
              {t.auth.resetSubtitle}
            </Text>

            {resetFeedback ? (
              <Text
                style={[
                  styles.modalFeedback,
                  { color: theme.colors.primaryDeep },
                ]}
              >
                {resetFeedback}
              </Text>
            ) : null}

            <TextInput
              value={resetEmail}
              onChangeText={setResetEmail}
              placeholder="nama@email.com"
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[
                styles.modalInput,
                {
                  backgroundColor: theme.colors.surfaceMuted,
                  color: theme.colors.textPrimary,
                },
              ]}
            />

            {resetLinkSent ? (
              <ScalePressable
                onPress={() => setShowResetOtp((prev) => !prev)}
                style={styles.optionalOtpLink}
              >
                <Text
                  style={[
                    styles.optionalOtpLinkText,
                    { color: theme.colors.primaryDeep },
                  ]}
                >
                  {t.auth.showOtpToggle}
                </Text>
              </ScalePressable>
            ) : null}

            {showResetOtp ? (
              <>
                <TextInput
                  value={otpCode}
                  onChangeText={setOtpCode}
                  placeholder={t.auth.otpPlaceholder}
                  placeholderTextColor={theme.colors.textMuted}
                  keyboardType="number-pad"
                  style={[
                    styles.modalInput,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      color: theme.colors.textPrimary,
                    },
                  ]}
                />
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder={t.auth.newPasswordPlaceholder}
                  placeholderTextColor={theme.colors.textMuted}
                  secureTextEntry
                  style={[
                    styles.modalInput,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      color: theme.colors.textPrimary,
                    },
                  ]}
                />
                <TextInput
                  value={confirmResetPassword}
                  onChangeText={setConfirmResetPassword}
                  placeholder={t.auth.confirmPasswordPlaceholder}
                  placeholderTextColor={theme.colors.textMuted}
                  secureTextEntry
                  style={[
                    styles.modalInput,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      color: theme.colors.textPrimary,
                    },
                  ]}
                />
              </>
            ) : null}

            <View style={styles.modalActions}>
              <ScalePressable
                onPress={() => {
                  setForgotModalVisible(false);
                  setResetLinkSent(false);
                  setShowResetOtp(false);
                  setResetFeedback(null);
                }}
                style={[
                  styles.modalCancelBtn,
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
                onPress={
                  showResetOtp ? handleVerifyResetOtp : handleSendResetLink
                }
                disabled={resetLoading}
                style={[
                  styles.modalConfirmBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text
                  style={{
                    color: '#FFFFFF',
                    fontFamily: FONT_FAMILIES.semibold,
                  }}
                >
                  {resetLoading
                    ? t.auth.processing
                    : showResetOtp
                    ? t.auth.savePassword
                    : t.auth.sendResetLink}
                </Text>
              </ScalePressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 36,
    paddingBottom: 40,
    alignItems: 'center',
  },
  brandingSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoBox: {
    width: 68,
    height: 68,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  logoDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  logoText: {
    fontSize: 20,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  brandTitle: {
    fontSize: 26,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 6,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 9999,
    marginBottom: 8,
  },
  syncPillText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.semibold,
  },
  brandSubtitle: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 18,
  },
  authCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
  },
  segmentedContainer: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
  },
  segmentTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
  },
  feedbackBanner: {
    padding: 10,
    borderRadius: 10,
    marginBottom: 14,
  },
  feedbackText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
  },
  utilityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 12,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  rememberText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
  },
  forgotLink: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  primaryButton: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: FONT_FAMILIES.bold,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.regular,
    marginHorizontal: 10,
  },
  googleButton: {
    flexDirection: 'row',
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  googleLogo: {
    fontSize: 16,
    fontFamily: FONT_FAMILIES.extrabold,
    color: '#EA4335',
    marginRight: 8,
  },
  googleButtonText: {
    fontSize: 13,
    fontFamily: FONT_FAMILIES.bold,
  },
  bottomSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomSwitchLabel: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
  },
  bottomSwitchAction: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
  securityFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 22,
  },
  securityFooter: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.semibold,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: FONT_FAMILIES.extrabold,
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.regular,
    marginBottom: 14,
    lineHeight: 18,
  },
  modalFeedback: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.semibold,
    marginBottom: 10,
  },
  modalInput: {
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.regular,
    marginBottom: 10,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  modalConfirmBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  topLangRow: {
    width: '100%',
    maxWidth: 390,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 8,
  },
  topLangSwitch: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  topLangBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9,
  },
  topLangText: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.bold,
  },
  ruleHintText: {
    fontSize: 11,
    fontFamily: FONT_FAMILIES.medium,
    marginTop: 5,
  },
  changePwdCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginTop: 14,
  },
  changePwdHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  changePwdTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  changePwdIconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePwdTitle: {
    fontSize: 14,
    fontFamily: FONT_FAMILIES.extrabold,
  },
  changePwdSubtitle: {
    fontSize: 11.5,
    fontFamily: FONT_FAMILIES.regular,
    marginTop: 1,
  },
  changePwdForm: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,163,184,0.2)',
  },
  optionalOtpLink: {
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  optionalOtpLinkText: {
    fontSize: 12,
    fontFamily: FONT_FAMILIES.bold,
  },
});
