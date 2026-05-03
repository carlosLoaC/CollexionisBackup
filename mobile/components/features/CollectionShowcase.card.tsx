import { formatPublisherYearLine, getFeatureCardMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Colors, Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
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
    useWindowDimensions,
    View,
    ViewStyle,
} from 'react-native';

export type ShowcaseStatus = 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';

export interface CollectionShowcaseCardProps {
  name: string;
  tagName?: string;
  distanceKm?: number;
  distanceLabel?: string;
  imageUrl?: string;
  completionPercentage?: number;
  collectionMarketValue?: number;
  collectionInventoryValue?: number;
  currency?: string;
  status?: ShowcaseStatus;
  publisherName?: string;
  year?: number;
  itemsCount?: number;
  ownedItemsCount?: number;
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

export function CollectionShowcaseCard({
  name,
  tagName,
  distanceKm,
  distanceLabel,
  imageUrl,
  completionPercentage,
  collectionMarketValue,
  collectionInventoryValue,
  currency = 'USD',
  status,
  publisherName,
  year,
  itemsCount,
  ownedItemsCount,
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
}: CollectionShowcaseCardProps) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const auraPulse = useRef(new Animated.Value(0)).current;
  const auraVisibility = useRef(new Animated.Value(0)).current;
  const auraIntro = useRef(new Animated.Value(0)).current;

  const progress = useMemo(
    () => Math.max(0, Math.min(100, Math.round(completionPercentage || 0))),
    [completionPercentage]
  );

  const formatMoney = useMemo(
    () =>
      (value?: number) => {
        if (!Number.isFinite(Number(value)) || Number(value) <= 0) return t('publicShowcase.card.notAvailable');
        return new Intl.NumberFormat('es-CO', {
          style: 'currency',
          currency,
          maximumFractionDigits: 0,
        }).format(Number(value));
      },
    [currency, t]
  );

  const distanceLine = useMemo(() => {
    if (!Number.isFinite(Number(distanceKm))) return '';
    const numericDistance = Number(distanceKm);
    const distanceText = numericDistance < 1
      ? `~${Math.round(numericDistance * 1000)} m`
      : `~${numericDistance.toFixed(1)} km`;
    const label = (distanceLabel || '').trim();
    return label ? `${label} · ${distanceText}` : distanceText;
  }, [distanceKm, distanceLabel]);

  // Match state is conveyed visually by the card aura (static for partial,
  // pulsing for full match) — no textual pill needed.

  const baseCardHeight = 460;
  const cardHeight = cardHeightOverride ?? baseCardHeight;
  const cardWidthResolved = cardWidthOverride ?? Math.round(cardHeight * SHOWCASE_CARD_RATIO);
  const imageHeightResolved = imageHeightOverride ?? Math.round(cardHeight * 0.46);
  const { width: screenWidth } = useWindowDimensions();
  const metrics = getFeatureCardMetrics(screenWidth, 'compact', cardWidthResolved, imageHeightResolved);
  const cardWidth = metrics.cardWidth;
  const imageHeight = metrics.imageHeight;
  const {
    layoutScale,
    paddingHorizontal,
    paddingTop,
    paddingBottom,
    titleFontSize,
    titleLineHeight,
    titleBlockHeight,
    metaFontSize,
  } = metrics;
  const isMatch = matchLevel === 'match';
  const isFullMatch = matchLevel === 'full-match';
  const hasAura = isMatch || isFullMatch;
  const shouldPulseAura = isFullMatch && pulseAura;
  const targetAuraVisible = auraEnabled && hasAura;
  const auraColor = palette.uiBadgeAccentText;
  const auraBaseOpacity = isFullMatch ? 1 : 0.7;
  const auraShadowOpacity = isFullMatch ? 0.78 : 0.48;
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

  useEffect(() => {
    auraPulse.stopAnimation();
    auraPulse.setValue(0);
    if (!shouldPulseAura || !targetAuraVisible) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraPulse, { toValue: 1, duration: 1050, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(auraPulse, { toValue: 0, duration: 1050, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => { loop.stop(); auraPulse.stopAnimation(); auraPulse.setValue(0); };
  }, [auraPulse, shouldPulseAura, targetAuraVisible]);

  useEffect(() => {
    auraVisibility.stopAnimation();
    auraIntro.stopAnimation();
    if (!targetAuraVisible) {
      auraIntro.setValue(0);
      Animated.timing(auraVisibility, { toValue: 0, duration: 90, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      return;
    }
    auraVisibility.setValue(0);
    auraIntro.setValue(0);
    Animated.parallel([
      Animated.timing(auraVisibility, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(auraIntro, { toValue: 1, duration: 760, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [auraIntro, auraVisibility, targetAuraVisible]);

  const pulseScale = auraPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });
  const pulseOpacity = auraPulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] });
  const auraIntroScale = auraIntro.interpolate({ inputRange: [0, 1], outputRange: [cardWidth / auraWidth, 1] });

  const sansFont = Fonts.sans || Fonts.serifSemiBold || Fonts.serif;
  const serifFont = Fonts.serifSemiBold || Fonts.serif;

  const priceLabelSize = metaFontSize;
  const priceValueSize = Math.round(titleFontSize * 1.05);
  const progressLeftSize = Math.round(13 * layoutScale);
  const progressRightSize = Math.round(15 * layoutScale);
  const progressBarH = Math.max(4, Math.round(5 * layoutScale));
  const buttonHeight = Math.round(40 * layoutScale);
  const buttonFont = Math.max(12, Math.round(13 * layoutScale));
  const rowGap = Math.round(8 * layoutScale);

  const safeOwned = Math.max(0, Number(ownedItemsCount) || 0);
  const safeTotal = Math.max(0, Number(itemsCount) || 0);
  const showRatio = safeTotal > 0;
  const tag = String(tagName || '').trim();
  const publisherLine = formatPublisherYearLine(publisherName, year);
  const hasPublisherLine = publisherLine && publisherLine !== '\u2014';

  const monogramChar = (tag || String(name || '').trim()).charAt(0).toUpperCase() || '·';


  const buttonText = actionLoading ? t('transactions.actions.processing') : (actionLabel || '');

  return (
    <Animated.View style={[styles.auraWrap, { width: cardWidth }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.auraLayer,
          { top: -glowThickness, right: -glowThickness, bottom: -glowThickness, left: -glowThickness },
          shouldPulseAura
            ? { opacity: Animated.multiply(auraVisibility, pulseOpacity), transform: [{ scale: Animated.multiply(auraIntroScale, pulseScale) }] }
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
              shadowColor: auraColor,
              shadowOpacity: auraShadowOpacity,
              shadowRadius: auraShadowRadius,
              shadowOffset: { width: 0, height: 0 },
              elevation: auraElevation,
            },
          ]}
        />
      </Animated.View>

      <TouchableOpacity
        activeOpacity={0.9}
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
          style={StyleSheet.absoluteFillObject}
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

        {/* IMAGE — clean, no overlays */}
        <View style={[styles.imageContainer, { height: imageHeight }]}>
          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={[styles.imagePlaceholder, { backgroundColor: withAlpha(palette.uiCardOverlay, 0.55) }]}>
              <Text
                style={{
                  color: withAlpha(palette.uiBadgeAccentText, 0.18),
                  fontFamily: serifFont,
                  fontStyle: 'italic',
                  fontSize: Math.round(imageHeight * 0.42),
                  lineHeight: Math.round(imageHeight * 0.42),
                  letterSpacing: 1,
                }}
                numberOfLines={1}
              >
                {monogramChar}
              </Text>
            </View>
          )}
        </View>

        {/* CONTENT */}
        <View style={[styles.content, { paddingHorizontal, paddingTop, paddingBottom: paddingBottom + 6 }]}>
          {/* Title (serif, 2 lines) */}
          <View style={[styles.titleWrap, { minHeight: titleBlockHeight }]}>
            <Text
              style={[
                styles.title,
                { color: palette.ivoryWhite, fontSize: titleFontSize, lineHeight: titleLineHeight, fontFamily: serifFont },
              ]}
              numberOfLines={2}
            >
              {name}
            </Text>
          </View>

          {/* Tag line (gold) — aura conveys match state */}
          <View style={styles.tagRow}>
            <Text
              style={[
                styles.tag,
                {
                  color: palette.uiBadgeAccentText,
                  fontSize: metaFontSize,
                  minHeight: metaFontSize + 2,
                  fontFamily: sansFont,
                },
              ]}
              numberOfLines={1}
            >
              {tag || '\u00A0'}
            </Text>
          </View>

          {/* Meta: publisher · year */}
          {hasPublisherLine ? (
            <Text
              style={[styles.meta, { color: palette.uiMeta, fontSize: metaFontSize, fontFamily: sansFont }]}
              numberOfLines={1}
            >
              {publisherLine}
            </Text>
          ) : null}

          {/* Progress block */}
          {showRatio ? (
            <View style={[styles.progressBlock, { marginTop: rowGap }]}>
              <View style={styles.progressLabelRow}>
                <Text
                  style={{ color: palette.uiMeta, fontSize: progressLeftSize, fontFamily: sansFont }}
                  numberOfLines={1}
                >
                  <Text style={{ color: palette.uiBadgeAccentText, fontWeight: '700' }}>{safeOwned}</Text>
                  <Text>{` / ${safeTotal}`}</Text>
                </Text>
                <Text
                  style={{
                    color: palette.uiBadgeAccentText,
                    fontSize: progressRightSize,
                    fontWeight: '700',
                    fontFamily: sansFont,
                  }}
                >
                  {`${progress}%`}
                </Text>
              </View>
              <View
                style={[
                  styles.progressBar,
                  { height: progressBarH, backgroundColor: palette.uiProgressTrack, marginTop: 6 },
                ]}
              >
                <LinearGradient
                  colors={[withAlpha(palette.uiProgressStart, 0.92), withAlpha(palette.uiProgressEnd, 0.78)]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.progressFill, { width: `${progress}%` }]}
                />
              </View>
            </View>
          ) : null}

          {/* Footer pinned to bottom: price + button */}
          <View style={styles.footer}>
            <View
              style={[
                styles.hairline,
                { backgroundColor: withAlpha(palette.uiBadgeAccentText, 0.18) },
              ]}
            />
            <View style={styles.priceBlock}>
              <View style={styles.priceStack}>
                <Text
                  style={[
                    styles.priceLabel,
                    { color: palette.uiMeta, fontSize: priceLabelSize, fontFamily: sansFont },
                  ]}
                >
                  {t('publicShowcase.card.price')}
                </Text>
                <Text
                  style={[
                    styles.priceValue,
                    { color: palette.ivoryWhite, fontSize: priceValueSize, fontFamily: serifFont },
                  ]}
                  numberOfLines={1}
                >
                  {formatMoney(collectionInventoryValue)}
                </Text>
              </View>
              {distanceLine ? (
                <View
                  style={[
                    styles.distancePill,
                    { borderColor: withAlpha(palette.uiBadgeAccentText, 0.55) },
                  ]}
                >
                  <Text
                    style={[
                      styles.distancePillText,
                      {
                        color: palette.uiBadgeAccentText,
                        fontSize: Math.max(10, metaFontSize - 1),
                        fontFamily: sansFont,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {distanceLine}
                  </Text>
                </View>
              ) : null}
            </View>

            {onAction && actionLabel ? (
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={actionDisabled || actionLoading}
                onPress={(event) => {
                  event.stopPropagation();
                  onAction();
                }}
                style={[
                  styles.actionButton,
                  {
                    height: buttonHeight,
                    backgroundColor: actionAccent
                      ? palette.pastelGold
                      : 'transparent',
                    borderColor: actionAccent
                      ? withAlpha(palette.pastelGold, 0.95)
                      : withAlpha(palette.uiBadgeAccentText, 0.7),
                    borderWidth: actionAccent ? 1.5 : 1,
                    opacity: actionDisabled ? 0.5 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.actionText,
                    {
                      color: actionAccent ? palette.accentForeground : palette.uiBadgeAccentText,
                      fontSize: buttonFont,
                      fontFamily: sansFont,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {buttonText}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  auraWrap: { position: 'relative', overflow: 'visible' },
  auraLayer: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  auraGlow: { position: 'absolute', overflow: 'visible' },
  card: {
    borderRadius: 18,
    borderWidth: 2,
    overflow: 'hidden',
    shadowColor: Colors.petrolio.obsidianBlack,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 7,
  },
  innerFrame: {
    position: 'absolute',
    borderRadius: 14,
    borderWidth: 1,
  },
  imageContainer: { position: 'relative', overflow: 'hidden' },
  image: { ...StyleSheet.absoluteFillObject },
  imagePlaceholder: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  placeholderText: { fontSize: 13, fontWeight: '500', letterSpacing: 0.3 },
  hairline: {
    height: StyleSheet.hairlineWidth,
    width: '38%',
    alignSelf: 'flex-start',
    marginBottom: 12,
  },
  content: { flex: 1 },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eyebrow: {
    flex: 1,
    textTransform: 'uppercase',
    fontWeight: '700',
    letterSpacing: 0.55,
  },
  statusInline: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusInlineText: {
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  title: { fontWeight: '600' },
  titleWrap: { justifyContent: 'center' },
  tagRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 },
  tag: { flex: 1, fontWeight: '500' },
  meta: { fontWeight: '400', marginTop: 3 },
  metaLine: { fontWeight: '500', letterSpacing: 0.2, marginTop: 4 },
  progressBlock: {},
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  progressBar: { borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  footer: { marginTop: 'auto', paddingTop: 14 },
  priceBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  priceStack: {
    flexShrink: 1,
    alignItems: 'flex-start',
  },
  priceLabel: { textTransform: 'uppercase', fontWeight: '600', letterSpacing: 0.6 },
  priceValue: { fontWeight: '700', marginTop: 2 },
  distancePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0,
    maxWidth: '55%',
  },
  distancePillText: {
    fontWeight: '700',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  actionButton: {
    marginTop: 14,
    alignSelf: 'center',
    width: '92%',
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { fontWeight: '500', letterSpacing: 1.6, textTransform: 'uppercase' },
});
