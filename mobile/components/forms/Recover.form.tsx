import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';

import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

type ThemePalette = ReturnType<typeof useThemePalette>;

type RecoverStep = 'request' | 'code' | 'reset' | 'success';

export default function RecoverForm({
  recoverStep,
  recEmail,
  setRecEmail,
  recCode,
  setRecCode,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  recLoading,
  recError,
  resendLoading,
  resendSuccess,
  onPrimaryAction,
  onResendCode,
  onSwitchMode,
}: {
  recoverStep: RecoverStep;
  recEmail: string;
  setRecEmail: (v: string) => void;
  recCode: string;
  setRecCode: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  confirmPassword: string;
  setConfirmPassword: (v: string) => void;
  recLoading: boolean;
  recError: string | null;
  resendLoading: boolean;
  resendSuccess: boolean;
  onPrimaryAction: () => void;
  onResendCode: () => void;
  onSwitchMode: () => void;
}) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const ui = useMemo(() => {
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    const shortestSide = Math.min(width, height);
    const scale = clamp(shortestSide / 390, 0.82, 1.22);
    const compact = height < 760 ? 0.9 : 1;

    return {
      cardPadding: clamp(Math.round(12 * scale * compact), 9, 14),
      cardMarginBottom: clamp(Math.round(12 * scale * compact), 8, 14),
      cardTextSize: clamp(Math.round(14 * scale * compact), 12, 15),
      inputHeight: clamp(Math.round(42 * scale * compact), 36, 44),
      inputMarginBottom: clamp(Math.round(10 * scale * compact), 6, 12),
      inputPaddingX: clamp(Math.round(12 * scale * compact), 9, 14),
      inputFontSize: clamp(Math.round(15 * scale * compact), 13, 16),
      iconGap: clamp(Math.round(12 * scale * compact), 8, 13),
      buttonHeight: clamp(Math.round(48 * scale * compact), 40, 50),
      buttonFontSize: clamp(Math.round(17 * scale * compact), 14, 18),
      buttonMarginTop: clamp(Math.round(6 * scale * compact), 3, 8),
      buttonMarginBottom: clamp(Math.round(18 * scale * compact), 10, 18),
      buttonPaddingX: clamp(Math.round(22 * scale * compact), 14, 24),
      footerTextSize: clamp(Math.round(13 * scale * compact), 11, 14),
      linksMarginTop: clamp(Math.round(6 * scale * compact), 3, 7),
    };
  }, [height, width]);

  const styles = useMemo(() => createStyles(palette, ui), [palette, ui]);
  const accent = palette.accent;
  const accentForeground = palette.accentForeground;
  const muted = palette.textSecondary;

  const primaryLabel =
    recoverStep === 'request'
      ? recLoading
        ? t('recover.loadingRequest')
        : t('recover.submitRequest')
      : recoverStep === 'code'
        ? recLoading
          ? t('recover.loadingVerify')
          : t('recover.submitVerify')
        : recLoading
          ? t('recover.loadingReset')
          : t('recover.submitReset');

  return (
    <>
      {recoverStep === 'success' ? (
        <View style={styles.successContainer}>
          <Ionicons name="checkmark-circle" size={56} color={accent} style={{ marginBottom: 16 }} />
          <ThemedText style={styles.successTitle}>{t('recover.successTitle')}</ThemedText>
          <ThemedText style={styles.successMessage}>{t('recover.successMessage')}</ThemedText>
        </View>
      ) : (
        <>
          {recError && (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle" size={20} color={accent} style={{ marginRight: 8 }} />
              <ThemedText style={styles.errorText}>{recError}</ThemedText>
            </View>
          )}

          {resendSuccess && recoverStep === 'code' && (
            <View style={styles.successInlineContainer}>
              <Ionicons name="mail" size={18} color={accent} style={{ marginRight: 8 }} />
              <ThemedText style={styles.successInlineText}>{t('recover.successResent')}</ThemedText>
            </View>
          )}

          <View style={styles.infoBox}>
            <ThemedText style={styles.infoTitle}>
              {recoverStep === 'request'
                ? t('recover.stepRequestTitle')
                : recoverStep === 'code'
                  ? t('recover.stepCodeTitle')
                  : t('recover.stepResetTitle')}
            </ThemedText>
            <ThemedText style={styles.infoText}>
              {recoverStep === 'request'
                ? t('recover.stepRequestDescription')
                : recoverStep === 'code'
                  ? t('recover.stepCodeDescription')
                  : t('recover.stepResetDescription')}
            </ThemedText>
          </View>

          {recoverStep === 'request' && (
            <View style={[styles.inputWrapper, focusedField === 'email' && styles.inputWrapperFocused]}>
              <Ionicons name="mail" size={20} color={focusedField === 'email' ? accent : muted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={t('recover.emailPlaceholder')}
                placeholderTextColor={muted}
                value={recEmail}
                onChangeText={setRecEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                editable={!recLoading}
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
              />
            </View>
          )}

          {recoverStep === 'code' && (
            <View style={[styles.inputWrapper, focusedField === 'code' && styles.inputWrapperFocused]}>
              <Ionicons name="keypad" size={20} color={focusedField === 'code' ? accent : muted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder={t('recover.codePlaceholder')}
                placeholderTextColor={muted}
                value={recCode}
                onChangeText={(value) => setRecCode(value.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                editable={!recLoading}
                onFocus={() => setFocusedField('code')}
                onBlur={() => setFocusedField(null)}
              />
            </View>
          )}

          {recoverStep === 'reset' && (
            <>
              <View style={[styles.inputWrapper, focusedField === 'newPassword' && styles.inputWrapperFocused]}>
                <Ionicons name="lock-closed" size={20} color={focusedField === 'newPassword' ? accent : muted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={t('recover.newPasswordPlaceholder')}
                  placeholderTextColor={muted}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry={!showPassword}
                  editable={!recLoading}
                  onFocus={() => setFocusedField('newPassword')}
                  onBlur={() => setFocusedField(null)}
                />
                <TouchableOpacity onPress={() => setShowPassword((value) => !value)}>
                  <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={20} color={muted} />
                </TouchableOpacity>
              </View>

              <View style={[styles.inputWrapper, focusedField === 'confirmPassword' && styles.inputWrapperFocused]}>
                <Ionicons name="lock-closed" size={20} color={focusedField === 'confirmPassword' ? accent : muted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={t('recover.confirmPasswordPlaceholder')}
                  placeholderTextColor={muted}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showConfirmPassword}
                  editable={!recLoading}
                  onFocus={() => setFocusedField('confirmPassword')}
                  onBlur={() => setFocusedField(null)}
                />
                <TouchableOpacity onPress={() => setShowConfirmPassword((value) => !value)}>
                  <Ionicons name={showConfirmPassword ? 'eye-off' : 'eye'} size={20} color={muted} />
                </TouchableOpacity>
              </View>
            </>
          )}

          <TouchableOpacity
            style={[styles.button, recLoading && styles.buttonDisabled]}
            onPress={onPrimaryAction}
            disabled={recLoading}
            activeOpacity={0.85}
          >
            {recLoading ? (
              <ActivityIndicator color={accentForeground} style={{ marginRight: 8 }} />
            ) : (
              <Ionicons
                name={recoverStep === 'request' ? 'send' : recoverStep === 'code' ? 'checkmark-circle' : 'shield-checkmark'}
                size={20}
                color={accentForeground}
                style={{ marginRight: 8 }}
              />
            )}
            <ThemedText style={styles.buttonText}>{primaryLabel}</ThemedText>
          </TouchableOpacity>

          {recoverStep === 'code' && (
            <TouchableOpacity
              style={[styles.secondaryButton, resendLoading && styles.buttonDisabled]}
              onPress={onResendCode}
              disabled={resendLoading}
              activeOpacity={0.85}
            >
              {resendLoading ? (
                <ActivityIndicator color={accentForeground} style={{ marginRight: 8 }} />
              ) : (
                <Ionicons name="refresh" size={20} color={accent} style={{ marginRight: 8 }} />
              )}
              <ThemedText style={styles.secondaryButtonText}>
                {resendLoading ? t('recover.loadingRequest') : t('recover.submitResend')}
              </ThemedText>
            </TouchableOpacity>
          )}
        </>
      )}

      <View style={styles.linksRow}>
        <ThemedText style={styles.linksText}>{t('recover.remembered')}</ThemedText>
        <TouchableOpacity onPress={onSwitchMode}>
          <ThemedText type="link" style={styles.linkText}>{t('recover.backToLogin')}</ThemedText>
        </TouchableOpacity>
      </View>
    </>
  );
}

const createStyles = (
  palette: ThemePalette,
  ui: {
    cardPadding: number;
    cardMarginBottom: number;
    cardTextSize: number;
    inputHeight: number;
    inputMarginBottom: number;
    inputPaddingX: number;
    inputFontSize: number;
    iconGap: number;
    buttonHeight: number;
    buttonFontSize: number;
    buttonMarginTop: number;
    buttonMarginBottom: number;
    buttonPaddingX: number;
    footerTextSize: number;
    linksMarginTop: number;
  },
) =>
  StyleSheet.create({
    successContainer: {
      alignItems: 'center',
      paddingVertical: 20,
      paddingHorizontal: ui.cardPadding,
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: 12,
      marginBottom: 16,
    },
    successTitle: {
      fontSize: ui.cardTextSize + 2,
      fontWeight: '700',
      color: palette.accent,
      marginBottom: 8,
      textAlign: 'center',
    },
    successMessage: {
      fontSize: ui.cardTextSize,
      color: palette.textSecondary,
      textAlign: 'center',
      lineHeight: ui.cardTextSize + 5,
    },
    successInlineContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: withAlpha(palette.card, 0.6),
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: 10,
      padding: ui.cardPadding,
      marginBottom: ui.cardMarginBottom,
    },
    successInlineText: {
      color: palette.accent,
      fontSize: ui.cardTextSize,
      flex: 1,
    },
    infoBox: {
      backgroundColor: withAlpha(palette.card, 0.6),
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: 10,
      padding: ui.cardPadding,
      marginBottom: ui.cardMarginBottom,
    },
    infoTitle: {
      color: palette.textPrimary,
      fontSize: ui.cardTextSize,
      fontWeight: '700',
      marginBottom: 6,
    },
    infoText: {
      color: palette.textSecondary,
      fontSize: ui.cardTextSize - 1,
      lineHeight: ui.cardTextSize + 4,
    },
    errorContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: withAlpha(palette.card, 0.6),
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: 10,
      padding: ui.cardPadding,
      marginBottom: ui.cardMarginBottom,
    },
    errorText: {
      color: palette.accent,
      fontSize: ui.cardTextSize,
      flex: 1,
    },
    inputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: withAlpha(palette.card, 0.72),
      borderRadius: 12,
      borderWidth: 1,
      borderColor: palette.accent,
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
    secondaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'transparent',
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.accent,
      height: ui.buttonHeight,
      marginBottom: ui.buttonMarginBottom,
      paddingHorizontal: ui.buttonPaddingX,
    },
    secondaryButtonText: {
      color: palette.accent,
      fontWeight: '700',
      fontSize: ui.buttonFontSize,
      letterSpacing: 0.6,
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
    linksRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: ui.linksMarginTop,
    },
    linksText: {
      color: palette.textSecondary,
      fontSize: ui.footerTextSize,
    },
    linkText: {
      color: palette.accent,
      fontSize: ui.footerTextSize,
      fontWeight: '600',
      marginLeft: 6,
    },
  });
