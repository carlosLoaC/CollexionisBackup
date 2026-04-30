import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';

import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

type ThemePalette = ReturnType<typeof useThemePalette>;

export default function LoginForm({
  email,
  setEmail,
  password,
  setPassword,
  rememberMe,
  setRememberMe,
  loading,
  error,
  onLogin,
  onSwitchMode,
  biometricAvailable,
  biometricLoading,
  onBiometricLogin,
}: {
  email: string;
  setEmail: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  rememberMe: boolean;
  setRememberMe: (v: boolean) => void;
  loading: boolean;
  error: string | null;
  onLogin: () => void;
  onSwitchMode: (mode: 'register' | 'recover' | 'verify') => void;
  biometricAvailable: boolean;
  biometricLoading: boolean;
  onBiometricLogin: () => void;
}) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const ui = useMemo(() => {
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    const shortestSide = Math.min(width, height);
    const scale = clamp(shortestSide / 390, 0.82, 1.22);
    const compact = height < 760 ? 0.9 : 1;

    return {
      errorPadding: clamp(Math.round(12 * scale * compact), 9, 14),
      errorMarginBottom: clamp(Math.round(16 * scale * compact), 10, 18),
      errorTextSize: clamp(Math.round(14 * scale * compact), 12, 15),
      inputHeight: clamp(Math.round(42 * scale * compact), 36, 44),
      inputMarginBottom: clamp(Math.round(10 * scale * compact), 6, 12),
      inputPaddingX: clamp(Math.round(12 * scale * compact), 9, 14),
      inputFontSize: clamp(Math.round(15 * scale * compact), 13, 16),
      iconGap: clamp(Math.round(12 * scale * compact), 8, 13),
      eyePadding: clamp(Math.round(8 * scale * compact), 6, 10),
      checkboxMarginBottom: clamp(Math.round(14 * scale * compact), 8, 14),
      checkboxSize: clamp(Math.round(24 * scale * compact), 20, 24),
      checkboxRadius: clamp(Math.round(8 * scale * compact), 6, 8),
      checkboxTextSize: clamp(Math.round(14 * scale * compact), 12, 14),
      buttonHeight: clamp(Math.round(48 * scale * compact), 40, 50),
      buttonFontSize: clamp(Math.round(17 * scale * compact), 14, 18),
      buttonMarginTop: clamp(Math.round(6 * scale * compact), 3, 8),
      buttonMarginBottom: clamp(Math.round(18 * scale * compact), 10, 18),
      buttonPaddingX: clamp(Math.round(22 * scale * compact), 14, 24),
      secondaryButtonHeight: clamp(Math.round(44 * scale * compact), 38, 48),
      secondaryButtonFontSize: clamp(Math.round(15 * scale * compact), 13, 16),
      secondaryButtonMarginBottom: clamp(Math.round(10 * scale * compact), 6, 12),
      linkSize: clamp(Math.round(13 * scale * compact), 11, 14),
      linksMarginTop: clamp(Math.round(6 * scale * compact), 3, 7),
    };
  }, [height, width]);
  const styles = useMemo(() => createStyles(palette, ui), [palette, ui]);
  const accent = palette.accent;
  const accentForeground = palette.accentForeground;
  const muted = palette.textSecondary;
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <>
      {error && (
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={20} color={accent} style={{ marginRight: 8 }} />
          <ThemedText style={styles.errorText}>{error}</ThemedText>
        </View>
      )}

      {/* Email Input */}
      <View style={[
        styles.inputWrapper,
        focusedField === 'email' && styles.inputWrapperFocused
      ]}>
        <Ionicons name="mail" size={18} color={focusedField === 'email' ? accent : muted} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholder={t('login.emailPlaceholder')}
          placeholderTextColor={muted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          editable={!loading}
          onFocus={() => setFocusedField('email')}
          onBlur={() => setFocusedField(null)}
        />
      </View>

      {/* Password Input */}
      <View style={[
        styles.inputWrapper,
        focusedField === 'password' && styles.inputWrapperFocused
      ]}>
        <Ionicons name="lock-closed" size={18} color={focusedField === 'password' ? accent : muted} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholder={t('login.passwordPlaceholder')}
          placeholderTextColor={muted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          textContentType="password"
          editable={!loading}
          onFocus={() => setFocusedField('password')}
          onBlur={() => setFocusedField(null)}
        />
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeButton}>
          <Ionicons
            name={showPassword ? "eye-off" : "eye"}
            size={18}
            color={muted}
          />
        </TouchableOpacity>
      </View>

      {/* Forgot Password Link */}
      <TouchableOpacity style={styles.linkRight} onPress={() => onSwitchMode('recover')} disabled={loading}>
        <ThemedText type="link" style={styles.linkTextSecondary}>{t('login.forgotPassword')}</ThemedText>
      </TouchableOpacity>

      {/* Remember Me Checkbox */}
      <TouchableOpacity
        style={styles.checkboxRow}
        onPress={() => setRememberMe(!rememberMe)}
        disabled={loading}
        activeOpacity={0.7}
      >
        <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
          {rememberMe && <Ionicons name="checkmark" size={16} color={accentForeground} />}
        </View>
        <ThemedText style={styles.checkboxText}>{t('login.remember')}</ThemedText>
      </TouchableOpacity>

      {/* Login Button */}
      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={onLogin}
        disabled={loading}
        activeOpacity={0.85}
      >
        {loading ? (
          <ActivityIndicator color={accentForeground} style={{ marginRight: 8 }} />
        ) : (
          <Ionicons name="log-in" size={20} color={accentForeground} style={{ marginRight: 8 }} />
        )}
        <ThemedText style={styles.buttonText}>
          {loading ? t('login.loading') : t('login.submit')}
        </ThemedText>
      </TouchableOpacity>

      {biometricAvailable && (
        <TouchableOpacity
          style={[styles.secondaryButton, biometricLoading && styles.buttonDisabled]}
          onPress={onBiometricLogin}
          disabled={biometricLoading || loading}
          activeOpacity={0.85}
        >
          {biometricLoading ? (
            <ActivityIndicator color={accent} style={{ marginRight: 8 }} />
          ) : (
            <Ionicons name="finger-print" size={20} color={accent} style={{ marginRight: 8 }} />
          )}
          <ThemedText style={styles.secondaryButtonText}>
            {biometricLoading ? t('login.loading') : t('login.biometricSubmit')}
          </ThemedText>
        </TouchableOpacity>
      )}

      {/* Register Link */}
      <View style={styles.linksRow}>
        <ThemedText style={styles.linksText}>{t('login.noAccount')}</ThemedText>
        <TouchableOpacity onPress={() => onSwitchMode('register')} disabled={loading}>
          <ThemedText type="link" style={styles.linkText}>{t('login.register')}</ThemedText>
        </TouchableOpacity>
      </View>

      {/* Verify Link */}
      <View style={styles.linksRow}>
        <ThemedText style={styles.linksText}>{t('login.needVerify')}</ThemedText>
        <TouchableOpacity onPress={() => onSwitchMode('verify')} disabled={loading}>
          <ThemedText type="link" style={styles.linkText}>{t('login.verify')}</ThemedText>
        </TouchableOpacity>
      </View>
    </>
  );
}

const createStyles = (palette: ThemePalette, ui: {
  errorPadding: number;
  errorMarginBottom: number;
  errorTextSize: number;
  inputHeight: number;
  inputMarginBottom: number;
  inputPaddingX: number;
  inputFontSize: number;
  iconGap: number;
  eyePadding: number;
  checkboxMarginBottom: number;
  checkboxSize: number;
  checkboxRadius: number;
  checkboxTextSize: number;
  buttonHeight: number;
  buttonFontSize: number;
  buttonMarginTop: number;
  buttonMarginBottom: number;
  buttonPaddingX: number;
  secondaryButtonHeight: number;
  secondaryButtonFontSize: number;
  secondaryButtonMarginBottom: number;
  linkSize: number;
  linksMarginTop: number;
}) => StyleSheet.create({
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(palette.card, 0.6),
    borderWidth: 1,
    borderColor: palette.accent,
    borderRadius: 10,
    padding: ui.errorPadding,
    marginBottom: ui.errorMarginBottom,
  },
  errorText: {
    color: palette.accent,
    fontSize: ui.errorTextSize,
    flex: 1,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(palette.card, 0.52),
    borderRadius: 10,
    borderWidth: 1,
    borderColor: withAlpha(palette.textPrimary, 0.24),
    marginBottom: ui.inputMarginBottom,
    paddingHorizontal: ui.inputPaddingX,
    height: ui.inputHeight,
  },
  inputWrapperFocused: {
    borderColor: palette.accent,
  },
  inputIcon: {
    marginRight: ui.iconGap,
  },
  input: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: ui.inputFontSize,
    height: ui.inputHeight,
    backgroundColor: 'transparent',
  },
  eyeButton: {
    padding: ui.eyePadding,
  },
  linkRight: {
    alignSelf: 'flex-end',
    marginBottom: ui.inputMarginBottom,
  },
  linkTextSecondary: {
    color: palette.textSecondary,
    fontSize: ui.linkSize,
    fontWeight: '400',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: ui.checkboxMarginBottom,
  },
  checkbox: {
    width: ui.checkboxSize,
    height: ui.checkboxSize,
    borderRadius: ui.checkboxRadius,
    borderWidth: 2,
    borderColor: palette.accent,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  checkboxChecked: {
    backgroundColor: palette.accent,
    borderColor: palette.accent,
  },
  checkboxText: {
    color: palette.textPrimary,
    fontSize: ui.checkboxTextSize,
    fontWeight: '400',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accent,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.accent,
    height: ui.buttonHeight,
    marginTop: ui.buttonMarginTop,
    marginBottom: ui.buttonMarginBottom,
    paddingHorizontal: ui.buttonPaddingX,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.accent,
    height: ui.secondaryButtonHeight,
    marginBottom: ui.secondaryButtonMarginBottom,
  },
  secondaryButtonText: {
    color: palette.accent,
    fontWeight: '700',
    fontSize: ui.secondaryButtonFontSize,
  },
  buttonText: {
    color: palette.accentForeground,
    fontWeight: '600',
    fontSize: ui.buttonFontSize,
    letterSpacing: 0.6,
  },
  linksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ui.linksMarginTop,
  },
  linksText: {
    color: palette.textSecondary,
    fontSize: ui.linkSize,
    opacity: 0.9,
  },
  linkText: {
    color: palette.accent,
    fontSize: ui.linkSize,
    fontWeight: '600',
    marginLeft: 6,
  },
});
