import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';

import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

type ThemePalette = ReturnType<typeof useThemePalette>;

type VerifyStep = 'request' | 'code';

export default function VerifyForm({
  verifStep,
  verifEmail,
  setVerifEmail,
  verifCode,
  setVerifCode,
  verifResendLoading,
  verifResendSuccess,
  verifSubmitLoading,
  verifSubmitSuccess,
  verifSubmitError,
  verifResendSecondsLeft,
  onPrimaryAction,
  onResendCode,
  onSwitchMode,
}: {
  verifStep: VerifyStep;
  verifEmail: string;
  setVerifEmail: (v: string) => void;
  verifCode: string;
  setVerifCode: (v: string) => void;
  verifResendLoading: boolean;
  verifResendSuccess: boolean;
  verifSubmitLoading: boolean;
  verifSubmitSuccess: boolean;
  verifSubmitError: string | null;
  verifResendSecondsLeft: number;
  onPrimaryAction: () => void;
  onResendCode: () => void;
  onSwitchMode: () => void;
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
      cardPadding: clamp(Math.round(12 * scale * compact), 9, 14),
      cardMarginBottom: clamp(Math.round(12 * scale * compact), 8, 14),
      infoMarginBottom: clamp(Math.round(16 * scale * compact), 10, 18),
      infoIconGap: clamp(Math.round(12 * scale * compact), 8, 13),
      titleSize: clamp(Math.round(14 * scale * compact), 12, 15),
      bodySize: clamp(Math.round(12 * scale * compact), 11, 13),
      bodyLineHeight: clamp(Math.round(18 * scale * compact), 15, 20),
      inputHeight: clamp(Math.round(48 * scale * compact), 40, 52),
      inputMarginBottom: clamp(Math.round(10 * scale * compact), 6, 12),
      inputPaddingX: clamp(Math.round(12 * scale * compact), 9, 14),
      inputFontSize: clamp(Math.round(15 * scale * compact), 13, 16),
      iconGap: clamp(Math.round(12 * scale * compact), 8, 13),
      buttonHeight: clamp(Math.round(54 * scale * compact), 44, 56),
      buttonFontSize: clamp(Math.round(17 * scale * compact), 14, 18),
      buttonPrimaryMarginTop: clamp(Math.round(6 * scale * compact), 3, 8),
      buttonPrimaryMarginBottom: clamp(Math.round(10 * scale * compact), 6, 12),
      buttonSecondaryMarginBottom: clamp(Math.round(18 * scale * compact), 10, 18),
      buttonPaddingX: clamp(Math.round(22 * scale * compact), 14, 24),
      linksTextSize: clamp(Math.round(13 * scale * compact), 11, 14),
      linksMarginTop: clamp(Math.round(6 * scale * compact), 3, 7),
    };
  }, [height, width]);
  const styles = useMemo(() => createStyles(palette, ui), [palette, ui]);
  const accent = palette.accent;
  const accentForeground = palette.accentForeground;
  const muted = palette.textSecondary;
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const isRequestStep = verifStep === 'request';
  const canResend = verifResendSecondsLeft === 0;
  const isActionLoading = isRequestStep ? verifResendLoading : verifSubmitLoading;
  const primaryLabel = isRequestStep
    ? verifResendLoading
      ? t('verify.loading')
      : t('verify.submitRequest')
    : verifSubmitLoading
      ? t('verify.verifyLoading')
      : t('verify.verifySubmit');

  return (
    <>
      {(verifResendSuccess || verifSubmitSuccess) && (
        <View style={styles.successContainer}>
          <Ionicons name="checkmark-circle" size={24} color={accent} style={{ marginRight: 10 }} />
          <ThemedText style={styles.successText}>
            {verifSubmitSuccess ? t('verify.successVerified') : t('verify.successResent')}
          </ThemedText>
        </View>
      )}

      {verifSubmitError && (
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={20} color={accent} style={{ marginRight: 8 }} />
          <ThemedText style={styles.errorText}>{verifSubmitError}</ThemedText>
        </View>
      )}

      {/* Instrucciones */}
      <View style={styles.instructionsBox}>
        <Ionicons name="information-circle" size={24} color={accent} style={{ marginRight: 12 }} />
        <View style={{ flex: 1 }}>
          <ThemedText style={styles.instructionsTitle}>
            {isRequestStep ? t('verify.stepRequestTitle') : t('verify.stepCodeTitle')}
          </ThemedText>
          <ThemedText style={styles.instructionsText}>
            {isRequestStep ? t('verify.stepRequestDescription') : t('verify.stepCodeDescription')}
          </ThemedText>
        </View>
      </View>

      {isRequestStep && (
        <View style={[
          styles.inputWrapper,
          focusedField === 'email' && styles.inputWrapperFocused
        ]}>
          <Ionicons name="mail" size={20} color={focusedField === 'email' ? accent : muted} style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder={t('verify.emailPlaceholder')}
            placeholderTextColor={muted}
            value={verifEmail}
            onChangeText={setVerifEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            editable={!verifResendLoading}
            onFocus={() => setFocusedField('email')}
            onBlur={() => setFocusedField(null)}
          />
        </View>
      )}

      {!isRequestStep && (
        <View style={[
          styles.inputWrapper,
          focusedField === 'code' && styles.inputWrapperFocused
        ]}>
          <Ionicons name="keypad" size={20} color={focusedField === 'code' ? accent : muted} style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder={t('verify.codePlaceholder')}
            placeholderTextColor={muted}
            value={verifCode}
            onChangeText={(value) => setVerifCode(value.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            editable={!verifSubmitLoading}
            onFocus={() => setFocusedField('code')}
            onBlur={() => setFocusedField(null)}
          />
        </View>
      )}

      <TouchableOpacity
        style={[styles.button, isActionLoading && styles.buttonDisabled]}
        onPress={onPrimaryAction}
        disabled={isActionLoading}
        activeOpacity={0.85}
      >
        {isActionLoading ? (
          <ActivityIndicator color={accentForeground} style={{ marginRight: 8 }} />
        ) : (
          <Ionicons
            name={isRequestStep ? 'send' : 'checkmark-circle'}
            size={20}
            color={accentForeground}
            style={{ marginRight: 8 }}
          />
        )}
        <ThemedText style={styles.buttonText}>{primaryLabel}</ThemedText>
      </TouchableOpacity>

      {!isRequestStep && (
        <TouchableOpacity
          style={[styles.secondaryButton, (verifResendLoading || !canResend) && styles.buttonDisabled]}
          onPress={onResendCode}
          disabled={verifResendLoading || !canResend}
          activeOpacity={0.85}
        >
          {verifResendLoading ? (
            <ActivityIndicator color={accentForeground} style={{ marginRight: 8 }} />
          ) : (
            <Ionicons name="refresh" size={20} color={accent} style={{ marginRight: 8 }} />
          )}
          <ThemedText style={styles.secondaryButtonText}>
            {verifResendLoading ? t('verify.loading') : t('verify.submitResend')}
          </ThemedText>
        </TouchableOpacity>
      )}

      {!isRequestStep && !canResend && (
        <ThemedText style={styles.cooldownText}>
          {t('verify.waitToResend', { seconds: verifResendSecondsLeft })}
        </ThemedText>
      )}

      {/* Link para volver */}
      <View style={styles.linksRow}>
        <ThemedText style={styles.linksText}>{t('verify.alreadyVerified')}</ThemedText>
        <TouchableOpacity onPress={onSwitchMode}>
          <ThemedText type="link" style={styles.linkText}>{t('verify.login')}</ThemedText>
        </TouchableOpacity>
      </View>
    </>
  );
}

const createStyles = (palette: ThemePalette, ui: {
  cardPadding: number;
  cardMarginBottom: number;
  infoMarginBottom: number;
  infoIconGap: number;
  titleSize: number;
  bodySize: number;
  bodyLineHeight: number;
  inputHeight: number;
  inputMarginBottom: number;
  inputPaddingX: number;
  inputFontSize: number;
  iconGap: number;
  buttonHeight: number;
  buttonFontSize: number;
  buttonPrimaryMarginTop: number;
  buttonPrimaryMarginBottom: number;
  buttonSecondaryMarginBottom: number;
  buttonPaddingX: number;
  linksTextSize: number;
  linksMarginTop: number;
}) => StyleSheet.create({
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
    fontSize: ui.titleSize,
    flex: 1,
  },
  successContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: palette.accent,
    borderRadius: 12,
    padding: ui.cardPadding,
    marginBottom: ui.cardMarginBottom,
  },
  successText: {
    color: palette.accent,
    fontSize: ui.linksTextSize,
    fontWeight: '600',
    flex: 1,
  },
  instructionsBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'transparent',
    borderRadius: 12,
    padding: ui.cardPadding,
    marginBottom: ui.infoMarginBottom,
    borderWidth: 1,
    borderColor: palette.accent,
  },
  instructionsTitle: {
    fontSize: ui.titleSize,
    fontWeight: '700',
    color: palette.textPrimary,
    marginBottom: 6,
  },
  instructionsText: {
    fontSize: ui.bodySize,
    color: palette.textSecondary,
    lineHeight: ui.bodyLineHeight,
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
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.accent,
    height: ui.buttonHeight,
    marginTop: ui.buttonPrimaryMarginTop,
    marginBottom: ui.buttonPrimaryMarginBottom,
    paddingHorizontal: ui.buttonPaddingX,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.accent,
    height: ui.buttonHeight,
    marginBottom: ui.buttonSecondaryMarginBottom,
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
  secondaryButtonText: {
    color: palette.accent,
    fontWeight: '700',
    fontSize: ui.buttonFontSize,
    letterSpacing: 0.6,
  },
  cooldownText: {
    color: palette.textSecondary,
    fontSize: ui.linksTextSize,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: Math.max(6, Math.round(ui.buttonSecondaryMarginBottom * 0.5)),
  },
  linksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ui.linksMarginTop,
  },
  linksText: {
    color: palette.textSecondary,
    fontSize: ui.linksTextSize,
  },
  linkText: {
    color: palette.accent,
    fontSize: ui.linksTextSize,
    fontWeight: '600',
    marginLeft: 6,
  },
});
