import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';

type ThemePalette = ReturnType<typeof useThemePalette>;

// Según IndividualSignUpDto en lib/dtos/auth.dto.ts
export interface RegisterData {
  email: string;
  password: string;
  confirmPassword: string;
  username?: string;
  displayName?: string;
  acceptedTerms: boolean;
}

export default function RegisterForm({
  reg, setReg, regLoading, regError, onRegister, onOpenTerms, onSwitchMode
}: {
  reg: RegisterData;
  setReg: React.Dispatch<React.SetStateAction<RegisterData>>;
  regLoading: boolean;
  regError: string | null;
  onRegister: () => void;
  onOpenTerms: () => void;
  onSwitchMode: (mode: 'login') => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const palette = useThemePalette();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const ui = useMemo(() => {
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    const shortestSide = Math.min(width, height);
    const scale = clamp(shortestSide / 390, 0.8, 1.2);
    const compact = height < 780 ? 0.86 : 1;

    return {
      errorPadding: clamp(Math.round(12 * scale * compact), 9, 14),
      errorMarginBottom: clamp(Math.round(12 * scale * compact), 8, 14),
      errorTextSize: clamp(Math.round(14 * scale * compact), 12, 15),
      inputHeight: clamp(Math.round(42 * scale * compact), 34, 44),
      inputMarginBottom: clamp(Math.round(10 * scale * compact), 6, 11),
      inputPaddingX: clamp(Math.round(12 * scale * compact), 9, 14),
      inputFontSize: clamp(Math.round(15 * scale * compact), 13, 16),
      iconGap: clamp(Math.round(12 * scale * compact), 8, 13),
      eyePadding: clamp(Math.round(8 * scale * compact), 6, 10),
      checkboxMarginBottom: clamp(Math.round(14 * scale * compact), 8, 14),
      checkboxSize: clamp(Math.round(24 * scale * compact), 20, 24),
      checkboxRadius: clamp(Math.round(8 * scale * compact), 6, 8),
      checkboxTextSize: clamp(Math.round(14 * scale * compact), 12, 14),
      buttonHeight: clamp(Math.round(48 * scale * compact), 38, 50),
      buttonFontSize: clamp(Math.round(17 * scale * compact), 14, 18),
      buttonMarginTop: clamp(Math.round(6 * scale * compact), 2, 8),
      buttonMarginBottom: clamp(Math.round(18 * scale * compact), 8, 18),
      buttonPaddingX: clamp(Math.round(22 * scale * compact), 14, 24),
      footerMarginTop: clamp(Math.round(6 * scale * compact), 2, 7),
      footerTextSize: clamp(Math.round(13 * scale * compact), 11, 14),
    };
  }, [height, width]);
  const styles = useMemo(() => createStyles(palette, ui), [palette, ui]);
  const accent = palette.accent;
  const accentForeground = palette.accentForeground;
  const mutedColor = palette.textSecondary;

  return (
    <View style={styles.container}>
      {regError && (
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={20} color={accent} />
          <ThemedText style={styles.errorText}>{regError}</ThemedText>
        </View>
      )}

      {/* Email */}
      <View style={[styles.inputContainer, focusedField === 'email' && styles.inputFocused]}>
        <Ionicons name="mail" size={20} color={focusedField === 'email' ? accent : mutedColor} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholder={t('register.emailPlaceholder')}
          placeholderTextColor={mutedColor}
          value={reg.email}
          onChangeText={v => setReg((r) => ({ ...r, email: v }))}
          onFocus={() => setFocusedField('email')}
          onBlur={() => setFocusedField(null)}
          autoCapitalize="none"
          keyboardType="email-address"
          editable={!regLoading}
        />
      </View>

      {/* Username opcional */}
      <View style={[styles.inputContainer, focusedField === 'username' && styles.inputFocused]}>
        <Ionicons name="at" size={20} color={focusedField === 'username' ? accent : mutedColor} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholder={t('register.usernamePlaceholder')}
          placeholderTextColor={mutedColor}
          value={reg.username}
          onChangeText={v => setReg((r) => ({ ...r, username: v }))}
          onFocus={() => setFocusedField('username')}
          onBlur={() => setFocusedField(null)}
          autoCapitalize="none"
          editable={!regLoading}
        />
      </View>

      {/* Display Name opcional */}
      <View style={[styles.inputContainer, focusedField === 'displayName' && styles.inputFocused]}>
        <Ionicons name="person" size={20} color={focusedField === 'displayName' ? accent : mutedColor} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholder={t('register.displayNamePlaceholder')}
          placeholderTextColor={mutedColor}
          value={reg.displayName}
          onChangeText={v => setReg((r) => ({ ...r, displayName: v }))}
          onFocus={() => setFocusedField('displayName')}
          onBlur={() => setFocusedField(null)}
          editable={!regLoading}
        />
      </View>

      {/* Password */}
      <View style={[styles.inputContainer, focusedField === 'password' && styles.inputFocused]}>
        <Ionicons name="lock-closed" size={20} color={focusedField === 'password' ? accent : mutedColor} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholder={t('register.passwordPlaceholder')}
          placeholderTextColor={mutedColor}
          value={reg.password}
          onChangeText={v => setReg((r) => ({ ...r, password: v }))}
          onFocus={() => setFocusedField('password')}
          onBlur={() => setFocusedField(null)}
          secureTextEntry={!showPassword}
          editable={!regLoading}
        />
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
          <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={20} color={mutedColor} />
        </TouchableOpacity>
      </View>

      {/* Confirm Password */}
      <View style={[styles.inputContainer, focusedField === 'confirmPassword' && styles.inputFocused]}>
        <Ionicons name="lock-closed" size={20} color={focusedField === 'confirmPassword' ? accent : mutedColor} style={styles.inputIcon} />
        <TextInput
          style={styles.input}
          placeholder={t('register.confirmPasswordPlaceholder')}
          placeholderTextColor={mutedColor}
          value={reg.confirmPassword}
          onChangeText={v => setReg((r) => ({ ...r, confirmPassword: v }))}
          onFocus={() => setFocusedField('confirmPassword')}
          onBlur={() => setFocusedField(null)}
          secureTextEntry={!showConfirmPassword}
          editable={!regLoading}
        />
        <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeIcon}>
          <Ionicons name={showConfirmPassword ? 'eye-off' : 'eye'} size={20} color={mutedColor} />
        </TouchableOpacity>
      </View>

      {/* Terms & Conditions */}
      <View style={styles.checkboxContainer}>
        <TouchableOpacity
          style={styles.checkboxTouch}
          onPress={() => setReg((r) => ({ ...r, acceptedTerms: !r.acceptedTerms }))}
          disabled={regLoading}
          activeOpacity={0.7}
        >
          <View style={[styles.checkbox, reg.acceptedTerms && styles.checkboxChecked]}>
            {reg.acceptedTerms && <Ionicons name="checkmark" size={16} color={accentForeground} />}
          </View>
          <ThemedText style={styles.checkboxText}>{t('register.termsPrefix')}</ThemedText>
        </TouchableOpacity>

        <TouchableOpacity onPress={onOpenTerms} disabled={regLoading} activeOpacity={0.7}>
          <ThemedText style={styles.termsLink}>{t('register.termsLink')}</ThemedText>
        </TouchableOpacity>
      </View>

      {/* Register Button */}
      <TouchableOpacity
        style={[styles.button, regLoading && styles.buttonDisabled]}
        onPress={onRegister}
        disabled={regLoading}
        activeOpacity={0.8}
      >
        {regLoading && <ActivityIndicator color={accentForeground} style={{ marginRight: 12 }} />}
        <ThemedText style={styles.buttonText}>
          {regLoading ? t('register.loading') : t('register.submit')}
        </ThemedText>
        {!regLoading && <Ionicons name="person-add" size={20} color={accentForeground} style={{ marginLeft: 8 }} />}
      </TouchableOpacity>

      {/* Switch to Login */}
      <View style={styles.footer}>
        <ThemedText style={styles.footerText}>{t('register.haveAccount')}</ThemedText>
        <TouchableOpacity onPress={() => onSwitchMode('login')} activeOpacity={0.7}>
          <ThemedText style={styles.footerLink}>{t('register.login')}</ThemedText>
        </TouchableOpacity>
      </View>
    </View>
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
  footerMarginTop: number;
  footerTextSize: number;
}) => StyleSheet.create({
  container: {
    width: '100%',
  },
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
    marginLeft: 8,
    flex: 1,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(palette.card, 0.72),
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.accent,
    marginBottom: ui.inputMarginBottom,
    paddingHorizontal: ui.inputPaddingX,
    height: ui.inputHeight,
  },
  inputFocused: {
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
  eyeIcon: {
    padding: ui.eyePadding,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: ui.checkboxMarginBottom,
  },
  checkboxTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 6,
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
    flex: 1,
  },
  termsLink: {
    color: palette.accent,
    fontWeight: '600',
    textDecorationLine: 'underline',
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
  buttonText: {
    color: palette.accentForeground,
    fontWeight: '700',
    fontSize: ui.buttonFontSize,
    letterSpacing: 0.6,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ui.footerMarginTop,
  },
  footerText: {
    color: palette.ivoryWhite,
    fontSize: ui.footerTextSize,
  },
  footerLink: {
    color: palette.accent,
    fontSize: ui.footerTextSize,
    fontWeight: '600',
    marginLeft: 6,
  },
});
