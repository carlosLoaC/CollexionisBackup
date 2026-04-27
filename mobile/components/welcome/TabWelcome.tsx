import { useThemePalette } from '@/hooks/use-theme-palette';
import { useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View, useWindowDimensions } from 'react-native';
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
              backgroundColor: `${palette.actionBlue}10`,
              borderColor: `${palette.actionBlue}22`,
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
                    backgroundColor: `${palette.accentGold}10`,
                    borderColor: `${palette.accentGold}20`,
                  },
                ]}
              >
                <View style={[styles.nativeActionIndex, { backgroundColor: palette.accentGold }]}>
                  <ThemedText style={styles.nativeActionIndexText}>{String(index + 1)}</ThemedText>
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
            Foco: {content.focusLabel}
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
      <View style={[styles.mount, { paddingHorizontal: mountCompensation }]} onLayout={handleMountLayout}>
        <NativeWelcomeContent content={content} expanded={nativeExpanded} />
      </View>
    );
  }

  return (
    <View style={[styles.mount, { paddingHorizontal: mountCompensation }]} onLayout={handleMountLayout}>
      <WelcomeCard content={content} />
    </View>
  );
}

const styles = StyleSheet.create({
  mount: {
    width: '100%',
  },
  nativeContainer: {
    gap: 12,
    paddingVertical: 8,
  },
  nativeExpandedContainer: {
    gap: 14,
    paddingHorizontal: 6,
  },
  nativeMission: {
    fontSize: 14,
    lineHeight: 20,
  },
  nativeExplanation: {
    fontSize: 14,
    lineHeight: 21,
  },
  nativeExpandedBlock: {
    borderWidth: 1,
    borderRadius: 18,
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
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  nativeActionIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  nativeActionIndexText: {
    color: '#0B0F14',
    fontSize: 11,
    lineHeight: 12,
    fontWeight: '800',
  },
  nativeActionBody: {
    flex: 1,
  },
  nativeActionText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  nativeFocus: {
    paddingTop: 2,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
