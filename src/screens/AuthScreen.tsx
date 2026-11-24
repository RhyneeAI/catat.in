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
import { useTheme } from '../context/ThemeContext';
import {
  AuthTabMode,
  requestPasswordResetOtp,
  signInWithEmail,
  signInWithGoogleOAuth,
  signUpWithEmail,
  verifyOtpAndUpdatePassword,
} from '../services/authService';
import * as WebBrowser from 'expo-web-browser';

interface AuthScreenProps {
  onAuthenticated: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const { theme } = useTheme();
  const [tab, setTab] = useState<AuthTabMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Forgot password modal state
  const [forgotModalVisible, setForgotModalVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      if (tab === 'login') {
        await signInWithEmail(email, password);
        onAuthenticated();
      } else {
        const res = await signUpWithEmail(email, password, fullName);
        if (res.session) {
          onAuthenticated();
        } else {
          setInfoMessage('Pendaftaran berhasil! Silakan masuk dengan akun Anda.');
          setTab('login');
        }
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Terjadi kesalahan autentikasi.');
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
        await WebBrowser.openAuthSessionAsync(data.url, 'catatin://auth/callback');
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memulai autentikasi Google OAuth.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async () => {
    setResetFeedback(null);
    setResetLoading(true);
    try {
      await requestPasswordResetOtp(resetEmail || email);
      setOtpSent(true);
      setResetFeedback('Kode OTP pemulihan telah dikirim ke email Anda.');
    } catch (err: unknown) {
      setResetFeedback(err instanceof Error ? err.message : 'Gagal mengirim email pemulihan.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyResetOtp = async () => {
    setResetFeedback(null);
    setResetLoading(true);
    try {
      await verifyOtpAndUpdatePassword(resetEmail || email, otpCode, newPassword);
      setForgotModalVisible(false);
      setOtpSent(false);
      setOtpCode('');
      setNewPassword('');
      setInfoMessage('Kata sandi berhasil diperbarui.');
      onAuthenticated();
    } catch (err: unknown) {
      setResetFeedback(err instanceof Error ? err.message : 'Verifikasi OTP gagal.');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header Branding matching Figma 82:570 */}
      <View style={styles.brandingSection}>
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
            Real-time Cloud Sync
          </Text>
        </View>

        <Text style={[styles.brandSubtitle, { color: theme.colors.textSecondary }]}>
          Catat di mana saja, sinkron di semua perangkat.
        </Text>
      </View>

      {/* Main Auth Card */}
      <View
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
          <Pressable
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
              Masuk
            </Text>
          </Pressable>

          <Pressable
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
              Daftar
            </Text>
          </Pressable>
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
              Nama Lengkap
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
                placeholder="Nama lengkap Anda"
                placeholderTextColor={theme.colors.textMuted}
                style={[styles.input, { color: theme.colors.textPrimary }]}
              />
            </View>
          </View>
        ) : null}

        {/* Email Field */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
            Alamat Email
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
            Kata Sandi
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
        </View>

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
              Ingat saya
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setResetEmail(email);
              setForgotModalVisible(true);
            }}
          >
            <Text style={[styles.forgotLink, { color: theme.colors.primaryDeep }]}>
              Lupa password?
            </Text>
          </Pressable>
        </View>

        {/* Primary CTA Button */}
        <Pressable
          onPress={handleSubmit}
          disabled={loading}
          style={[styles.primaryButton, { backgroundColor: theme.colors.primary }]}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.primaryButtonText}>
                {tab === 'login' ? 'Masuk ke Akun' : 'Daftar Akun Baru'}
              </Text>
              <Feather name="arrow-right" size={16} color="#FFFFFF" />
            </View>
          )}
        </Pressable>

        {/* Divider */}
        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: theme.colors.border }]} />
          <Text style={[styles.dividerText, { color: theme.colors.textMuted }]}>
            atau lanjutkan dengan
          </Text>
          <View style={[styles.dividerLine, { backgroundColor: theme.colors.border }]} />
        </View>

        {/* Continue with Google */}
        <Pressable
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
            Continue with Google
          </Text>
        </Pressable>

        {/* Bottom Switch */}
        <View style={styles.bottomSwitchRow}>
          <Text style={[styles.bottomSwitchLabel, { color: theme.colors.textSecondary }]}>
            {tab === 'login' ? 'Belum punya akun? ' : 'Sudah punya akun? '}
          </Text>
          <Pressable onPress={() => setTab(tab === 'login' ? 'register' : 'login')}>
            <Text style={[styles.bottomSwitchAction, { color: theme.colors.primaryDeep }]}>
              {tab === 'login' ? 'Buat akun baru' : 'Masuk sekarang'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Security Footer */}
      <View style={styles.securityFooterRow}>
        <Feather name="shield" size={12} color={theme.colors.textMuted} />
        <Text style={[styles.securityFooter, { color: theme.colors.textMuted }]}>
          256-bit Cloud Sync &amp; Encrypted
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
              Pemulihan Kata Sandi
            </Text>
            <Text style={[styles.modalSubtitle, { color: theme.colors.textSecondary }]}>
              Masukkan email terdaftar untuk menerima kode OTP reset password.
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

            {otpSent ? (
              <>
                <TextInput
                  value={otpCode}
                  onChangeText={setOtpCode}
                  placeholder="Kode OTP (6 digit)"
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
                  placeholder="Kata sandi baru (min. 6 karakter)"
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
              <Pressable
                onPress={() => {
                  setForgotModalVisible(false);
                  setOtpSent(false);
                  setResetFeedback(null);
                }}
                style={[
                  styles.modalCancelBtn,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <Text style={{ color: theme.colors.textSecondary, fontWeight: '600' }}>
                  Batal
                </Text>
              </Pressable>

              <Pressable
                onPress={otpSent ? handleVerifyResetOtp : handleSendResetOtp}
                disabled={resetLoading}
                style={[
                  styles.modalConfirmBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>
                  {resetLoading
                    ? 'Memproses...'
                    : otpSent
                    ? 'Simpan Password'
                    : 'Kirim OTP'}
                </Text>
              </Pressable>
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
    fontWeight: '800',
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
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
    fontWeight: '600',
  },
  brandSubtitle: {
    fontSize: 13,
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
    fontWeight: '700',
  },
  feedbackBanner: {
    padding: 10,
    borderRadius: 10,
    marginBottom: 14,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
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
    fontSize: 14,
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 13,
  },
  eyeToggle: {
    fontSize: 11,
    fontWeight: '600',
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
  checkmark: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  rememberText: {
    fontSize: 12,
  },
  forgotLink: {
    fontSize: 12,
    fontWeight: '700',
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
    fontWeight: '700',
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
    fontWeight: '800',
    color: '#EA4335',
    marginRight: 8,
  },
  googleButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bottomSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomSwitchLabel: {
    fontSize: 12,
  },
  bottomSwitchAction: {
    fontSize: 12,
    fontWeight: '700',
  },
  securityFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 22,
  },
  securityFooter: {
    fontSize: 11,
    fontWeight: '600',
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
    fontWeight: '800',
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 12,
    marginBottom: 14,
    lineHeight: 18,
  },
  modalFeedback: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  modalInput: {
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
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
});
