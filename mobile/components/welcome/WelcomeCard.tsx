import { useThemePalette } from '@/hooks/use-theme-palette';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '../ui/themed-text';
import { WelcomeContent } from './welcome.types';

type Props = {
  content: WelcomeContent;
};

export function WelcomeCard({ content }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();

  return (
    <View style={[styles.scene, { borderColor: withAlpha(palette.ivoryWhite, 0.16), backgroundColor: withAlpha(palette.ivoryWhite, 0.03) }]}>
      <ThemedText style={[styles.missionLabel, { color: palette.textSecondary }]}>{t('welcome.missionLabel')}</ThemedText>
      <ThemedText style={[styles.missionText, { color: palette.ivoryWhite }]}>{content.mission}</ThemedText>

      <ThemedText style={[styles.explainer, { color: palette.textSecondary }]}>{content.explanation}</ThemedText>

      <View style={styles.timeline}>
        {content.actions.map((action, index) => (
          <View key={action} style={styles.timelineRow}>
            <View style={[styles.timelineDot, { backgroundColor: palette.accentGold }]} />
            <View style={[styles.timelineLine, { backgroundColor: withAlpha(palette.ivoryWhite, 0.22) }]} />
            <ThemedText style={[styles.actionText, { color: palette.ivoryWhite }]}>
              {String(index + 1)}. {action}
            </ThemedText>
          </View>
        ))}
      </View>

      <ThemedText style={[styles.focus, { color: palette.accentGold }]}>{t('welcome.focusLine', { label: content.focusLabel })}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
    position: 'relative',
  },
  missionLabel: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.4 },
  missionText: { fontFamily: Fonts.serif, fontSize: 26, lineHeight: 30, letterSpacing: 0.2 },
  explainer: { fontSize: 14, lineHeight: 22 },
  timeline: {
    marginTop: 2,
    gap: 8,
  },
  timelineRow: {
    minHeight: 36,
    paddingLeft: 20,
    paddingRight: 4,
    justifyContent: 'center',
  },
  timelineDot: {
    position: 'absolute',
    left: 0,
    top: 12,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  timelineLine: {
    position: 'absolute',
    left: 2,
    top: 20,
    bottom: -8,
    width: 1,
  },
  actionText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '600',
  },
  focus: {
    marginTop: 4,
    fontSize: 10,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
});
