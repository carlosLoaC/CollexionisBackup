/**
 * usePushNotifications
 *
 * Requests push permission, obtains the Expo Push Token and registers it with
 * the notifications service backend.  Also sets up foreground notification
 * handlers and handles notification-tap navigation.
 *
 * Wire into the root layout once the user is authenticated.
 */
import { resolvePushNavigation } from '@/utils/notification-navigation';
import { emitNotificationsRefresh } from '@/utils/notifications-refresh-events';
import { notificationsApi } from '@collexionis/lib';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { InteractionManager, Platform } from 'react-native';

// Show alerts for foreground notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export function usePushNotifications(actorId: string | null) {
  const router = useRouter();
  const registeredTokenRef = useRef<string | null>(null);
  const notificationListener = useRef<Notifications.EventSubscription | null>(null);
  const responseListener = useRef<Notifications.EventSubscription | null>(null);

  useEffect(() => {
    if (!actorId) return;

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let interactionHandle: { cancel?: () => void } | null = null;

    const register = async () => {
      try {
        // Push only works on real devices
        if (!Device.isDevice) return;

        // Request / confirm permission
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }
        if (finalStatus !== 'granted') return;

        // Android needs a default channel
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'default',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#F4C542',
          });
        }

        const projectId =
          (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
            ?.projectId || Constants.easConfig?.projectId;

        const tokenResponse = projectId
          ? await Notifications.getExpoPushTokenAsync({ projectId })
          : await Notifications.getExpoPushTokenAsync();
        const { data: token } = tokenResponse;
        if (cancelled || !token) return;

        registeredTokenRef.current = token;
        const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
        await notificationsApi.registerPushToken(token, platform);
      } catch (err) {
        // Push registration is non-critical for app boot, but in development
        // we log failures so token registration issues are diagnosable.
        if (__DEV__) {
          console.warn('[PushNotifications] registration failed', {
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
    };

    interactionHandle = InteractionManager.runAfterInteractions(() => {
      timeoutId = setTimeout(() => {
        if (cancelled) return;
        void register();
      }, 1200);
    });

    // Handle notification received while app is in foreground (already shown as alert by handler)
    notificationListener.current = Notifications.addNotificationReceivedListener(() => {
      emitNotificationsRefresh();
    });

    // Handle tap on notification (foreground or background)
    responseListener.current = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      emitNotificationsRefresh();
      const target = resolvePushNavigation(data);
      if (target.params) {
        router.push({ pathname: target.pathname, params: target.params } as any);
      } else {
        router.push(target.pathname as any);
      }
    });

    return () => {
      cancelled = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      interactionHandle?.cancel?.();
      notificationListener.current?.remove();
      responseListener.current?.remove();

      // Deregister token on unmount (logout / account switch)
      if (registeredTokenRef.current) {
        void notificationsApi.deregisterPushToken(registeredTokenRef.current).catch(() => null);
        registeredTokenRef.current = null;
      }
    };
  }, [actorId, router]);
}
