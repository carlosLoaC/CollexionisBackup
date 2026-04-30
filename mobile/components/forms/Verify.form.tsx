import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';

type ThemePalette = ReturnType<typeof useThemePalette>;

const CODE_LENGTH = 6;

/**
 * Verify form — single composition:
 *
 *   ┌───────────────────────────────┐
 *   │ ✉  email always editable      │
 *   ├───────────────────────────────┤
 *   │ [_][_][_][_][_][_]  6 cells   │
 *   ├───────────────────────────────┤
 *   │   [ Smart primary button ]    │
 *   │     - "Enviar código"  if empty
 *   │     - "Verificar cuenta" if 6 filled
 *   ├───────────────────────────────┤
 *   │   [ Reenviar ]   (only if code already sent)
 *   └───────────────────────────────┘
 *
 * The parent decides which action to fire by inspecting `verifCode.length`.
 * No more sequential `request` → `code` step machine.
 */
export default function VerifyForm({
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
  hasSentCode,
  onPrimaryAction,
  onResendCode,
  onSwitchMode,
}: {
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
  hasSentCode: boolean;
  onPrimaryAction: () => void;
  onResendCode: () => void;
  onSwitchMode: () => void;
}) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();

  const ui = useMemo(() => {
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
    const shortestSide = Math.min(width, height);
    const scale = clamp(shortestSide / 390, 0.82, 1.22);
    const compact = height < 760 ? 0.9 : 1;
    return {
      cardPadding: clamp(Math.round(12 * scale * compact), 9, 14),
      titleSize: clamp(Math.round(14 * scale * compact), 12, 15),
      bodySize: clamp(Math.round(12 * scale * compact), 11, 13),
      bodyLineHeight: clamp(Math.round(18 * scale * compact), 15, 20),
      inputHeight: clamp(Math.round(42 * scale * compact), 36, 44),
      inputPaddingX: clamp(Math.round(12 * scale * compact), 9, 14),
      inputFontSize: clamp(Math.round(15 * scale * compact), 13, 16),
      buttonHeight: clamp(Math.round(48 * scale * compact), 40, 50),
      buttonFontSize: clamp(Math.round(17 * scale * compact), 14, 18),
      otpCellSize: clamp(Math.round(44 * scale * compact), 36, 48),
      otpCellGap: clamp(Math.round(8 * scale * compact), 6, 10),
      otpFontSize: clamp(Math.round(20 * scale * compact), 16, 22),
      gap: clamp(Math.round(12 * scale * compact), 8, 14),
      linksTextSize: clamp(Math.round(13 * scale * compact), 11, 14),
    };
  }, [height, width]);

  const styles = useMemo(() => createStyles(palette, ui), [palette, ui]);
  const accent = palette.accent;
  const accentForeground = palette.accentForeground;
  const muted = palette.textSecondary;

  const [focusedField, setFocusedField] = useState<string | null>(null);

  // ── OTP cells ────────────────────────────────────────────────────────────
  // The parent owns `verifCode` as the single source of truth (string of up
  // to 6 digits). Local refs to each cell give us auto-advance and
  // backspace-back behavior.
  const inputRefs = useRef<Array<TextInput | null>>(Array(CODE_LENGTH).fill(null));

  const cells = useMemo(() => {
    const out: string[] = Array(CODE_LENGTH).fill('');
    for (let i = 0; i < verifCode.length && i < CODE_LENGTH; i++) {
      out[i] = verifCode[i];
    }
    return out;
  }, [verifCode]);

  const updateCell = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      // empty → allow clearing this cell
      const next = (verifCode.slice(0, index) + verifCode.slice(index + 1))
        .replace(/\D/g, '')
        .slice(0, CODE_LENGTH);
      setVerifCode(next);
      return;
    }

    // If multiple digits arrived (paste), distribute from this index onward.
    const incoming = digits.slice(0, CODE_LENGTH - index);
    const before = verifCode.slice(0, index);
    const after = verifCode.slice(index + incoming.length);
    const next = (before + incoming + after).replace(/\D/g, '').slice(0, CODE_LENGTH);
    setVerifCode(next);

    const focusIdx = Math.min(index + incoming.length, CODE_LENGTH - 1);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !cells[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  // Auto-focus first empty cell when the section becomes interactive.
  useEffect(() => {
    if (!verifEmail || verifCode.length >= CODE_LENGTH) return;
    // No auto-focus on email-empty state — let the user type the email first.
  }, [verifEmail, verifCode]);

  // ── Smart primary button label/state ────────────────────────────────────
  const codeReady = verifCode.length === CODE_LENGTH;
  const emailReady = verifEmail.trim().length > 0;
  const isLoading = codeReady ? verifSubmitLoading : verifResendLoading;
  const primaryDisabled = !emailReady || isLoading;
  const primaryLabel = codeReady
    ? verifSubmitLoading
      ? t('verify.verifyLoading')
      : t('verify.verifySubmit')
    : verifResendLoading
      ? t('verify.loading')
      : t('verify.submitRequest');
  const primaryIcon = codeReady ? 'checkmark-circle' : 'send';

  // Resend visible only after a code was already sent at least once.
  const canResend = hasSentCode && verifResendSecondsLeft === 0 && !verifResendLoading;

  return (
    <>
      {(verifResendSuccess || verifSubmitSuccess) && (
        <View style={styles.successContainer}>
          <Ionicons
            name="checkmark-circle"
            size={22}
            color={accent}
            style={{ marginRight: 10 }}
          />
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
        <Ionicons name="mail-open" size={22} color={accent} style={{ marginRight: 12 }} />
        <View style={{ flex: 1 }}>
          <ThemedText style={styles.instructionsTitle}>
            {t('verify.stepRequestTitle')}
          </ThemedText>
          <ThemedText style={styles.instructionsText}>
            {hasSentCode
              ? t('verify.stepCodeDescription')
              : t('verify.stepRequestDescription')}
          </ThemedText>
        </View>
      </View>

      {/* Email — always visible */}
      <View
        style={[styles.inputWrapper, focusedField === 'email' && styles.inputWrapperFocused]}
      >
        <Ionicons
          name="mail"
          size={20}
          color={focusedField === 'email' ? accent : muted}
          style={styles.inputIcon}
        />
        <TextInput
          style={styles.input}
          placeholder={t('verify.emailPlaceholder')}
          placeholderTextColor={muted}
          value={verifEmail}
          onChangeText={setVerifEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          editable={!isLoading}
          onFocus={() => setFocusedField('email')}
          onBlur={() => setFocusedField(null)}
        />
      </View>

      {/* OTP cells — always visible */}
      <View style={styles.otpRow}>
        {cells.map((digit, idx) => (
          <TextInput
            key={idx}
            ref={(r) => {
              inputRefs.current[idx] = r;
            }}
            style={[
              styles.otpCell,
              focusedField === `cell-${idx}` && styles.otpCellFocused,
              digit && styles.otpCellFilled,
            ]}
            value={digit}
            onChangeText={(v) => updateCell(idx, v)}
            onKeyPress={({ nativeEvent }) => handleKeyPress(idx, nativeEvent.key)}
            keyboardType="number-pad"
            maxLength={CODE_LENGTH /* allow paste of full code */}
            editable={!isLoading}
            selectTextOnFocus
            onFocus={() => setFocusedField(`cell-${idx}`)}
            onBlur={() => setFocusedField(null)}
            textAlign="center"
            // iOS one-time-code autofill from SMS / mail
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            importantForAutofill="yes"
          />
        ))}
      </View>

      {/* Smart primary button */}
      <TouchableOpacity
        style={[styles.button, primaryDisabled && styles.buttonDisabled]}
        onPress={onPrimaryAction}
        disabled={primaryDisabled}
        activeOpacity={0.85}
      >
        {isLoading ? (
          <ActivityIndicator color={accentForeground} style={{ marginRight: 8 }} />
        ) : (
          <Ionicons
            name={primaryIcon}
            size={20}
            color={accentForeground}
            style={{ marginRight: 8 }}
          />
        )}
        <ThemedText style={styles.buttonText}>{primaryLabel}</ThemedText>
      </TouchableOpacity>

      {/* Resend — only after a code has been sent at least once */}
      {hasSentCode && (
        <>
          <TouchableOpacity
            style={[styles.secondaryButton, !canResend && styles.buttonDisabled]}
            onPress={onResendCode}
            disabled={!canResend}
            activeOpacity={0.85}
          >
            {verifResendLoading ? (
              <ActivityIndicator color={accent} style={{ marginRight: 8 }} />
            ) : (
              <Ionicons name="refresh" size={18} color={accent} style={{ marginRight: 8 }} />
            )}
            <ThemedText style={styles.secondaryButtonText}>
              {verifResendLoading ? t('verify.loading') : t('verify.submitResend')}
            </ThemedText>
          </TouchableOpacity>

          {verifResendSecondsLeft > 0 && (
            <ThemedText style={styles.cooldownText}>
              {t('verify.waitToResend', { seconds: verifResendSecondsLeft })}
            </ThemedText>
          )}
        </>
      )}

      <View style={styles.linksRow}>
        <ThemedText style={styles.linksText}>{t('verify.alreadyVerified')}</ThemedText>
        <TouchableOpacity onPress={onSwitchMode}>
          <ThemedText type="link" style={styles.linkText}>
            {t('verify.login')}
          </ThemedText>
        </TouchableOpacity>
      </View>
    </>
  );
}

const createStyles = (
  palette: ThemePalette,
  ui: {
    cardPadding: number;
    titleSize: number;
    bodySize: number;
    bodyLineHeight: number;
    inputHeight: number;
    inputPaddingX: number;
    inputFontSize: number;
    buttonHeight: number;
    buttonFontSize: number;
    otpCellSize: number;
    otpCellGap: number;
    otpFontSize: number;
    gap: number;
    linksTextSize: number;
  },
) =>
  StyleSheet.create({
    errorContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: withAlpha(palette.card, 0.6),
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: 10,
      padding: ui.cardPadding,
      marginBottom: ui.gap,
    },
    errorText: { color: palette.accent, fontSize: ui.titleSize, flex: 1 },
    successContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: 12,
      padding: ui.cardPadding,
      marginBottom: ui.gap,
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
      marginBottom: ui.gap + 4,
      borderWidth: 1,
      borderColor: palette.accent,
    },
    instructionsTitle: {
      fontSize: ui.titleSize,
      fontWeight: '700',
      color: palette.textPrimary,
      marginBottom: 4,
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
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.accent,
      marginBottom: ui.gap,
      paddingHorizontal: ui.inputPaddingX,
      height: ui.inputHeight,
    },
    inputWrapperFocused: { borderColor: palette.accent },
    inputIcon: { marginRight: ui.inputPaddingX },
    input: {
      flex: 1,
      color: palette.textPrimary,
      fontSize: ui.inputFontSize,
      height: ui.inputHeight,
      backgroundColor: 'transparent',
    },
    otpRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: ui.gap + 4,
      gap: ui.otpCellGap,
    },
    otpCell: {
      flex: 1,
      maxWidth: ui.otpCellSize + 8,
      height: ui.otpCellSize,
      borderRadius: 10,
      borderWidth: 1.2,
      borderColor: withAlpha(palette.accent, 0.55),
      backgroundColor: withAlpha(palette.card, 0.72),
      color: palette.textPrimary,
      fontSize: ui.otpFontSize,
      fontWeight: '700',
      textAlign: 'center',
    },
    otpCellFocused: {
      borderColor: palette.accent,
      borderWidth: 2,
    },
    otpCellFilled: {
      backgroundColor: withAlpha(palette.accent, 0.12),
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
      marginTop: 4,
      marginBottom: ui.gap,
      paddingHorizontal: 22,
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
      marginBottom: ui.gap,
      paddingHorizontal: 22,
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: {
      color: palette.accentForeground,
      fontSize: ui.buttonFontSize,
      fontWeight: '700',
      letterSpacing: 0.5,
    },
    secondaryButtonText: {
      color: palette.accent,
      fontSize: ui.buttonFontSize,
      fontWeight: '700',
      letterSpacing: 0.5,
    },
    cooldownText: {
      color: palette.textSecondary,
      fontSize: ui.linksTextSize,
      textAlign: 'center',
      marginBottom: ui.gap,
    },
    linksRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 6,
      gap: 6,
    },
    linksText: { color: palette.textSecondary, fontSize: ui.linksTextSize },
    linkText: {
      color: palette.accent,
      fontSize: ui.linksTextSize,
      fontWeight: '700',
    },
  });
