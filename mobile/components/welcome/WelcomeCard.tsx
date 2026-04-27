import { useThemePalette } from '@/hooks/use-theme-palette';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '../ui/themed-text';
import { WelcomeContent } from './welcome.types';

type Props = {
  content: WelcomeContent;
};

export function WelcomeCard({ content }: Props) {
  const palette = useThemePalette();

  return (
    <View style={styles.scene}>
      <View style={[styles.atmosphereA, { backgroundColor: palette.actionBlue }]} />
      <View style={[styles.atmosphereB, { backgroundColor: palette.accentGold }]} />

      <ThemedText style={[styles.missionLabel, { color: palette.actionBlue }]}>Mision</ThemedText>
      <ThemedText style={[styles.missionText, { color: palette.ivoryWhite }]}>{content.mission}</ThemedText>

      <ThemedText style={[styles.explainer, { color: palette.textSecondary }]}>{content.explanation}</ThemedText>

      <View style={styles.timeline}>
        {content.actions.map((action, index) => (
          <View key={action} style={styles.timelineRow}>
            <View style={[styles.timelineDot, { backgroundColor: palette.accentGold }]} />
            <View style={[styles.timelineLine, { backgroundColor: `${palette.actionBlue}55` }]} />
            <ThemedText style={[styles.actionText, { color: palette.ivoryWhite }]}>
              {String(index + 1)}. {action}
            </ThemedText>
          </View>
        ))}
      </View>

      <ThemedText style={[styles.focus, { color: palette.accentGold }]}>Foco: {content.focusLabel}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    overflow: 'hidden',
    borderRadius: 0,
    paddingHorizontal: 4,
    paddingVertical: 10,
    gap: 10,
    position: 'relative',
  },
  atmosphereA: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    opacity: 0.11,
    top: -94,
    right: -110,
  },
  atmosphereB: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    opacity: 0.12,
    bottom: -80,
    left: -80,
  },
  missionLabel: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  missionText: { fontSize: 18, lineHeight: 25, fontWeight: '800' },
  explainer: { fontSize: 15, lineHeight: 22 },
  timeline: {
    marginTop: 4,
    gap: 8,
  },
  timelineRow: {
    minHeight: 36,
    paddingLeft: 22,
    paddingRight: 4,
    justifyContent: 'center',
  },
  timelineDot: {
    position: 'absolute',
    left: 0,
    top: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timelineLine: {
    position: 'absolute',
    left: 3,
    top: 22,
    bottom: -10,
    width: 2,
  },
  actionText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  focus: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
