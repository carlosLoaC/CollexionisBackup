/**
 * ColdStartOverlay — premium non-blocking pill shown when a tracked
 * network call exceeds ~2.5s. Communicates to the user that the
 * backend is waking up (Render free-tier cold-start) instead of
 * leaving them with a silent spinner.
 *
 * Design:
 *  - Top-floating GlassSurface pill (mono-material with the header).
 *  - Theme-aware accent (primary) so each theme owns the overlay.
 *  - Animated breathing dot so the user perceives progress.
 *  - Copy is i18n-ready via I18nContext.
 */

import { withAlpha } from '@/constants/globals';
import { useColdStart } from '@/contexts/ColdStartContext';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassSurface } from './GlassSurface';

export function ColdStartOverlay() {
  const { visible, activeLabel } = useColdStart();
  const { t } = useI18n();
  const palette = useThemePalette();

  const dotAnim = useRef(new Animated.Value(0)).current;
  const pillAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.timing(pillAnim, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      Animated.loop(
        Animated.sequence([
          Animated.timing(dotAnim, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(dotAnim, {
            toValue: 0,
            duration: 900,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ).start();
    } else {
      Animated.timing(pillAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start();
      dotAnim.stopAnimation();
    }
  }, [visible, dotAnim, pillAnim]);

  if (!visible) return null;

  const translateY = pillAnim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });
  const opacity = pillAnim;
  const dotScale = dotAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.2] });
  const dotOpacity = dotAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });

  // activeLabel is a short key like 'login' | 'register' | 'email' | 'auth' | 'feed'.
  // We map it to its translated copy; unknown/empty falls back to the generic message.
  const KNOWN_LABELS = new Set(['auth', 'login', 'register', 'email', 'feed']);
  const label = activeLabel && KNOWN_LABELS.has(activeLabel)
    ? t(`coldStart.${activeLabel}`)
    : t('coldStart.default');

  return (
    <SafeAreaView pointerEvents="box-none" edges={['top']} style={styles.safe}>
      <Animated.View style={[styles.center, { transform: [{ translateY }], opacity }]} pointerEvents="none">
        <GlassSurface accent="primary" radius={22} style={styles.pill} intensity={44}>
          <View style={styles.row}>
            <Animated.View
              style={[
                styles.dot,
                {
                  backgroundColor: palette.primary,
                  shadowColor: palette.primary,
                  transform: [{ scale: dotScale }],
                  opacity: dotOpacity,
                },
              ]}
            />
            <Text numberOfLines={1} style={[styles.text, { color: palette.ivoryWhite }]}>{label}</Text>
            <Text style={[styles.hint, { color: withAlpha(palette.ivoryWhite, 0.6) }]} numberOfLines={1}>
              {t('coldStart.hint')}
            </Text>
          </View>
        </GlassSurface>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 9999,
  },
  center: {
    alignItems: 'center',
    paddingTop: 6,
  },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 220,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    shadowOpacity: 0.7,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  hint: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
});
