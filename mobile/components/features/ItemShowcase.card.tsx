import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { formatItemNumber } from '@/utils/format-item-number';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React, { useEffect, useMemo, useRef } from 'react';
import {
    Animated,
    Easing,
    GestureResponderEvent,
    Image,
    StyleProp,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    ViewStyle,
} from 'react-native';

export interface ItemShowcaseCardProps {
  id?: string;
  name: string;
  itemNumber?: string;
  collectionName?: string;
  distanceKm?: number;
  distanceLabel?: string;
  imageUrl?: string;
  condition?: string;
  rarity?: string;
  templateMarketValue?: number;
  inventoryValue?: number;
  currency?: string;
  onSelect?: () => void;
  onAction?: () => void;
  actionLabel?: string;
  actionAccent?: boolean;
  actionDisabled?: boolean;
  actionLoading?: boolean;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
  cardWidthOverride?: number;
  cardHeightOverride?: number;
  imageHeightOverride?: number;
  matchLevel?: 'none' | 'match' | 'full-match';
  pulseAura?: boolean;
  auraEnabled?: boolean;
  glowThicknessOverride?: number;
  containerStyle?: StyleProp<ViewStyle>;
}

const SHOWCASE_CARD_RATIO = 3 / 5.5;

export function ItemShowcaseCard({
  name,
  itemNumber,
  collectionName,
  distanceKm,
  distanceLabel,
  imageUrl,
  condition,
  rarity,
  templateMarketValue,
  inventoryValue,
  currency = 'USD',
  onSelect,
  onAction,
  actionLabel,
  actionAccent = false,
  actionDisabled = false,
  actionLoading = false,
  onLongPress,
  delayLongPress,
  cardWidthOverride,
  cardHeightOverride,
  imageHeightOverride,
  matchLevel = 'none',
  pulseAura = false,
  auraEnabled = true,
  glowThicknessOverride,
  containerStyle,
}: ItemShowcaseCardProps) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const auraPulse = useRef(new Animated.Value(0)).current;
  const auraVisibility = useRef(new Animated.Value(0)).current;
  const auraIntro = useRef(new Animated.Value(0)).current;

  const formattedItemNumber = useMemo(() => formatItemNumber(itemNumber) || undefined, [itemNumber]);

  const formatMoney = useMemo(
    () =>
      (value?: number) => {
        if (!Number.isFinite(Number(value)) || Number(value) <= 0) return 'N/D';
        return new Intl.NumberFormat('es-CO', {
          style: 'currency',
          currency,
          maximumFractionDigits: 2,
        }).format(Number(value));
      },
    [currency]
  );

  const distanceLine = useMemo(() => {
    if (!Number.isFinite(Number(distanceKm))) return t('publicShowcase.card.notAvailable');
    const numericDistance = Number(distanceKm);
    if (numericDistance < 1) return `${distanceLabel || ''}${distanceLabel ? ' · ' : ''}~${Math.round(numericDistance * 1000)} m`;
    return `${distanceLabel || ''}${distanceLabel ? ' · ' : ''}~${numericDistance.toFixed(1)} km`;
  }, [distanceKm, distanceLabel, t]);

  const conditionRarityLine = useMemo(() => {
    return {
      condition: String(condition || '').trim() || t('publicShowcase.card.notAvailable'),
      rarity: String(rarity || '').trim() || t('publicShowcase.card.notAvailable'),
    };
  }, [condition, rarity, t]);

  const baseCardHeight = 460;
  const cardHeight = cardHeightOverride ?? baseCardHeight;
  const cardWidth = cardWidthOverride ?? Math.round(cardHeight * SHOWCASE_CARD_RATIO);
  const imageHeight = imageHeightOverride ?? Math.round(cardHeight * 0.5);
  const cardScale = Math.max(0.82, Math.min(1.35, cardHeight / baseCardHeight));
  const typographyScale = Math.max(1.02, Math.min(1.5, cardScale * 1.2));
  const isMatch = matchLevel === 'match';
  const isFullMatch = matchLevel === 'full-match';
  const hasAura = isMatch || isFullMatch;
  const shouldPulseAura = isFullMatch && pulseAura;
  const shouldPulseButton = shouldPulseAura;
  const targetAuraVisible = auraEnabled && hasAura;
  const auraColor = palette.uiBadgeAccentText;
  const auraBaseOpacity = isFullMatch ? 0.95 : 0.78;
  const auraShadowOpacity = isFullMatch ? 0.45 : 0.28;
  const cardRadius = Math.max(14, Math.round(cardWidth * 0.06));
  const glowThickness = glowThicknessOverride ?? Math.round(cardWidth * 0.06);
  const auraWidth = cardWidth + glowThickness * 2;
  const auraHeight = cardHeight + glowThickness * 2;
  const auraRadius = cardRadius + glowThickness;
  const auraShadowRadius = Math.max(14, Math.round(glowThickness * 1.35));
  const auraElevation = Math.max(8, Math.round(glowThickness * 0.6));
  const cardBorderWidth = targetAuraVisible ? 0 : 2;
  const cardBorderAlpha = targetAuraVisible ? 0 : 0.85;
  const showInnerFrame = !targetAuraVisible;
  const innerInset = Math.max(4, Math.round(cardWidth * 0.02));
  const innerRadius = Math.max(10, cardRadius - innerInset);
  const contentHeight = Math.max(1, cardHeight - imageHeight);
  const titleSectionHeight = Math.round(contentHeight * 0.24);
  const buttonSectionHeight = Math.round(contentHeight * 0.1);
  const sidePadding = Math.round(cardWidth * 0.06);

  useEffect(() => {
    auraPulse.stopAnimation();
    auraPulse.setValue(0);

    if (!shouldPulseAura || !targetAuraVisible) {
      return undefined;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraPulse, {
          toValue: 1,
          duration: 1050,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(auraPulse, {
          toValue: 0,
          duration: 1050,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    loop.start();
    return () => {
      loop.stop();
      auraPulse.stopAnimation();
      auraPulse.setValue(0);
    };
  }, [auraPulse, shouldPulseAura, targetAuraVisible]);

  useEffect(() => {
    auraVisibility.stopAnimation();
    auraIntro.stopAnimation();

    if (!targetAuraVisible) {
      auraIntro.setValue(0);
      Animated.timing(auraVisibility, {
        toValue: 0,
        duration: 90,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      return;
    }

    auraVisibility.setValue(0);
    auraIntro.setValue(0);
    Animated.parallel([
      Animated.timing(auraVisibility, {
        toValue: 1,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(auraIntro, {
        toValue: 1,
        duration: 760,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [auraIntro, auraVisibility, targetAuraVisible]);

  const pulseScale = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.04],
  });
  const pulseOpacity = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1],
  });
  const buttonPulseScale = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.035],
  });
  const buttonPulseOpacity = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.9],
  });
  const auraIntroScale = auraIntro.interpolate({
    inputRange: [0, 1],
    outputRange: [cardWidth / auraWidth, 1],
  });

  const paddingHorizontal = sidePadding;
  const paddingTop = Math.round(10 * cardScale);
  const paddingBottom = Math.round(10 * cardScale);

  const titleFontSize = Math.max(19, Math.round(contentHeight * 0.092));
  const titleLineHeight = Math.max(24, Math.round(titleFontSize * 1.18));
  const titleBlockHeight = titleLineHeight * 2;

  const eyebrowFontSize = Math.max(10, Math.round(11.5 * typographyScale));
  const metaFontSize = Math.max(11, Math.round(contentHeight * 0.05));
  const metricLabelSize = Math.max(9, Math.round(metaFontSize * 0.88));
  const metricValueSize = Math.max(12, Math.round(metaFontSize * 1.16));
  const chipFontSize = Math.max(10, Math.round(metaFontSize * 0.98));
  const gapTop = Math.round(8 * cardScale);
  const actionMinHeight = Math.round(38 * cardScale);
  const actionMinWidth = Math.max(100, Math.round(cardWidth * 0.3));
  const actionBorderRadius = Math.max(10, Math.round(cardWidth * 0.04));
  const actionPaddingHorizontal = Math.max(10, Math.round(cardWidth * 0.05));
  const actionFontSize = Math.round(14 * typographyScale);
  const placeholderFontSize = Math.max(10, Math.round(12 * cardScale));
  const uiSansFont = Fonts.sans || Fonts.serifSemiBold || Fonts.serif;
  const titleText = formattedItemNumber ? `${formattedItemNumber} - ${name}` : name;
  const collectionEyebrow = String(collectionName || '').trim() || t('publicShowcase.card.collectionFallback');
  const matchLabel = isFullMatch
    ? t('publicShowcase.match.perfect')
    : isMatch
      ? t('publicShowcase.match.needed')
      : null;
  const priceSignal = useMemo(() => {
    const market = Number(templateMarketValue);
    const ask = Number(inventoryValue);
    if (!Number.isFinite(market) || market <= 0 || !Number.isFinite(ask) || ask <= 0) {
      return {
        label: t('publicShowcase.card.priceSignal.unknown'),
        tone: 'neutral' as const,
      };
    }
    const ratio = ask / market;
    if (ratio <= 0.9) {
      return {
        label: t('publicShowcase.card.priceSignal.deal'),
        tone: 'good' as const,
      };
    }
    if (ratio <= 1.1) {
      return {
        label: t('publicShowcase.card.priceSignal.fair'),
        tone: 'neutral' as const,
      };
    }
    return {
      label: t('publicShowcase.card.priceSignal.high'),
      tone: 'warn' as const,
    };
  }, [inventoryValue, t, templateMarketValue]);

  return (
    <Animated.View
      style={[
        styles.auraWrap,
        {
          width: cardWidth,
        },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.auraLayer,
          {
            top: -glowThickness,
            right: -glowThickness,
            bottom: -glowThickness,
            left: -glowThickness,
          },
          shouldPulseAura
            ? {
              opacity: Animated.multiply(auraVisibility, pulseOpacity),
              transform: [{ scale: Animated.multiply(auraIntroScale, pulseScale) }],
            }
            : { opacity: auraVisibility, transform: [{ scale: auraIntroScale }] },
        ]}
      >
          <View
            style={[
              styles.auraGlow,
              {
                width: auraWidth,
                height: auraHeight,
                borderRadius: auraRadius,
                opacity: auraBaseOpacity,
                backgroundColor: 'transparent',
                shadowColor: auraColor,
                shadowOpacity: auraShadowOpacity,
                shadowRadius: auraShadowRadius * 2.2,
                shadowOffset: { width: 0, height: 0 },
                elevation: auraElevation,
              },
            ]}
          />
      </Animated.View>

      <TouchableOpacity
        activeOpacity={0.85}
        style={[
          styles.card,
          {
            height: cardHeight,
            borderRadius: cardRadius,
            backgroundColor: palette.card,
            borderColor: withAlpha(palette.uiCardBorder, cardBorderAlpha),
            borderWidth: cardBorderWidth,
            zIndex: 2,
          },
          containerStyle,
        ]}
        onPress={onSelect}
        onLongPress={onLongPress}
        delayLongPress={delayLongPress}
      >
        <LinearGradient
          colors={[palette.uiCardBgTop, palette.uiCardBgBottom]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
        <LinearGradient
          colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
          start={{ x: 0.5, y: -0.15 }}
          end={{ x: 0.5, y: 0.6 }}
          style={styles.glowOverlay}
        />
        {showInnerFrame ? (
          <View
            style={[
              styles.innerFrame,
              {
                top: innerInset,
                right: innerInset,
                bottom: innerInset,
                left: innerInset,
                borderRadius: innerRadius,
                borderColor: withAlpha(palette.uiCardBorderSoft, 0.7),
              },
            ]}
          />
        ) : null}

      <View style={[styles.imageContainer, { height: imageHeight }]}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.imagePlaceholder, { backgroundColor: withAlpha(palette.uiCardOverlay, 0.75) }]}>
            <Text style={[styles.placeholderText, { color: palette.uiMeta, fontSize: placeholderFontSize }]}>Sin imagen</Text>
          </View>
        )}

        <LinearGradient
          colors={[
            'transparent',
            withAlpha(palette.uiCardOverlay, 0.4),
            withAlpha(palette.uiCardOverlay, 0.88),
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.gradientOverlay}
        />
      </View>

      <View style={[styles.contentContainer, { paddingHorizontal, paddingTop, paddingBottom }]}>
        <View style={styles.headerBlock}>
          <View style={styles.eyebrowRow}>
            <Text
              style={[
                styles.collectionEyebrow,
                {
                  color: palette.uiBadgeAccentText,
                  fontSize: eyebrowFontSize,
                  fontFamily: uiSansFont,
                },
              ]}
              numberOfLines={1}
            >
              {collectionEyebrow}
            </Text>
            {matchLabel ? (
              <View
                style={[
                  styles.matchPill,
                  {
                    backgroundColor: withAlpha(palette.uiBadgeBg, isFullMatch ? 0.88 : 0.7),
                    borderColor: withAlpha(palette.uiBadgeBorder, isFullMatch ? 0.95 : 0.74),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.matchPillText,
                    {
                      color: palette.uiBadgeAccentText,
                      fontSize: Math.max(9, eyebrowFontSize - 1),
                    },
                  ]}
                  numberOfLines={1}
                >
                  {matchLabel}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.titleWrap, { minHeight: Math.max(titleSectionHeight, titleBlockHeight) }]}>
            <Text
              style={[
                styles.title,
                {
                  color: palette.ivoryWhite,
                  fontSize: titleFontSize,
                  lineHeight: titleLineHeight,
                  fontFamily: Fonts.serifSemiBold || Fonts.serif,
                },
              ]}
              numberOfLines={2}
            >
              {titleText}
            </Text>
          </View>

          <View style={[styles.chipRow, { paddingTop: Math.max(4, Math.round(cardScale * 4)) }]}>
            {[conditionRarityLine.condition, conditionRarityLine.rarity].map((chipValue, index) => (
              <View
                key={`${chipValue}-${index}`}
                style={[
                  styles.infoChip,
                  {
                    backgroundColor: withAlpha(palette.uiCardOverlay, 0.44),
                    borderColor: withAlpha(palette.uiCardBorderSoft, 0.7),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.infoChipText,
                    {
                      color: palette.ivoryWhite,
                      fontSize: chipFontSize,
                      fontFamily: uiSansFont,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {chipValue}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.metricGrid, { paddingTop: gapTop }]}>
          <View
            style={[
              styles.pricePanel,
              {
                marginTop: gapTop,
                backgroundColor: withAlpha(palette.uiCardOverlay, 0.4),
                borderColor: withAlpha(palette.uiCardBorderSoft, 0.72),
              },
            ]}
          >
            <View style={styles.priceHeadRow}>
              <Text style={[styles.metricLabel, { color: palette.uiMeta, fontSize: metricLabelSize }]}>
                {t('publicShowcase.card.price')}
              </Text>
              <View
                style={[
                  styles.priceSignalPill,
                  {
                    backgroundColor:
                      priceSignal.tone === 'good'
                        ? withAlpha(palette.collectorAccent, 0.22)
                        : priceSignal.tone === 'warn'
                          ? withAlpha(palette.destructive, 0.22)
                          : withAlpha(palette.uiCardOverlay, 0.55),
                    borderColor:
                      priceSignal.tone === 'good'
                        ? withAlpha(palette.collectorAccent, 0.62)
                        : priceSignal.tone === 'warn'
                          ? withAlpha(palette.destructive, 0.62)
                          : withAlpha(palette.uiCardBorderSoft, 0.62),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.priceSignalText,
                    {
                      color:
                        priceSignal.tone === 'good'
                          ? palette.collectorAccent
                          : priceSignal.tone === 'warn'
                            ? palette.destructive
                            : palette.uiMeta,
                    },
                  ]}
                >
                  {priceSignal.label}
                </Text>
              </View>
            </View>
            <Text style={[styles.metricValue, { color: palette.ivoryWhite, fontSize: metricValueSize }]} numberOfLines={1}>
              {formatMoney(inventoryValue)}
            </Text>
            <Text style={[styles.priceSubline, { color: palette.uiMeta }]} numberOfLines={1}>
              {`${t('publicShowcase.card.distance')}: ${distanceLine}`}
            </Text>
          </View>
        </View>

        <View style={[styles.progressSection, { paddingTop: gapTop, minHeight: buttonSectionHeight }]}>
          {onAction && actionLabel ? (
            <Animated.View
              style={[
                shouldPulseButton ? { transform: [{ scale: buttonPulseScale }], opacity: buttonPulseOpacity } : undefined,
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.9}
                disabled={actionDisabled || actionLoading}
                onPress={(event) => {
                  event.stopPropagation();
                  onAction();
                }}
                style={[
                  styles.actionButton,
                  {
                    width: '100%',
                    minHeight: actionMinHeight,
                    minWidth: actionMinWidth,
                    borderRadius: actionBorderRadius,
                    paddingHorizontal: actionPaddingHorizontal,
                    backgroundColor: actionAccent ? withAlpha(palette.pastelGold, 0.75) : withAlpha(palette.uiCardOverlay, 0.5),
                    borderColor: actionAccent ? withAlpha(palette.pastelGold, 0.9) : withAlpha(palette.uiCardBorder, 0.85),
                    opacity: actionDisabled ? 0.6 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.actionText,
                    {
                      color: actionAccent ? palette.accentForeground : palette.ivoryWhite,
                      fontSize: actionFontSize,
                      fontFamily: uiSansFont,
                    },
                  ]}
                >
                  {actionLoading ? 'Procesando…' : actionLabel}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          ) : null}
        </View>

      </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  auraWrap: {
    position: 'relative',
    overflow: 'visible',
  },
  auraLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  auraGlow: {
    position: 'absolute',
    overflow: 'visible',
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  glowOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  innerFrame: {
    position: 'absolute',
    top: 6,
    right: 6,
    bottom: 6,
    left: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  imageContainer: {
    position: 'relative',
    overflow: 'hidden',
  },
  image: { ...StyleSheet.absoluteFillObject },
  imagePlaceholder: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    fontSize: 12,
    fontWeight: '500',
    fontFamily: Fonts.serifSemiBold || Fonts.serif,
    letterSpacing: 0.2,
  },
  gradientOverlay: { ...StyleSheet.absoluteFillObject },
  contentContainer: { flex: 1 },
  headerBlock: {
    gap: 4,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  collectionEyebrow: {
    flex: 1,
    textTransform: 'uppercase',
    fontWeight: '700',
    letterSpacing: 0.55,
  },
  matchPill: {
    maxWidth: '46%',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  matchPillText: {
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  title: { fontWeight: '600' },
  titleWrap: { justifyContent: 'center' },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  infoChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  infoChipText: {
    fontWeight: '600',
  },
  metricGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 4,
  },
  metricLabel: {
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.36,
  },
  metricValue: {
    fontWeight: '700',
  },
  pricePanel: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 4,
  },
  priceHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceSignalPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  priceSignalText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.18,
    textTransform: 'uppercase',
  },
  priceSubline: {
    fontSize: 11,
    fontWeight: '500',
  },
  distanceValue: {
    fontWeight: '700',
  },
  progressSection: { marginTop: 'auto', paddingTop: 14, gap: 6 },
  actionButton: {
    minHeight: 40,
    width: '100%',
    minWidth: 132,
    alignSelf: 'center',
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.12,
  },
  progressLabel: {
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  progressValue: { fontWeight: '500' },
  progressBar: { borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  helperText: { marginTop: 8, fontSize: 12 },
});
