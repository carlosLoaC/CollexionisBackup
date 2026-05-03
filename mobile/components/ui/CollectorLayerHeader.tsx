import { Fonts } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import type { ContextualHeaderProps } from '@/components/ui/ContextualHeader';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ui/themed-text';

type Props = {
  title: string;
  header?: ContextualHeaderProps;
};

export function CollectorLayerHeader({ title, header }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const resolvedTitle = title.includes('.') ? t(title) : title;
  const chips = header?.chips ?? [];
  const [rightWidth, setRightWidth] = useState(0);

  const activeColor = palette.accentGold;
  const idleColor = `${palette.ivoryWhite}80`;
  const valueColor = palette.ivoryWhite;

  return (
    <View style={styles.root}>
      <View style={[styles.leftCluster, { paddingRight: rightWidth > 0 ? rightWidth + 12 : 12 }]}>
        <ThemedText
          style={[styles.title, { color: palette.ivoryWhite }]}
          numberOfLines={1}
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
              const isActive = chip.tone === 'cta';
              const labelColor = isActive ? activeColor : idleColor;
              const hasValue = chip.value !== undefined && chip.value !== null && chip.value !== '';
              const itemStyle = [styles.item, idx > 0 ? styles.itemSpacer : null];
              const content = (
                <>
                  <ThemedText style={[styles.label, { color: labelColor }]} numberOfLines={1}>
                    {chip.label}
                  </ThemedText>
                  {hasValue ? (
                    <ThemedText style={[styles.value, { color: isActive ? activeColor : valueColor }]} numberOfLines={1}>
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
                    style={({ pressed }) => [...itemStyle, { opacity: pressed ? 0.6 : 1 }]}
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
  },
  leftCluster: {
    width: '100%',
    minWidth: 0,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: 0.2,
  },
  rightCluster: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    maxWidth: '68%',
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
  },
  item: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  itemSpacer: {
    marginLeft: 12,
  },
  label: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.45,
    textTransform: 'uppercase',
  },
  value: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.25,
    fontVariant: ['tabular-nums'],
  },
  rightSlot: {
    marginLeft: 12,
  },
});
