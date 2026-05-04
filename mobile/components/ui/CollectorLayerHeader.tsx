import { Fonts } from '@/constants/globals';
import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import type { ContextualHeaderProps } from '@/components/ui/ContextualHeader';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { ThemedText } from '@/components/ui/themed-text';

type Props = {
  title: string;
  header?: ContextualHeaderProps;
};

export function CollectorLayerHeader({ title, header }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const resolvedTitle = title.includes('.') ? t(title) : title;
  const chips = header?.chips ?? [];
  const [rightWidth, setRightWidth] = useState(0);
  const scale = useMemo(() => Math.max(0.88, Math.min(1.16, width / 390)), [width]);
  const tightWidth = width <= 360;
  const iconSize = tightWidth ? 18 : 19;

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
        <ThemedText
          style={[styles.title, { color: palette.ivoryWhite, fontSize: Math.round((tightWidth ? 27 : 29) * scale), lineHeight: Math.round((tightWidth ? 32 : 34) * scale) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
        >
          {resolvedTitle}
        </ThemedText>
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
              const itemStyle = [styles.item, idx > 0 ? styles.itemSpacer : null];
              const visualColor = isActive ? activeColor : toneStyle.fg;
              const content = (
                <>
                  {chip.icon ? <Ionicons name={chip.icon} size={iconSize} color={visualColor} style={styles.icon} /> : null}
                  {hasValue ? (
                    <ThemedText style={[styles.value, { color: visualColor }]} numberOfLines={1}>
                      {String(chip.value)}
                    </ThemedText>
                  ) : null}
                </>
              );
              if (chip.onPress) {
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
                <View key={chip.key} style={[...itemStyle, { backgroundColor: toneStyle.bg, borderColor: toneStyle.border }]}>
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
