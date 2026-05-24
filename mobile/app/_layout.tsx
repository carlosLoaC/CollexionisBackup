import {
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
    useFonts,
} from '@expo-google-fonts/cormorant-garamond';
import { FontAwesome5 } from '@expo/vector-icons';
import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandLaunchScreen } from '../components/ui/BrandLaunchScreen';
import { ScreenBackground } from '../components/ui/ScreenBackground';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { I18nProvider } from '../contexts/I18nContext';
import { SearchProvider } from '../contexts/SearchContext';
import { ThemeProvider as AppThemeProvider } from '../contexts/ThemeContext';
import { ReactQueryProvider } from '../contexts/ReactQueryProvider';
import { usePushNotifications } from '../hooks/use-push-notifications';
import { computeBrandAnchor } from '../common/brand-anchor';
import { bootMutationOutbox } from '../utils/mutation-handlers';
import { setAppShellReady } from '../utils/app-shell-ready';
import { bootstrapInventoryStore } from '../stores/inventory';

SplashScreen.preventAutoHideAsync();
bootMutationOutbox();
void bootstrapInventoryStore();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
    ...FontAwesome5.font,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <I18nProvider>
          <AuthProvider>
            <AppThemeProvider>
              <RootLayoutContent fontsLoaded={fontsLoaded} />
            </AppThemeProvider>
          </AuthProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootLayoutContent({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { user, actorId, loading } = useAuth();
  const authReady = !loading && (!user || !!actorId);
  const [nativeSplashHidden, setNativeSplashHidden] = useState(false);
  // true = morph done, app content visible; false = still showing splash exclusively
  const [brandLaunchDone, setBrandLaunchDone] = useState(false);
  // true = splash overlay fully gone (unmounted); starts true if launch already completed
  const [splashRemoved, setSplashRemoved] = useState(false);
  const splashOverlayOpacity = useRef(new Animated.Value(1)).current;
  const isAuthenticated = !!user && !!actorId;
  const wasAuthenticatedRef = useRef(isAuthenticated);
  // App content fades in smoothly during the splash reveal — driven by
  // the same timeline as the splash's black cover fadeout, so both
  // layers crossfade in perfect sync (no abrupt switch).
  const appContentOpacity = useRef(new Animated.Value(0)).current;
  usePushNotifications(actorId ?? user?.actorId ?? null);

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const targetAnchor = useMemo(
    () => computeBrandAnchor({ width, height, topInset: insets.top, bottomInset: insets.bottom }),
    [width, height, insets.top, insets.bottom],
  );

  useEffect(() => {
    if (nativeSplashHidden || !fontsLoaded) return;

    void SplashScreen.hideAsync()
      .catch(() => null)
      .finally(() => setNativeSplashHidden(true));
  }, [fontsLoaded, nativeSplashHidden]);

  // Once the user is authenticated, the brand lockup overlay must
  // disappear — it was only acting as the visual header for the
  // pre-auth Main screen. Tabs and authenticated screens have their
  // own headers/branding.
  useEffect(() => {
    if (splashRemoved) return;
    if (!isAuthenticated) return;
    // Defensive: if auth resolved BEFORE the splash intro could fire
    // onRevealStart, the app content is still at opacity 0. Force it
    // to 1 here so the user never sees a black screen after the splash
    // overlay fades out.
    appContentOpacity.setValue(1);
    Animated.timing(splashOverlayOpacity, {
      toValue: 0,
      duration: 260,
      useNativeDriver: true,
    }).start(() => {
      setSplashRemoved(true);
      // Mark the app shell as ready so in-app loaders (BrandedLoader
      // inside ContentTransition) are allowed to draw. Until now the
      // splash overlay WAS the loading affordance; any screen-level
      // loader rendered during the splash window would flash as a
      // "ghost loading" the instant the splash finishes fading.
      setAppShellReady();
    });
  }, [appContentOpacity, isAuthenticated, splashRemoved, splashOverlayOpacity]);

  // Logout (isAuthenticated: true → false): the splash overlay was
  // already removed during the previous login. We do NOT remount it
  // (would replay the intro animation gratuitously). Just keep the
  // app content visible — Main pre-auth renders its own lockup.
  useEffect(() => {
    const wasAuthed = wasAuthenticatedRef.current;
    wasAuthenticatedRef.current = isAuthenticated;
    if (wasAuthed && !isAuthenticated) {
      appContentOpacity.setValue(1);
    }
  }, [appContentOpacity, isAuthenticated]);

  if (!nativeSplashHidden) return null;

  const navigationTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: 'transparent',
    },
  };

  // Mount the full app tree from the start so the splash overlay can
  // fade onto an already-painted Main screen — no Phase1→Phase2 hard
  // switch, no mount-cost frame drop, no flicker.
  const appReady = fontsLoaded && authReady;

  return (
    <ReactQueryProvider>
      <SearchProvider>
        <ThemeProvider value={navigationTheme}>
          <View style={{ flex: 1, backgroundColor: '#000000' }}>
            {/* App content — mounted always; fades in smoothly during
                the splash reveal so the background color transitions
                from black to theme without any visible step. */}
            <Animated.View
              style={{ flex: 1, opacity: appContentOpacity }}
              pointerEvents={brandLaunchDone || splashRemoved ? 'auto' : 'none'}
            >
              <ScreenBackground screenName="app" />
              <View style={{ flex: 1, zIndex: 1 }}>
                <Slot />
              </View>
            </Animated.View>

            {/* Splash overlay — stays mounted while the user is in
                the pre-auth Main screen, acting as its visual brand
                header. As soon as the user is authenticated, the
                overlay fades out (260ms) and unmounts so it never
                covers Tabs/authenticated screens. */}
            {!splashRemoved && (
            <Animated.View
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, opacity: splashOverlayOpacity }}
              pointerEvents={isAuthenticated ? 'none' : 'box-none'}
            >
              <BrandLaunchScreen
                readyToExit={appReady}
                targetAnchor={targetAnchor}
                onRevealStart={() => {
                  // Crossfade the app content in over the same window as
                  // the splash's black cover fadeout (THEME_REVEAL_MS).
                  // sin-easing matches the cover's easing for a perfectly
                  // smooth crossfade.
                  Animated.timing(appContentOpacity, {
                    toValue: 1,
                    duration: 1600,
                    useNativeDriver: true,
                  }).start();
                }}
                onOutroComplete={() => {
                  setBrandLaunchDone(true);
                  // Defensive: if onRevealStart fired but the parent
                  // overlay-fade hasn’t kicked in yet (user not authed),
                  // make sure the app content is fully revealed once the
                  // morph ends — the splash brand has done its job.
                  appContentOpacity.setValue(1);
                }}
              />
            </Animated.View>
            )}
          </View>
        </ThemeProvider>
      </SearchProvider>
    </ReactQueryProvider>
  );
}
