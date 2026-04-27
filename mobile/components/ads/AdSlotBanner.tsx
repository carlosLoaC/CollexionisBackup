import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { memo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

type AdSlotBannerProps = {
  placement: string;
  actorId?: string | null;
  countryCode?: string | null;
  plan?: string;
  style?: StyleProp<ViewStyle>;
};

const PAID_PLANS = new Set(['PLUS', 'PRO', 'GENESIS']);

function AdSlotBannerComponent({ plan, style }: AdSlotBannerProps) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const normalizedPlan = String(plan || 'FREE').toUpperCase();

  // Paid users should not see ad placeholders.
  if (PAID_PLANS.has(normalizedPlan)) {
    return null;
  }

  return (
    <View
      accessibilityRole="text"
      style={[
        styles.container,
        {
          borderColor: withAlpha(palette.collectorBorderStrong, 0.55),
          backgroundColor: withAlpha(palette.collectorSurfaceAlt, 0.92),
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          {
            color: palette.collectorTextMeta,
          },
        ]}
      >
        {t('ads.sponsoredLabel')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});

export const AdSlotBanner = memo(AdSlotBannerComponent);
