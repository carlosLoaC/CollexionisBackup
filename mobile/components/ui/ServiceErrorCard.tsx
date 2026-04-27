import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ThemedText } from './themed-text';
import CollexionisMark from './CollexionisMark';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function classifyError(raw: string): 'connection' | 'server' | 'unknown' {
  const lower = raw.toLowerCase();
  if (/timeout|tiempo|timed?\s*out|aborted/i.test(lower)) return 'connection';
  if (/network|red|fetch|dns|econnrefused|enotfound/i.test(lower)) return 'connection';
  if (/502|503|504|bad gateway|service unavailable|gateway/i.test(lower)) return 'server';
  if (/500|internal server/i.test(lower)) return 'server';
  return 'unknown';
}

type Props = {
  error: string;
  onRetry?: () => void;
};

export function ServiceErrorCard({ error, onRetry }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const uiScale = clamp(width / 390, 0.88, 1.24);
  const markSize = Math.round(clamp(48 * uiScale, 40, 60));

  const category = classifyError(error);
  const description =
    category === 'connection'
      ? t('common.errorConnection')
      : category === 'server'
        ? t('common.errorServer')
        : t('common.errorUnknown');

  return (
    <View style={[styles.card, { borderColor: palette.destructive + '33' }]}>
      <View style={styles.iconRow}>
        <View style={[styles.iconWrap, { opacity: 0.35 }]}>
          <CollexionisMark size={markSize} />
        </View>
      </View>

      <ThemedText style={[styles.title, { color: palette.destructive }]}>
        {t('common.errorTitle')}
      </ThemedText>

      <ThemedText style={[styles.description, { color: palette.foreground, opacity: 0.75 }]}>
        {description}
      </ThemedText>

      {onRetry ? (
        <Pressable
          onPress={onRetry}
          style={({ pressed }) => [
            styles.retryButton,
            { backgroundColor: palette.accent, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <ThemedText style={[styles.retryText, { color: palette.accentForeground }]}>
            {t('common.retry')}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 4,
    marginTop: 8,
  },
  iconRow: {
    marginBottom: 4,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  retryButton: {
    marginTop: 8,
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
