import { Fonts } from '@/constants/globals';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import type { ContextualHeaderProps } from '@/components/ui/ContextualHeader';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { CoinStackIcon } from '@/components/ui/icons/CoinStackIcon';

/** Animated chip icon that rotates smoothly when rotateDeg changes. */
function RotatableChipIcon({
  name,
  family,
  size,
  color,
  rotateDeg,
  style,
}: {
  name: string;
  family?: 'ionicons' | 'material' | 'fontawesome5' | 'coinstack';
  size: number;
  color: string;
  rotateDeg: number;
  style?: object;
}) {
  const rotation = useRef(new Animated.Value(rotateDeg)).current;
  useEffect(() => {
    Animated.timing(rotation, {
      toValue: rotateDeg,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [rotateDeg, rotation]);
  const transform = [
    {
      rotate: rotation.interpolate({
        inputRange: [0, 360],
        outputRange: ['0deg', '360deg'],
      }),
    },
  ];
  return (
    <Animated.View style={[style, { transform }]}>
      {family === 'material' ? (
        <MaterialCommunityIcons name={name as any} size={size} color={color} />
      ) : family === 'fontawesome5' ? (
        <FontAwesome5 name={name as any} size={size} color={color} solid />
      ) : family === 'coinstack' ? (
        <CoinStackIcon size={size + 1} color={color} />
      ) : (
        <Ionicons name={name as any} size={size} color={color} />
      )}
    </Animated.View>
  );
}

import { ThemedText } from '@/components/ui/themed-text';

type Props = {
  title: string;
  subtitle?: string;
  header?: ContextualHeaderProps;
};

export function CollectorLayerHeader({ title, subtitle, header }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const resolvedTitle = title.includes('.') ? t(title) : title;
  const chips = header?.chips ?? [];
  const [rightWidth, setRightWidth] = useState(0);
  const scale = useMemo(() => Math.max(0.88, Math.min(1.16, width / 390)), [width]);
  const tightWidth = width <= 360;
  const iconSize = tightWidth ? 18 : 19;

  // Keep first paint instant (opacity 1). Only animate when title actually changes.
  const titleOpacity = useRef(new Animated.Value(1)).current;
  const [displayTitle, setDisplayTitle] = useState(resolvedTitle);
  const lastTitleRef = useRef(resolvedTitle);
  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (resolvedTitle === lastTitleRef.current) return;
    lastTitleRef.current = resolvedTitle;
    Animated.timing(titleOpacity, {
      toValue: 0,
      duration: 140,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setDisplayTitle(resolvedTitle);
      Animated.timing(titleOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [resolvedTitle, titleOpacity]);

  const activeColor = palette.accentGold;
  const valueColor = palette.ivoryWhite;

  const resolveToneStyle = (tone?: 'info' | 'cta' | 'warn' | 'success') => {
    switch (tone) {
      case 'cta':
        return {
          bg: withAlpha(palette.accentGold, 0.14),
          border: withAlpha(palette.accentGold, 0.42),
          fg: palette.accentGold,
        };
      case 'success':
        return {
          bg: withAlpha(palette.collectorSuccess, 0.14),
          border: withAlpha(palette.collectorSuccess, 0.4),
          fg: palette.collectorSuccess,
        };
      case 'warn':
        return {
          bg: withAlpha(palette.collectorDanger, 0.12),
          border: withAlpha(palette.collectorDanger, 0.36),
          fg: palette.collectorDanger,
        };
      case 'info':
      default:
        return {
          bg: withAlpha(palette.ivoryWhite, 0.06),
          border: withAlpha(palette.ivoryWhite, 0.14),
          fg: valueColor,
        };
    }
  };

  return (
    <View style={styles.root}>
      <View style={[styles.leftCluster, { paddingRight: rightWidth > 0 ? rightWidth + 12 : 12 }]}>
        {subtitle ? (
          <ThemedText
            style={[
              styles.subtitle,
              {
                color: withAlpha(palette.ivoryWhite, 0.52),
                fontSize: Math.round((tightWidth ? 11 : 12) * scale),
                lineHeight: Math.round((tightWidth ? 13 : 14) * scale),
              },
            ]}
            numberOfLines={1}
          >
            {subtitle.includes('.') ? t(subtitle) : subtitle}
          </ThemedText>
        ) : null}
        <Animated.View style={{ opacity: titleOpacity, marginTop: subtitle ? -2 : 0 }}>
          <ThemedText
            style={[
              styles.title,
              {
                color: palette.ivoryWhite,
                fontSize: Math.round((tightWidth ? 27 : 29) * scale),
                lineHeight: Math.round((tightWidth ? 30 : 32) * scale),
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
          >
            {displayTitle}
          </ThemedText>
        </Animated.View>
      </View>

      {chips.length > 0 || header?.rightSlot ? (
        <View
          style={styles.rightCluster}
          onLayout={(event) => {
            const measured = Math.max(0, Math.ceil(event.nativeEvent.layout.width));
            if (measured !== rightWidth) setRightWidth(measured);
          }}
        >
          <ScrollView
            style={styles.contextScroll}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.contextRail}
            keyboardShouldPersistTaps="handled"
          >
            {chips.map((chip, idx) => {
              const isActive = chip.active === true;
              const hasValue = chip.value !== undefined && chip.value !== null && chip.value !== '';
              const toneStyle = resolveToneStyle(chip.tone);
              const isPressable = typeof chip.onPress === 'function';
              const itemStyle = [
                isPressable ? styles.item : styles.plainItem,
                idx > 0 ? styles.itemSpacer : null,
              ];
              const visualColor = isActive ? activeColor : toneStyle.fg;
              const content = (
                <>
                  {chip.icon ? (
                    <RotatableChipIcon
                      name={chip.icon as any}
                      family={chip.iconFamily}
                      size={iconSize}
                      color={visualColor}
                      rotateDeg={chip.iconRotateDeg ?? 0}
                      style={styles.icon}
                    />
                  ) : null}
                  {hasValue ? (
                    <ThemedText style={[styles.value, { color: visualColor }]} numberOfLines={1}>
                      {String(chip.value)}
                    </ThemedText>
                  ) : null}
                </>
              );
              if (isPressable) {
                return (
                  <Pressable
                    key={chip.key}
                    onPress={chip.onPress}
                    hitSlop={6}
                    style={({ pressed }) => [
                      ...itemStyle,
                      {
                        opacity: pressed ? 0.6 : 1,
                        backgroundColor: toneStyle.bg,
                        borderColor: toneStyle.border,
                      },
                    ]}
                  >
                    {content}
                  </Pressable>
                );
              }
              return (
                <View key={chip.key} style={itemStyle}>
                  {content}
                </View>
              );
            })}
          </ScrollView>
          {header?.rightSlot ? <View style={styles.rightSlot}>{header.rightSlot}</View> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  leftCluster: {
    width: '100%',
    minWidth: 0,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 29,
    lineHeight: 34,
    letterSpacing: 0.24,
  },
  subtitle: {
    fontFamily: Fonts.serif,
    letterSpacing: 0.18,
    marginBottom: 0,
  },
  rightCluster: {
    position: 'absolute',
    right: 2,
    top: 0,
    bottom: 0,
    maxWidth: '69%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  contextScroll: {
    maxWidth: '100%',
  },
  contextRail: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingLeft: 6,
    paddingRight: 4,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  plainItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  icon: {
    marginRight: 0,
    marginBottom: 0,
  },
  itemSpacer: {
    marginLeft: 12,
  },
  value: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.08,
    fontVariant: ['tabular-nums'],
  },
  rightSlot: {
    marginLeft: 12,
  },
});
