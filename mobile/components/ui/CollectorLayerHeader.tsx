import { Fonts } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import type { ContextualHeaderProps } from '@/components/ui/ContextualHeader';
import { Ionicons } from '@expo/vector-icons';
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
              const isSelectable = Boolean(chip.onPress);
              const hasValue = chip.value !== undefined && chip.value !== null && chip.value !== '';
              const itemStyle = [styles.item, idx > 0 ? styles.itemSpacer : null];
              const visualColor = isSelectable ? activeColor : valueColor;
              const content = (
                <>
                  {chip.icon ? <Ionicons name={chip.icon} size={20} color={visualColor} style={styles.icon} /> : null}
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
    alignItems: 'center',
    gap: 5,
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
    letterSpacing: 0.15,
    fontVariant: ['tabular-nums'],
  },
  rightSlot: {
    marginLeft: 12,
  },
});
