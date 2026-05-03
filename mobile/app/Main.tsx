import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Linking,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LoginForm from '../components/forms/Login.form';
import RecoverForm from '../components/forms/Recover.form';
import RegisterForm, { type RegisterData } from '../components/forms/Register.form';
import VerifyForm from '../components/forms/Verify.form';
import BrandLockup from '../components/ui/BrandLockup';
import { computeBrandAnchor } from '../common/brand-anchor';
import { withAlpha } from '../constants/globals';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../contexts/I18nContext';
import { useBiometrics } from '../hooks/use-biometrics';
import { useThemePalette } from '../hooks/use-theme-palette';

const VERIFY_RESEND_COOLDOWN_MS = 60_000;
const TERMS_URL = 'https://www.collexionis.com/privacy#acuerdo-de-uso-y-convivencia';

export default function MainScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const {
    user,
    actorId,
    login,
    setRememberSession,
    createAccount,
    verifyAccount,
    verifyAccountWithCode,
    recoverPassword,
    verifyPasswordResetCode,
    resetPasswordWithCode,
    loading,
  } = useAuth();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  // Si llega un usuario aquí, debería haberse redireccionado en RootIndex
  // Este useEffect maneja la salida con animación tras login exitoso.
  // Coreografía profesional: form se desvanece+sube primero, brand mantiene
  // presencia un instante más para evocar continuidad de identidad.
  const exitFormFade = useRef(new Animated.Value(1)).current;
  const exitFormTranslateY = useRef(new Animated.Value(0)).current;
  const exitBrandFade = useRef(new Animated.Value(1)).current;
  const exitBrandScale = useRef(new Animated.Value(1)).current;
  const hasTriggeredExitRef = useRef(false);

  useEffect(() => {
    if (!user || !actorId || hasTriggeredExitRef.current) return;
    hasTriggeredExitRef.current = true;

    // Stage 1 (0-300ms): form sale primero — fade + leve lift
    // Stage 2 (180-560ms): brand sale después — fade + escala 0.96 (presencia que se aleja)
    Animated.parallel([
      Animated.timing(exitFormFade, {
        toValue: 0,
        duration: 300,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(exitFormTranslateY, {
        toValue: -18,
        duration: 300,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(exitBrandFade, {
        toValue: 0,
        duration: 380,
        delay: 180,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(exitBrandScale, {
        toValue: 0.96,
        duration: 380,
        delay: 180,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => {
      router.replace('/(tabs)/Home' as any);
    });
  }, [actorId, user, exitFormFade, exitFormTranslateY, exitBrandFade, exitBrandScale, router]);

  /* ─────────────── STATE ─────────────── */
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [mode, setMode] =
    useState<'login' | 'register' | 'recover' | 'verify'>('login');
  const [error, setError] = useState<string | null>(null);

  const [reg, setReg] = useState<RegisterData>({
    email: '',
    password: '',
    confirmPassword: '',
    acceptedTerms: false,
  });
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  const [recEmail, setRecEmail] = useState('');
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [recoverStep, setRecoverStep] = useState<'request' | 'code' | 'reset' | 'success'>('request');
  const [recCode, setRecCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recResendLoading, setRecResendLoading] = useState(false);
  const [recResendSuccess, setRecResendSuccess] = useState(false);

  const [verifEmail, setVerifEmail] = useState('');
  const [verifCode, setVerifCode] = useState('');
  const [verifResendLoading, setVerifResendLoading] = useState(false);
  const [verifResendSuccess, setVerifResendSuccess] = useState(false);
  const [verifSubmitLoading, setVerifSubmitLoading] = useState(false);
  const [verifSubmitSuccess, setVerifSubmitSuccess] = useState(false);
  const [verifSubmitError, setVerifSubmitError] = useState<string | null>(null);
  const [verifLastSentAt, setVerifLastSentAt] = useState<number | null>(null);
  const [verifClock, setVerifClock] = useState(() => Date.now());
  const [bottomDockHeight, setBottomDockHeight] = useState(0);
  const palette = useThemePalette();
  const biometrics = useBiometrics();
  const [biometricLoading, setBiometricLoading] = useState(false);

  const anchor = useMemo(
    () => computeBrandAnchor({ width, height, topInset: insets.top, bottomInset: insets.bottom }),
    [width, height, insets.top, insets.bottom],
  );

  useEffect(() => {
    if (verifLastSentAt === null) return;
    const timer = setInterval(() => setVerifClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [verifLastSentAt]);

  const verifResendSecondsLeft = useMemo(() => {
    if (verifLastSentAt === null) return 0;
    const remainingMs = VERIFY_RESEND_COOLDOWN_MS - (verifClock - verifLastSentAt);
    return Math.max(0, Math.ceil(remainingMs / 1000));
  }, [verifClock, verifLastSentAt]);

  /* ─────────────── ANIMATIONS ─────────────── */
  const fadeIn = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, {
        toValue: 1,
        duration: 520,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 520,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeIn, translateY]);

  /* ─────────────── HANDLERS ─────────────── */
  const handleLogin = async () => {
    setError(null);
    if (!email || !password) {
      setError(t('main.validation.requiredLogin'));
      return;
    }

    // Persist the token to storage only when the user wants to be remembered AND
    // biometrics won't handle re-authentication (biometric path re-logs in each boot
    // using stored credentials, so it doesn't need a persisted token).
    const persistSession = rememberMe && !biometrics.isAvailable;
    const result = await login(email, password, persistSession);
    if (!result.success) {
      setError(result.error || t('main.errors.login'));
      return;
    }

    if (!rememberMe) {
      await setRememberSession(false);
      return;
    }

    if (!biometrics.isAvailable) {
      await setRememberSession(true);
      return;
    }

    try {
      const enabled = await biometrics.enableBiometricLogin(email.trim().toLowerCase(), password);
      if (!enabled) {
        await setRememberSession(false);
        setRememberMe(false);
        setError(t('login.biometricRequiredToRemember'));
        return;
      }

      await setRememberSession(true);
    } catch {
      await setRememberSession(false);
      setRememberMe(false);
      setError(t('login.biometricRequiredToRemember'));
    }
  };

  const handleBiometricLogin = async () => {
    setError(null);
    setBiometricLoading(true);

    try {
      const credentials = await biometrics.authenticateAndGetCredentials();
      if (!credentials) {
        setError(t('login.biometricUnavailable'));
        return;
      }

      setEmail(credentials.email);
      setPassword(credentials.password);
      setRememberMe(true);

      const result = await login(credentials.email, credentials.password, false);
      if (!result.success) {
        const message = result.error || t('main.errors.login');
        setError(message);

        if (/invalid login credentials|invalid credentials/i.test(message)) {
          await biometrics.disableBiometricLogin();
          await setRememberSession(false);
        }
        return;
      }

      await setRememberSession(true);
    } finally {
      setBiometricLoading(false);
    }
  };

  const handleRegister = async () => {
    setRegError(null);

    if (!reg.email || !reg.password || !reg.confirmPassword) {
      setRegError(t('main.validation.requiredRegister'));
      return;
    }
    if (reg.password !== reg.confirmPassword) {
      setRegError(t('main.validation.passwordMismatch'));
      return;
    }
    if (reg.password.length < 6) {
      setRegError(t('main.validation.passwordMin'));
      return;
    }
    if (!reg.acceptedTerms) {
      setRegError(t('main.validation.acceptTerms'));
      return;
    }

    setRegLoading(true);
    const result = await createAccount(
      reg.email,
      reg.password,
      reg.username || undefined,
      reg.displayName || undefined
    );
    setRegLoading(false);

    if (result.success) {
      setTimeout(() => {
        setMode('verify');
        setVerifEmail(reg.email);
        setVerifLastSentAt(Date.now());
        setVerifCode('');
        setVerifSubmitError(null);
        setVerifSubmitSuccess(false);
        setVerifResendSuccess(true);
      }, 1200);
    } else {
      setRegError(result.error || t('main.errors.register'));
    }
  };

  const handleVerifyRequestCode = async () => {
    setVerifSubmitError(null);
    setVerifSubmitSuccess(false);
    setVerifResendSuccess(false);

    if (!verifEmail) {
      setVerifSubmitError(t('verify.emailRequired'));
      return;
    }

    setVerifResendLoading(true);
    const result = await verifyAccount(verifEmail);
    setVerifResendLoading(false);

    if (result.success) {
      setVerifCode('');
      setVerifResendSuccess(true);
      setVerifLastSentAt(Date.now());
    } else {
      setVerifSubmitError(result.error || t('main.errors.login'));
    }
  };

  const handleResendCode = async () => {
    if (!verifEmail) return;

    if (verifResendSecondsLeft > 0) {
      setVerifSubmitError(t('verify.waitToResend', { seconds: verifResendSecondsLeft }));
      return;
    }

    setVerifSubmitError(null);
    setVerifSubmitSuccess(false);
    setVerifResendLoading(true);
    const result = await verifyAccount(verifEmail);
    setVerifResendLoading(false);
    if (result.success) {
      setVerifResendSuccess(true);
      setVerifLastSentAt(Date.now());
    }
  };

  const handleOpenTerms = async () => {
    try {
      const supported = await Linking.canOpenURL(TERMS_URL);
      if (!supported) {
        setRegError(t('register.openTermsError'));
        return;
      }

      await Linking.openURL(TERMS_URL);
    } catch {
      setRegError(t('register.openTermsError'));
    }
  };

  const handleVerifyCode = async () => {
    setVerifSubmitError(null);
    setVerifSubmitSuccess(false);

    if (!verifEmail) {
      setVerifSubmitError(t('verify.emailRequired'));
      return;
    }

    if (!verifCode || verifCode.trim().length < 6) {
      setVerifSubmitError(t('verify.codeRequired'));
      return;
    }

    setVerifSubmitLoading(true);
    const result = await verifyAccountWithCode(verifEmail, verifCode);
    setVerifSubmitLoading(false);

    if (result.success) {
      setVerifSubmitSuccess(true);
      if (result.autoLoggedIn) {
        return;
      }
      setTimeout(() => {
        setMode('login');
        setEmail(verifEmail);
        setPassword('');
        setError(null);
      }, 1100);
    } else {
      setVerifSubmitError(result.error || t('main.errors.login'));
    }
  };

  const handleVerifyPrimaryAction = async () => {
    // Smart dispatcher: if the user already filled the 6-digit code, verify it.
    // Otherwise, send/resend a code to the email currently in the input.
    if (verifCode.trim().length === 6) {
      await handleVerifyCode();
      return;
    }
    await handleVerifyRequestCode();
  };

  const handleRecoverRequest = async () => {
    setRecError(null);
    setRecResendSuccess(false);
    if (!recEmail) {
      setRecError(t('main.validation.requiredRecoverEmail'));
      return;
    }
    setRecLoading(true);
    const result = await recoverPassword(recEmail);
    setRecLoading(false);
    if (result.success) {
      setRecoverStep('code');
      setRecCode('');
    } else {
      setRecError(result.error || t('main.errors.recover'));
    }
  };

  const handleRecoverVerifyCode = async () => {
    setRecError(null);
    setRecResendSuccess(false);

    if (!recEmail) {
      setRecError(t('recover.emailRequired'));
      return;
    }

    if (!recCode || recCode.trim().length < 6) {
      setRecError(t('recover.codeRequired'));
      return;
    }

    setRecLoading(true);
    const result = await verifyPasswordResetCode(recEmail, recCode);
    setRecLoading(false);

    if (result.success) {
      setRecoverStep('reset');
      setNewPassword('');
      setConfirmPassword('');
    } else {
      setRecError(result.error || t('main.errors.recover'));
    }
  };

  const handleRecoverResetPassword = async () => {
    setRecError(null);

    if (!newPassword || !confirmPassword) {
      setRecError(t('recover.passwordRequired'));
      return;
    }

    if (newPassword.length < 6) {
      setRecError(t('recover.passwordMin'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setRecError(t('recover.passwordMismatch'));
      return;
    }

    setRecLoading(true);
    const result = await resetPasswordWithCode(recEmail, recCode, newPassword);
    setRecLoading(false);

    if (result.success) {
      setRecoverStep('success');
      setTimeout(() => {
        setMode('login');
        setRecoverStep('request');
        setRecCode('');
        setNewPassword('');
        setConfirmPassword('');
        setRecError(null);
      }, 1200);
    } else {
      setRecError(result.error || t('main.errors.recover'));
    }
  };

  const handleRecoverPrimaryAction = async () => {
    if (recoverStep === 'request') {
      await handleRecoverRequest();
      return;
    }

    if (recoverStep === 'code') {
      await handleRecoverVerifyCode();
      return;
    }

    if (recoverStep === 'reset') {
      await handleRecoverResetPassword();
    }
  };

  const handleRecoverResendCode = async () => {
    if (!recEmail) {
      setRecError(t('recover.emailRequired'));
      return;
    }

    setRecResendSuccess(false);
    setRecError(null);
    setRecResendLoading(true);
    const result = await recoverPassword(recEmail);
    setRecResendLoading(false);
    if (result.success) {
      setRecResendSuccess(true);
    } else {
      setRecError(result.error || t('main.errors.recover'));
    }
  };

  const ivory = palette.ivoryWhite;
  const hasAnyError = Boolean(error || regError || recError || verifSubmitError);

  const ui = useMemo(() => {
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    const modeCompression = mode === 'register' ? 0.8 : mode === 'verify' ? 0.88 : mode === 'recover' ? 0.94 : 1;
    const safeViewportHeight = Math.max(height - insets.top - insets.bottom, 0);
    const isCompactHeight = safeViewportHeight < 770;
    const verticalScale = clamp(safeViewportHeight / 820, 0.8, 1.18);
    const shortestSide = Math.min(width, height);
    const baseScale = clamp((shortestSide / 390) * verticalScale * modeCompression, 0.72, 1.24);

    const horizontalPadding = clamp(Math.round(width * 0.07), 16, 48);
    const contentTopInset = clamp(Math.round(insets.top * 0.78 + safeViewportHeight * 0.065), 30, 96);
    const topPadding = clamp(
      Math.round(contentTopInset * (
        mode === 'register' ? 0.68 : mode === 'verify' ? 0.78 : mode === 'recover' ? 0.84 : 0.9
      )),
      14,
      78,
    );
    const bottomPadding = clamp(Math.round(safeViewportHeight * 0.015), 8, 24);
    const bottomDockInset = Math.max(insets.bottom, 10);
    const bottomDockPadding = clamp(Math.round(12 * baseScale), 10, 18);
    const bottomDockReserve = bottomDockHeight + bottomPadding;
    const brandReserveBase = Math.round(
      anchor.markSize * (
        mode === 'register' ? 1.1 : mode === 'verify' ? 1.2 : mode === 'recover' ? 1.28 : 1.36
      )
    );
    const brandReserve = clamp(
      hasAnyError ? Math.round(brandReserveBase * 0.8) : brandReserveBase,
      102,
      212,
    );
    const formTopInset = hasAnyError
      ? 0
      : clamp(Math.round((mode === 'login' ? 8 : mode === 'recover' ? 4 : 0) * baseScale), 0, 10);

    return {
      isCompactHeight,
      baseScale,
      horizontalPadding,
      topPadding,
      bottomPadding,
      contentMinHeight: safeViewportHeight,
      contentMaxWidth: clamp(Math.round(width * 0.92), 320, 920),
      formMaxWidth: clamp(Math.round(width * 0.9), 300, 560),
      sectionGap: clamp(Math.round(17 * baseScale), 10, 28),
      footerGapTop: clamp(Math.round(20 * baseScale), 14, 26),
      footerTextSize: clamp(Math.round(9.5 * baseScale), 9, 11),
      bottomDockInset,
      bottomDockPadding,
      bottomDockReserve,
      brandReserve,
      formTopInset,
    };
  }, [anchor.markSize, bottomDockHeight, hasAnyError, height, insets.bottom, insets.top, mode, width]);

  if (user && actorId) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View
          style={[
            styles.contentRoot,
            {
              minHeight: ui.contentMinHeight,
              paddingHorizontal: ui.horizontalPadding,
              paddingTop: ui.topPadding,
              paddingBottom: ui.bottomDockReserve,
            },
          ]}
        >
          <Animated.View style={{ width: '100%', maxWidth: ui.contentMaxWidth, flex: 1, alignItems: 'center' }}>
            {/* BRAND SPACER — the actual brand lockup is owned by the
                root layout (BrandLaunchScreen) and stays fixed at the
                anchor across screens. Here we only reserve vertical
                space so the form below sits where it always did. */}
            <Animated.View
              style={{
                marginBottom: Math.max(8, ui.sectionGap - 4),
                width: '100%',
                // Adaptive reserve: prevents overflow on register/error while
                // keeping the lockup breathing room on taller viewports.
                height: ui.brandReserve,
                opacity: exitBrandFade,
                transform: [{ scale: exitBrandScale }],
              }}
              pointerEvents="none"
            />

            {/* FORM — fades in after brand settles */}
            <Animated.View
              style={{
                width: '100%',
                flex: 1,
                opacity: Animated.multiply(fadeIn, exitFormFade),
                transform: [{ translateY: Animated.add(translateY, exitFormTranslateY) }],
              }}
            >
            <View style={styles.formViewport}>
              {/* FORM */}
              <View style={[styles.formSection, { maxWidth: ui.formMaxWidth, paddingTop: ui.formTopInset }]}>
                {mode === 'login' && (
                  <LoginForm
                    email={email}
                    setEmail={setEmail}
                    password={password}
                    setPassword={setPassword}
                    rememberMe={rememberMe}
                    setRememberMe={setRememberMe}
                    loading={loading}
                    error={error}
                    onLogin={handleLogin}
                    biometricAvailable={biometrics.isAvailable && biometrics.isEnabled}
                    biometricLoading={biometricLoading}
                    onBiometricLogin={() => void handleBiometricLogin()}
                    onSwitchMode={(m) => {
                      setMode(m);
                      if (m === 'recover') {
                        setRecoverStep('request');
                        setRecError(null);
                        setRecResendSuccess(false);
                        setRecCode('');
                        setNewPassword('');
                        setConfirmPassword('');
                      }
                      if (m === 'verify') {
                        setVerifEmail(email.trim());
                        setVerifLastSentAt(null);
                        setVerifCode('');
                        setVerifResendSuccess(false);
                        setVerifSubmitSuccess(false);
                        setVerifSubmitError(null);
                      }
                    }}
                  />
                )}
                {mode === 'register' && (
                  <RegisterForm
                    reg={reg}
                    setReg={setReg}
                    regLoading={regLoading}
                    regError={regError}
                    onRegister={handleRegister}
                    onOpenTerms={handleOpenTerms}
                    onSwitchMode={() => setMode('login')}
                  />
                )}
                {mode === 'recover' && (
                  <RecoverForm
                    recoverStep={recoverStep}
                    recEmail={recEmail}
                    setRecEmail={setRecEmail}
                    recCode={recCode}
                    setRecCode={setRecCode}
                    newPassword={newPassword}
                    setNewPassword={setNewPassword}
                    confirmPassword={confirmPassword}
                    setConfirmPassword={setConfirmPassword}
                    recLoading={recLoading}
                    recError={recError}
                    resendLoading={recResendLoading}
                    resendSuccess={recResendSuccess}
                    onPrimaryAction={handleRecoverPrimaryAction}
                    onResendCode={handleRecoverResendCode}
                    onSwitchMode={() => {
                      setMode('login');
                      setRecoverStep('request');
                      setRecCode('');
                      setNewPassword('');
                      setConfirmPassword('');
                      setRecError(null);
                      setRecResendSuccess(false);
                    }}
                  />
                )}
                {mode === 'verify' && (
                  <VerifyForm
                    verifEmail={verifEmail}
                    setVerifEmail={setVerifEmail}
                    verifCode={verifCode}
                    setVerifCode={setVerifCode}
                    verifResendLoading={verifResendLoading}
                    verifResendSuccess={verifResendSuccess}
                    verifSubmitLoading={verifSubmitLoading}
                    verifSubmitSuccess={verifSubmitSuccess}
                    verifSubmitError={verifSubmitError}
                    verifResendSecondsLeft={verifResendSecondsLeft}
                    hasSentCode={verifLastSentAt !== null}
                    onPrimaryAction={handleVerifyPrimaryAction}
                    onResendCode={handleResendCode}
                    onSwitchMode={() => {
                      setMode('login');
                      setVerifLastSentAt(null);
                      setVerifCode('');
                      setVerifResendSuccess(false);
                      setVerifSubmitSuccess(false);
                      setVerifSubmitError(null);
                    }}
                  />
                )}
              </View>
            </View>
            </Animated.View>
          </Animated.View>
        </View>

        <View
          style={[
            styles.bottomDock,
            {
              paddingBottom: ui.bottomDockInset,
              paddingHorizontal: ui.horizontalPadding,
            },
          ]}
          onLayout={(event) => {
            const nextHeight = Math.ceil(event.nativeEvent.layout.height);
            if (nextHeight !== bottomDockHeight) {
              setBottomDockHeight(nextHeight);
            }
          }}
          pointerEvents="none"
        >
          <View style={{ width: '100%', maxWidth: ui.contentMaxWidth }}>
            <View
              style={[
                styles.footer,
                {
                  borderTopColor: withAlpha(palette.uiBadgeAccentText, 0.45),
                  marginTop: ui.bottomDockPadding,
                  maxWidth: ui.contentMaxWidth,
                },
              ]}
            >
              <Text
                style={[styles.footerText, { color: `${ivory}99`, fontSize: ui.footerTextSize }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
                allowFontScaling={false}
              >
                {t('main.footer')}
              </Text>
            </View>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

/* ─────────────── STYLES ─────────────── */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  safeArea: {
    flex: 1,
  },
  contentRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  formSection: {
    width: '100%',
    alignSelf: 'center',
    padding: 4,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  formViewport: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  footer: {
    width: '100%',
    paddingTop: 10,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  footerText: {
    textAlign: 'center',
    // Industry-standard for legal/copyright lines: clean grotesque
    // sans-serif, all caps, wide tracking. Uses platform sans fallback
    // chain (SF Pro on iOS, Roboto on Android) for a corporate,
    // legally-serious feel without depending on a custom font load.
    fontFamily: 'sans-serif-medium',
    fontWeight: '500',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    opacity: 0.78,
  },
  bottomDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
});
