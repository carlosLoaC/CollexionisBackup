import { useThemePalette } from '@/hooks/use-theme-palette';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ThemedText } from '../ui/themed-text';
import { WelcomeCard } from './WelcomeCard';
import { WelcomeContent } from './welcome.types';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

type Props = {
  content: WelcomeContent;
  native?: boolean;
  nativeExpanded?: boolean;
};

function NativeWelcomeContent({ content, expanded = false }: { content: WelcomeContent; expanded?: boolean }) {
  const palette = useThemePalette();
  const { t } = useI18n();

  return (
    <View style={[styles.nativeContainer, expanded ? styles.nativeExpandedContainer : null]}>
      <ThemedText style={[styles.nativeMission, { color: palette.textSecondary }]}>
        {content.mission}
      </ThemedText>

      {expanded ? (
        <View
          style={[
            styles.nativeExpandedBlock,
            {
              backgroundColor: withAlpha(palette.ivoryWhite, 0.03),
              borderColor: withAlpha(palette.ivoryWhite, 0.16),
            },
          ]}
        >
          <ThemedText style={[styles.nativeExplanation, { color: palette.textSecondary }]}>
            {content.explanation}
          </ThemedText>

          <View style={styles.nativeActionList}>
            {content.actions.map((action, index) => (
              <View
                key={`${content.tab}-${index}`}
                style={[
                  styles.nativeActionCard,
                  {
                    backgroundColor: withAlpha(palette.accentGold, 0.04),
                    borderColor: withAlpha(palette.accentGold, 0.36),
                  },
                ]}
              >
                <View
                  style={[
                    styles.nativeActionIndex,
                    {
                      borderColor: withAlpha(palette.accentGold, 0.7),
                      backgroundColor: withAlpha(palette.accentGold, 0.11),
                    },
                  ]}
                >
                  <ThemedText style={[styles.nativeActionIndexText, { color: palette.accentGold }]}>{String(index + 1)}</ThemedText>
                </View>
                <View style={styles.nativeActionBody}>
                  <ThemedText style={[styles.nativeActionText, { color: palette.textPrimary }]}>
                    {action}
                  </ThemedText>
                </View>
              </View>
            ))}
          </View>

          <ThemedText style={[styles.nativeFocus, { color: palette.accentGold }]}>
            {t('welcome.focusLine', { label: content.focusLabel })}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

export function TabWelcome({ content, native = false, nativeExpanded = false }: Props) {
  const { width } = useWindowDimensions();
  const [mountWidth, setMountWidth] = useState<number | null>(null);

  const targetGutter = useMemo(() => Math.round(clamp(width * 0.041, 12, 22)), [width]);
  const inferredParentInset = useMemo(() => {
    if (!mountWidth || width <= 0) return 0;
    return Math.max(0, (width - mountWidth) / 2);
  }, [mountWidth, width]);
  const mountCompensation = Math.max(0, targetGutter - inferredParentInset);

  // Mount-time fade: el primer render usa `mountWidth = null` y por
  // tanto `mountCompensation = targetGutter`. Tras `onLayout` se
  // recomputa y el welcome saltaba horizontalmente. Mantenemos opacity
  // en 0 hasta tener la primera medida, y luego un fade suave para que
  // el usuario solo vea el layout estabilizado.
  const measuredOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (mountWidth === null) return;
    Animated.timing(measuredOpacity, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [mountWidth, measuredOpacity]);

  const handleMountLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    setMountWidth((prev) => {
      if (prev !== null && Math.abs(prev - nextWidth) < 0.5) {
        return prev;
      }
      return nextWidth;
    });
  };

  if (native) {
    return (
      <Animated.View
        style={[styles.mount, { paddingHorizontal: mountCompensation, opacity: measuredOpacity }]}
        onLayout={handleMountLayout}
      >
        <NativeWelcomeContent content={content} expanded={nativeExpanded} />
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[styles.mount, { paddingHorizontal: mountCompensation, opacity: measuredOpacity }]}
      onLayout={handleMountLayout}
    >
      <WelcomeCard content={content} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mount: {
    width: '100%',
  },
  nativeContainer: {
    gap: 12,
    paddingTop: 4,
    paddingBottom: 10,
  },
  nativeExpandedContainer: {
    gap: 14,
    paddingHorizontal: 2,
  },
  nativeMission: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: 25,
    lineHeight: 29,
    letterSpacing: 0.2,
  },
  nativeExplanation: {
    fontSize: 14,
    lineHeight: 22,
  },
  nativeExpandedBlock: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 14,
  },
  nativeActionList: {
    gap: 8,
    paddingTop: 2,
  },
  nativeActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  nativeActionIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    borderWidth: StyleSheet.hairlineWidth,
  },
  nativeActionIndexText: {
    fontSize: 11,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  nativeActionBody: {
    flex: 1,
  },
  nativeActionText: {
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '600',
  },
  nativeFocus: {
    paddingTop: 1,
    fontSize: 10,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
});
