import {
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
    useFonts,
} from '@expo-google-fonts/cormorant-garamond';
import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BrandLaunchScreen } from '../components/ui/BrandLaunchScreen';
import { ScreenBackground } from '../components/ui/ScreenBackground';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { I18nProvider } from '../contexts/I18nContext';
import { SearchProvider } from '../contexts/SearchContext';
import { ThemeProvider as AppThemeProvider } from '../contexts/ThemeContext';
import { ReactQueryProvider } from '../contexts/ReactQueryProvider';
import { usePushNotifications } from '../hooks/use-push-notifications';
import { useThemePalette } from '../hooks/use-theme-palette';

SplashScreen.preventAutoHideAsync();

let hasCompletedBrandLaunch = false;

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
  const [brandLaunchDone, setBrandLaunchDone] = useState(hasCompletedBrandLaunch);
  usePushNotifications(actorId ?? user?.actorId ?? null);

  useEffect(() => {
    if (nativeSplashHidden || !fontsLoaded) return;

    void SplashScreen.hideAsync()
      .catch(() => null)
      .finally(() => setNativeSplashHidden(true));
  }, [fontsLoaded, nativeSplashHidden]);

  if (!nativeSplashHidden) return null;

  if (!brandLaunchDone) {
    return (
      <BrandLaunchScreen
        readyToExit={fontsLoaded && authReady}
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
          </View>
        </ThemeProvider>
      </SearchProvider>
    </ReactQueryProvider>
  );
}
