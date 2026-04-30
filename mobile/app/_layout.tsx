import {
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
    useFonts,
} from '@expo-google-fonts/cormorant-garamond';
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
import { useThemePalette } from '../hooks/use-theme-palette';
import { computeBrandAnchor } from '../common/brand-anchor';

SplashScreen.preventAutoHideAsync();

let hasCompletedBrandLaunch = false;

// How long the splash overlay lingers after the morph ends, fading to
// transparent — gives the Main screen lockup time to appear underneath
// before the overlay is removed. Keep ≤ 250 ms to feel instant.
const SPLASH_FADEOUT_MS = 220;

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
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
  const palette = useThemePalette();
  const { user, actorId, loading } = useAuth();
  const authReady = !loading && (!user || !!actorId);
  const [nativeSplashHidden, setNativeSplashHidden] = useState(false);
  // true = morph done, app content visible; false = still showing splash exclusively
  const [brandLaunchDone, setBrandLaunchDone] = useState(hasCompletedBrandLaunch);
  // true = splash overlay fully gone (unmounted); starts true if launch already completed
  const [splashRemoved, setSplashRemoved] = useState(hasCompletedBrandLaunch);
  const splashOverlayOpacity = useRef(new Animated.Value(1)).current;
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

  if (!nativeSplashHidden) return null;

  // Phase 1 — splash exclusive (app not yet mounted, avoids premature auth check flicker)
  if (!brandLaunchDone) {
    return (
      <BrandLaunchScreen
        readyToExit={fontsLoaded && authReady}
        targetAnchor={targetAnchor}
        onOutroComplete={() => {
          hasCompletedBrandLaunch = true;
          setBrandLaunchDone(true);
        }}
      />
    );
  }

  if (!fontsLoaded || !authReady) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.background }}>
        <ScreenBackground screenName="boot" />
      </View>
    );
  }

  const navigationTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: 'transparent',
    },
  };

  return (
    <ReactQueryProvider>
      <SearchProvider>
        <ThemeProvider value={navigationTheme}>
          <View style={{ flex: 1, backgroundColor: palette.background }}>
            <ScreenBackground screenName="app" />
            <View style={{ flex: 1, zIndex: 1 }}>
              <Slot />
            </View>

            {/* Phase 2 — a brief dark veil fades out after the splash morph so the
                geometry change from stacked-launch to horizontal-home lockup is
                invisible to the user. Duration is kept short (≤250 ms) so it
                reads as a natural continuation of the splash reveal. */}
            {!splashRemoved && (
              <Animated.View
                pointerEvents="none"
                style={[
                  { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50,
                    backgroundColor: palette.background },
                  { opacity: splashOverlayOpacity },
                ]}
                onLayout={() => {
                  Animated.timing(splashOverlayOpacity, {
                    toValue: 0,
                    duration: SPLASH_FADEOUT_MS,
                    useNativeDriver: true,
                  }).start(() => setSplashRemoved(true));
                }}
              />
            )}
          </View>
        </ThemeProvider>
      </SearchProvider>
    </ReactQueryProvider>
  );
}
