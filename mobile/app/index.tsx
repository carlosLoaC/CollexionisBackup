import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useAppUpdates } from '../hooks/use-app-updates';
import { useThemePalette } from '../hooks/use-theme-palette';

export default function RootIndex() {
  const { loading, user, actorId, logout } = useAuth();
  useAppUpdates(); // Escuchar OTA updates
  const router = useRouter();
  const palette = useThemePalette();
  const authDebug = process.env.EXPO_PUBLIC_AUTH_DEBUG === '1';

  useEffect(() => {
    if (authDebug) {
      console.log('[RootIndex:route-check]', {
        loading,
        hasUser: !!user,
        actorId: actorId || null,
        authUserId: user?.authUserId || user?.id || null,
      });
    }

    if (loading) return;
    if (user && !actorId) {
      const timer = setTimeout(() => {
        void logout().catch(() => null).finally(() => {
          router.replace('/Main');
        });
      }, 2200);

      if (authDebug) {
        console.log('[RootIndex:route-wait]', {
          reason: 'user_without_actor',
          authUserId: user?.authUserId || user?.id || null,
        });
      }
      return () => clearTimeout(timer);
    }

    if (user) {
      if (authDebug) {
        console.log('[RootIndex:route-go-tabs]', {
          actorId,
          authUserId: user?.authUserId || user?.id || null,
        });
      }
      router.replace('/(tabs)/Home' as any);
    } else {
      if (authDebug) {
        console.log('[RootIndex:route-go-main]');
      }
      router.replace('/Main');
    }
  }, [actorId, authDebug, loading, logout, user, router]);

  return <View style={{ flex: 1, backgroundColor: palette.background }} />;
}
