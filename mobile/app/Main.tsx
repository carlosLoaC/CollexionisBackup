import { LinearGradient } from '@/components/ui/AppLinearGradient';
import MaskedView from '@react-native-masked-view/masked-view';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Linking,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type TextStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LoginForm from '../components/forms/Login.form';
import RecoverForm from '../components/forms/Recover.form';
import RegisterForm, { type RegisterData } from '../components/forms/Register.form';
import VerifyForm from '../components/forms/Verify.form';
import { withAlpha } from '../constants/globals';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../contexts/I18nContext';
import { useBiometrics } from '../hooks/use-biometrics';
import { useThemePalette } from '../hooks/use-theme-palette';

type ThemePalette = ReturnType<typeof useThemePalette>;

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
  // Este useEffect es solo para debug
  useEffect(() => {
    if (user && actorId) {
      router.replace('/(tabs)/Home' as any);
    }
  }, [actorId, user, router]);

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
  const [verifStep, setVerifStep] = useState<'request' | 'code'>('request');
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
        setVerifStep('code');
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
      setVerifStep('code');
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
    if (verifStep === 'request') {
      await handleVerifyRequestCode();
      return;
    }

    await handleVerifyCode();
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

  const ui = useMemo(() => {
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    const modeCompression = mode === 'register' ? 0.8 : mode === 'verify' ? 0.88 : mode === 'recover' ? 0.94 : 1;
    const safeViewportHeight = Math.max(height - insets.top - insets.bottom, 0);
    const isCompactHeight = safeViewportHeight < 770;
    const verticalScale = clamp(safeViewportHeight / 820, 0.8, 1.18);
    const horizontalScale = clamp(width / 390, 0.84, 1.38);
    const orientationCompression = width > height ? 0.86 : 1;
    const shortestSide = Math.min(width, height);
    const baseScale = clamp((shortestSide / 390) * verticalScale * modeCompression, 0.72, 1.24);
    const headerScale = clamp(horizontalScale * verticalScale * modeCompression * orientationCompression, 0.66, 1.2);
    const readingWidthScale = clamp(width / 420, 0.82, 1.1);

    const horizontalPadding = clamp(Math.round(width * 0.07), 16, 48);
    const contentTopInset = clamp(Math.round(insets.top * 0.78 + safeViewportHeight * 0.065), 30, 96);
    const topPadding = contentTopInset;
    const bottomPadding = clamp(Math.round(safeViewportHeight * 0.015), 8, 24);
    const bottomDockInset = Math.max(insets.bottom, 10);
    const bottomDockPadding = clamp(Math.round(12 * baseScale), 10, 18);
    const bottomDockReserve = bottomDockHeight + bottomPadding;
    const brandNameFont = clamp(Math.round(28 * headerScale), 21, 42);
    const brandBadgeSize = clamp(Math.round(brandNameFont * 1.16), 38, 60);
    const brandGap = clamp(Math.round(brandBadgeSize * 0.22), 4, 12);

    return {
      isCompactHeight,
      baseScale,
      horizontalPadding,
      topPadding,
      bottomPadding,
      contentMinHeight: safeViewportHeight,
      contentMaxWidth: clamp(Math.round(width * 0.92), 320, 920),
      formMaxWidth: clamp(Math.round(width * 0.9), 300, 560),
      heroMaxWidth: clamp(Math.round(width * 0.9), 300, 560),
      heroDescMaxWidth: clamp(Math.round(width * 0.92), 300, 620),
      heroBadgeSize: clamp(Math.round(9.2 * headerScale), 8, 11),
      heroBadgeSpacing: clamp(2.6 * headerScale, 1.2, 4.2),
      heroTitleGap: clamp(Math.round(2.6 * baseScale), 1, 4),
      brandMaxWidth: clamp(Math.round(width * 0.9), 280, 700),

      brandGap,
      brandBadgeSize,
      brandNameFont: clamp(Math.round(brandNameFont * 0.92), 20, 38),
      brandNameSpacing: clamp(4.4 * headerScale, 2.2, 8.2),

      heroTitleSize: clamp(Math.round(30 * headerScale * readingWidthScale), 20, 41),
      heroTitleLineHeight: clamp(Math.round(35 * headerScale * readingWidthScale), 24, 48),
      heroDescSize: clamp(Math.round(11.8 * headerScale * readingWidthScale), 10, 14),
      heroDescLineHeight: clamp(Math.round(17 * headerScale * readingWidthScale), 14, 22),
      heroDescGap: clamp(Math.round(4.5 * headerScale), 2, 8),

      sectionGap: clamp(Math.round(17 * baseScale), 10, 28),
      footerGapTop: clamp(Math.round(20 * baseScale), 14, 26),
      footerTextSize: clamp(Math.round(10.5 * baseScale), 10, 14),
      bottomDockInset,
      bottomDockPadding,
      bottomDockReserve,
    };
  }, [bottomDockHeight, height, insets.bottom, insets.top, mode, width]);

  if (user && actorId) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <ScrollView
          bounces={false}
          alwaysBounceVertical={false}
          overScrollMode="never"
          contentContainerStyle={[
            styles.scrollContent,
            {
              minHeight: ui.contentMinHeight,
              paddingHorizontal: ui.horizontalPadding,
              paddingTop: ui.topPadding,
              paddingBottom: ui.bottomDockReserve,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View
            style={{
              width: '100%',
              maxWidth: ui.contentMaxWidth,
              flexGrow: 1,
              alignItems: 'center',
              opacity: fadeIn,
              transform: [{ translateY }],
            }}
          >
            {/* BRAND */}
            <View style={[styles.brandRow, { gap: ui.brandGap, marginBottom: ui.sectionGap, maxWidth: ui.brandMaxWidth }]}>
              <View
                style={[
                  styles.brandLogoHolder,
                  {
                    width: ui.brandBadgeSize,
                    height: ui.brandBadgeSize,
                    shadowColor: withAlpha(palette.accent, 0.28),
                  },
                ]}
              >
                <Image
                  source={require('../assets/images/logo-cx.transparent.png')}
                  resizeMode="contain"
                  style={{
                    width: ui.brandBadgeSize,
                    height: ui.brandBadgeSize,
                  }}
                />

                <MaskedView
                  style={StyleSheet.absoluteFillObject}
                  maskElement={
                    <Image
                      source={require('../assets/images/logo-cx.transparent.png')}
                      resizeMode="contain"
                      style={{
                        width: ui.brandBadgeSize,
                        height: ui.brandBadgeSize,
                      }}
                    />
                  }
                >
                  <LinearGradient
                    colors={[
                      withAlpha(palette.ivoryWhite, 0.26),
                      withAlpha(palette.accent, 0.18),
                      withAlpha(palette.background, 0.2),
                    ]}
                    start={{ x: 0.92, y: 0.04 }}
                    end={{ x: 0.08, y: 0.96 }}
                    style={StyleSheet.absoluteFillObject}
                  />
                </MaskedView>
              </View>
              <View style={styles.brandNameWrap}>
                <GradientText
                  text="Collexionis"
                  style={[
                    styles.brandName,
                    {
                      fontSize: ui.brandNameFont,
                      letterSpacing: ui.brandNameSpacing,
                    },
                  ]}
                  palette={palette}
                  numberOfLines={1}
                  minimumFontScale={0.82}
                  colors={[
                    withAlpha(palette.ivoryWhite, 0.98),
                    withAlpha(palette.ivoryWhite, 0.94),
                    withAlpha(palette.accent, 0.24),
                    withAlpha(palette.ivoryWhite, 0.98),
                  ]}
                />
              </View>
            </View>

            {/* HERO */}
            <View
              style={[
                styles.heroSection,
                {
                  marginBottom: ui.sectionGap,
                  maxWidth: ui.heroMaxWidth,
                  gap: ui.heroTitleGap,
                },
              ]}
            >
              <View
                pointerEvents="none"
                style={[
                  styles.heroAura,
                  {
                    width: Math.min(ui.heroMaxWidth * 0.52, 250),
                    height: Math.min(ui.heroMaxWidth * 0.52, 250),
                    backgroundColor: withAlpha(palette.accent, 0.045),
                  },
                ]}
              />
              <Text
                style={[
                  styles.heroEyebrow,
                  {
                    color: withAlpha(palette.accent, 0.9),
                    fontSize: ui.heroBadgeSize,
                    letterSpacing: ui.heroBadgeSpacing,
                  },
                ]}
              >
                {t('main.heroPrefix')}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.heroTitle, { color: ivory, fontSize: ui.heroTitleSize, lineHeight: ui.heroTitleLineHeight }]}
              >
                {t('main.heroLine1')}
              </Text>
              <GradientText
                text={t('main.heroLine2')}
                style={[styles.heroTitle, { fontSize: ui.heroTitleSize, lineHeight: ui.heroTitleLineHeight }]}
                palette={palette}
                numberOfLines={1}
                minimumFontScale={0.78}
              />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.heroTitle, { color: withAlpha(palette.ivoryWhite, 0.96), fontSize: ui.heroTitleSize, lineHeight: ui.heroTitleLineHeight }]}
              >
                {t('main.heroLine3')}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[styles.heroTitle, { color: withAlpha(palette.ivoryWhite, 0.96), fontSize: ui.heroTitleSize, lineHeight: ui.heroTitleLineHeight }]}
              >
                {t('main.heroLine4')}
              </Text>
              {!ui.isCompactHeight && (
                <Text style={[styles.heroDesc, { color: `${ivory}D9`, fontSize: ui.heroDescSize, lineHeight: ui.heroDescLineHeight, marginTop: ui.heroDescGap, maxWidth: ui.heroDescMaxWidth }]}>
                  {t('main.heroDesc1')}
                </Text>
              )}
            </View>

            <View style={styles.formViewport}>
              {/* FORM */}
              <View style={[styles.formSection, { maxWidth: ui.formMaxWidth }]}>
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
                        setVerifStep('request');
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
                    verifStep={verifStep}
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
                    onPrimaryAction={handleVerifyPrimaryAction}
                    onResendCode={handleResendCode}
                    onSwitchMode={() => {
                      setMode('login');
                      setVerifStep('request');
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
        </ScrollView>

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
              <Text style={[styles.footerText, { color: `${ivory}99`, fontSize: ui.footerTextSize }]}>
                {t('main.footer')}
              </Text>
              {!ui.isCompactHeight && (
                <Text style={[styles.footerText, { color: `${ivory}99`, fontSize: ui.footerTextSize }]}>collexionis@gmail.com</Text>
              )}
            </View>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

/* ─────────────── GRADIENT TEXT ─────────────── */
function GradientText({
  text,
  style,
  palette,
  numberOfLines,
  minimumFontScale,
  colors,
}: {
  text: string;
  style: StyleProp<TextStyle>;
  palette: ThemePalette;
  numberOfLines?: number;
  minimumFontScale?: number;
  colors?: readonly [string, string, ...string[]];
}) {
  return (
    <MaskedView
      maskElement={
        <Text
          style={[style, { color: 'black' }]}
          numberOfLines={numberOfLines}
          adjustsFontSizeToFit={typeof numberOfLines === 'number'}
          minimumFontScale={minimumFontScale}
        >
          {text}
        </Text>
      }
    >
      <LinearGradient
        colors={
          colors ?? [
            palette.ivoryWhite,
            palette.accent,
            withAlpha(palette.ivoryWhite, 0.9),
          ]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
      >
        <Text
          style={[style, { opacity: 0 }]}
          numberOfLines={numberOfLines}
          adjustsFontSizeToFit={typeof numberOfLines === 'number'}
          minimumFontScale={minimumFontScale}
        >
          {text}
        </Text>
      </LinearGradient>
    </MaskedView>
  );
}

/* ─────────────── STYLES ─────────────── */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%' },
  brandLogoHolder: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  brandName: {
    fontFamily: 'CormorantGaramond_700Bold',
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  brandNameWrap: {
    flexShrink: 1,
    position: 'relative',
    justifyContent: 'center',
  },
  heroSection: {
    alignItems: 'center',
    overflow: 'hidden',
    width: '100%',
    position: 'relative',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  heroAura: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.42,
    top: '24%',
    alignSelf: 'center',
    transform: [{ scaleX: 1.1 }],
  },
  heroEyebrow: {
    textAlign: 'center',
    textTransform: 'uppercase',
    fontFamily: 'CormorantGaramond_700Bold',
  },
  heroTitle: {
    fontFamily: 'CormorantGaramond_700Bold',
    textAlign: 'center',
  },
  heroDesc: {
    textAlign: 'center',
    opacity: 0.9,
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
    justifyContent: 'center',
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
    opacity: 0.86,
  },
  bottomDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
});
