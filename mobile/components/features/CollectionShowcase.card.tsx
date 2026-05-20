import { formatPublisherYearLine, getFeatureCardMetrics } from '@/components/features/feature-layout';
import { CardFinish } from '@/components/features/_shared/CardFinish';
import { ShowcaseAura, getStatusAccent } from '@/components/features/_shared/showcase-aura';
import { OwnerLine } from '@/components/features/_shared/OwnerLine';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { CachedImage } from '@/components/ui/CachedImage';
import { Colors, Fonts, withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { Ionicons } from '@expo/vector-icons';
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
  /** Owner public identity (Vitrina Pública social proof). */
  ownerDisplayName?: string;
  ownerAvatarUrl?: string;
  ownerCity?: string;
  ownerCountry?: string;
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
  ownerDisplayName,
  ownerAvatarUrl,
  ownerCity,
  ownerCountry,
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
  const { t, locale } = useI18n();
  // Master pulse — see ItemShowcase.card.tsx for full rationale. One value
  // drives aura, inner card wash, and CTA breathing so everything is
  // sincronized.
  const auraPulse = useRef(new Animated.Value(0)).current;
  const auraVisibility = useRef(new Animated.Value(0)).current;
  const auraIntro = useRef(new Animated.Value(0)).current;
  const statusAccent = useMemo(() => getStatusAccent(status, palette), [status, palette]);

  const progress = useMemo(
    () => Math.max(0, Math.min(100, Math.round(completionPercentage || 0))),
    [completionPercentage]
  );

  const formatMoney = useMemo(
    () =>
      (value?: number) => {
        if (!Number.isFinite(Number(value)) || Number(value) <= 0) return t('publicShowcase.card.notAvailable');
        const numberLocale =
          locale === 'pt' ? 'pt-BR' : locale === 'en' ? 'en-US' : 'es-CO';
        // ISO currency code prefix instead of symbol — see ItemShowcase
        // for the full rationale (avoids "$" ambiguity across markets).
        const amount = new Intl.NumberFormat(numberLocale, {
          style: 'decimal',
          maximumFractionDigits: 0,
        }).format(Number(value));
        return `${currency} ${amount}`;
      },
    [currency, t, locale]
  );

  // Distance — pure numeric proximity (see ItemShowcase.card for rationale).
  const distanceLine = useMemo(() => {
    if (Number.isFinite(Number(distanceKm))) {
      const numericDistance = Number(distanceKm);
      return numericDistance < 1
        ? `~${Math.round(numericDistance * 1000)} m`
        : `~${numericDistance.toFixed(1)} km`;
    }
    return (distanceLabel || '').trim();
  }, [distanceKm, distanceLabel]);

  // Icon + label for the corner status badge — mirrors the canonical
  // mapping in ItemShowcase.card so the public-showcase visual language
  // stays consistent between item and collection cards.
  const statusIconName = useMemo<
    'pricetag-outline' | 'swap-horizontal-outline' | 'time-outline' | null
  >(() => {
    if (status === 'ForSale') return 'pricetag-outline';
    if (status === 'ForTrade') return 'swap-horizontal-outline';
    if (status === 'Trading') return 'time-outline';
    return null;
  }, [status]);

  // Match state is conveyed visually by the card aura (static for partial,
  // pulsing for full match) — no textual pill needed.

  const baseCardHeight = 460;
  const cardHeight = cardHeightOverride ?? baseCardHeight;
  const cardWidthResolved = cardWidthOverride ?? Math.round(cardHeight * SHOWCASE_CARD_RATIO);
  const imageHeightResolved = imageHeightOverride ?? Math.round(cardHeight * 0.52);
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
  const hasAura = isFullMatch;
  const isMatchOnly = isMatch && !isFullMatch;
  const shouldPulseAura = isFullMatch && pulseAura;
  const targetAuraVisible = auraEnabled && hasAura;
  const auraColor = palette.uiBadgeAccentText;
  const auraBaseOpacity = isFullMatch ? 1 : 0.78;
  const auraShadowOpacity = isFullMatch ? 0.48 : 0.3;
  const cardRadius = Math.max(14, Math.round(cardWidth * 0.06));
  const glowThickness = glowThicknessOverride ?? Math.round(cardWidth * 0.06);
  const auraWidth = cardWidth + glowThickness * 2;
  const auraHeight = cardHeight + glowThickness * 2;
  const auraRadius = cardRadius + glowThickness;
  const auraShadowRadius = Math.max(14, Math.round(glowThickness * 1.35));
  const auraElevation = Math.max(8, Math.round(glowThickness * 0.6));
  const haloThickness = Math.round(glowThickness * 2.6);
  const haloWidth = cardWidth + haloThickness * 2;
  const haloHeight = cardHeight + haloThickness * 2;
  const haloRadius = cardRadius + haloThickness;
  const haloShadowRadius = Math.max(20, Math.round(haloThickness * 1.8));
  const cardBorderWidth = 2;
  const cardBorderColor = isMatchOnly
    ? withAlpha(palette.uiBadgeAccentText, 0.95)
    : withAlpha(palette.uiListBorder, 0.9);
  const showInnerFrame = !targetAuraVisible;
  const innerInset = Math.max(4, Math.round(cardWidth * 0.02));
  const innerRadius = Math.max(10, cardRadius - innerInset);

  useEffect(() => {
    auraPulse.stopAnimation();
    auraPulse.setValue(0);
    if (!shouldPulseAura || !targetAuraVisible) return undefined;
    // Trading status pulses faster — see ItemShowcase.card for rationale.
    const halfCycle = status === 'Trading' ? 540 : 820;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraPulse, { toValue: 1, duration: halfCycle, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(auraPulse, { toValue: 0, duration: halfCycle, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => { loop.stop(); auraPulse.stopAnimation(); auraPulse.setValue(0); };
  }, [auraPulse, shouldPulseAura, targetAuraVisible, status]);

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

  const pulseScale = auraPulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.05] });
  const pulseOpacity = auraPulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const haloPulseOpacity = auraPulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });
  const haloPulseScale = auraPulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.06] });
  const buttonPulseOpacity = auraPulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] });
  const auraIntroScale = auraIntro.interpolate({ inputRange: [0, 1], outputRange: [cardWidth / auraWidth, 1] });

  const sansFont = Fonts.sans || Fonts.serifSemiBold || Fonts.serif;
  const serifFont = Fonts.serifSemiBold || Fonts.serif;

  // Price is the marketplace hero. Scale ~1.2× the title so the eye
  // lands on the value anchor right after the catalog identification.
  const priceValueSize = Math.round(titleFontSize * 1.2);
  const progressLeftSize = Math.round(13 * layoutScale);
  const progressRightSize = Math.round(15 * layoutScale);
  const progressBarH = Math.max(4, Math.round(5 * layoutScale));
  const buttonHeight = Math.max(26, Math.round(28 * layoutScale));
  const buttonFont = Math.max(10, Math.round(11 * layoutScale));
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
      {/* Outer aura — brand-accent radial bloom (sober, single hue). */}
      <ShowcaseAura
        width={haloWidth}
        height={haloHeight}
        cardRadius={haloRadius}
        thickness={haloThickness}
        color={auraColor}
        enabled={targetAuraVisible}
        opacity={
          shouldPulseAura
            ? Animated.multiply(auraVisibility, haloPulseOpacity)
            : (Animated.multiply(auraVisibility, 0.72) as unknown as Animated.AnimatedInterpolation<number>)
        }
      />

      {/* Inner aura — tighter, brighter, defines the silhouette. */}
      <ShowcaseAura
        width={auraWidth}
        height={auraHeight}
        cardRadius={auraRadius}
        thickness={glowThickness}
        color={auraColor}
        enabled={targetAuraVisible}
        opacity={
          shouldPulseAura
            ? Animated.multiply(auraVisibility, pulseOpacity)
            : (auraVisibility as unknown as Animated.AnimatedInterpolation<number>)
        }
      />

      <TouchableOpacity
        activeOpacity={0.9}
        style={[
          styles.card,
          {
            height: cardHeight,
            borderRadius: cardRadius,
            backgroundColor: palette.card,
            borderColor: cardBorderColor,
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
        {/* Elegant overlay veil — mirrors the empty-image degrade across the whole card */}
        <LinearGradient
          colors={[withAlpha(palette.uiCardOverlay, 0.32), withAlpha(palette.uiCardOverlay, 0.55)]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        />
        <LinearGradient
          colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
          start={{ x: 0.5, y: -0.15 }}
          end={{ x: 0.5, y: 0.6 }}
          style={StyleSheet.absoluteFillObject}
        />
        {/* Premium depth treatment (catchlight + glint + bottom vignette) */}
        <CardFinish variant="card" />
        {/*
          Inner colour wash removed deliberately. Card surface stays
          achromatic; the gold lives outside as a radial halo (gallery
          light) so the photograph keeps its full fidelity.
        */}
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
                borderColor: withAlpha(palette.uiListBorder, 0.68),
              },
            ]}
          />
        ) : null}

        {/* IMAGE — protected, no overlays. */}
        <View style={[styles.imageContainer, { height: imageHeight }]}>
          {imageUrl ? (
            <CachedImage source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={[styles.imagePlaceholder, { backgroundColor: withAlpha(palette.uiCardOverlay, 0.55) }]}>
              <Text
                style={{
                  color: withAlpha(palette.uiBadgeAccentText, 0.22),
                  fontFamily: serifFont,
                  fontStyle: 'italic',
                  fontSize: Math.round(imageHeight * 0.46),
                  lineHeight: Math.round(imageHeight * 0.46),
                  letterSpacing: 1,
                }}
                numberOfLines={1}
              >
                {monogramChar}
              </Text>
            </View>
          )}
          {/* Museum-grade frame: single 1-px gold hairline at the bottom
              of the image. No corner sheens, no glints, no vignette. */}
          <View
            style={[
              styles.imageGiltLine,
              { backgroundColor: withAlpha(palette.uiBadgeAccentText, 0.55) },
            ]}
            pointerEvents="none"
          />
        </View>

        {/* CONTENT — editorial info block. Hierarchy:
              1) eyebrow   — micro-caps secondary identifier (tag)
              2) title     — serif, the collection name (headline)
              3) meta      — publisher · year
              4) progress  — completion bar (collection-specific)
              5) owner     — single sober line with distance
              6) footer    — hairline, price, CTA */}
        <View style={[styles.content, { paddingHorizontal, paddingTop: Math.max(10, paddingTop - 2), paddingBottom: Math.max(10, paddingBottom + 8) }]}>
          {/* Eyebrow — small caps, gold, letter-spaced. Reads as the
              editorial catalog code, instantly framing the card as
              curated. */}
          {tag ? (
            <Text
              style={[
                styles.eyebrow,
                {
                  color: withAlpha(palette.uiBadgeAccentText, 0.85),
                  fontFamily: sansFont,
                  fontSize: Math.max(10, metaFontSize - 2),
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {tag}
            </Text>
          ) : null}

          {/* Title — collection name in serif, gold. The headline. */}
          <View style={[styles.titleWrap, { minHeight: titleBlockHeight }]}>
            <Text
              style={[
                styles.title,
                { color: palette.uiBadgeAccentText, fontSize: Math.max(24, titleFontSize - 2), lineHeight: Math.max(28, titleLineHeight - 2), fontFamily: serifFont, fontWeight: '600' },
              ]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
            >
              {name}
            </Text>
          </View>

          {/* Meta line — publisher · year, gold to match the title hierarchy. */}
          {hasPublisherLine ? (
            <Text
              style={[styles.meta, { color: withAlpha(palette.uiBadgeAccentText, 0.88), fontSize: Math.max(11, metaFontSize - 2), fontFamily: sansFont, fontWeight: '500' }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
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

          {/*
            Closing block — final reading rhythm. Order:
              1) hairline      (sober gold separator)
              2) owner footer  (trust signal: name + city · distance)
              3) price hero    (CENTERED, "COP 1.000", no symbol —
                                 reads like a museum plaque)
          */}
          <View style={styles.closingBlock}>
            <View
              style={[
                styles.hairline,
                { backgroundColor: withAlpha(palette.uiBadgeAccentText, 0.22) },
              ]}
            />
            <View style={styles.ownerFooter}>
              <OwnerLine
                displayName={ownerDisplayName}
                avatarUrl={ownerAvatarUrl}
                city={[ownerCity, ownerCountry].filter(Boolean).join(', ')}
                distance={distanceLine}
                size={Math.max(13, Math.round(metaFontSize + 2))}
                fontSize={Math.max(10, metaFontSize - 1)}
                fontFamily={sansFont}
              />
            </View>
            <View style={styles.priceHero}>
              {Number.isFinite(Number(collectionInventoryValue)) && Number(collectionInventoryValue) > 0 ? (
                <Text
                  style={[
                    styles.priceValue,
                    {
                      color: palette.uiBadgeAccentText,
                      fontSize: priceValueSize,
                      fontFamily: serifFont,
                      textAlign: 'center',
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatMoney(collectionInventoryValue)}
                </Text>
              ) : (
                <Text
                  style={[
                    styles.priceValueEmpty,
                    {
                      color: withAlpha(palette.uiBadgeAccentText, 0.55),
                      fontSize: priceValueSize,
                      fontFamily: serifFont,
                      textAlign: 'center',
                    },
                  ]}
                >
                  —
                </Text>
              )}
            </View>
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
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.42,
    shadowRadius: 22,
    elevation: 12,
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
    alignSelf: 'center',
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
    textTransform: 'uppercase',
    fontWeight: '700',
    letterSpacing: 1.6,
    marginBottom: 4,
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
  meta: { fontWeight: '400', marginTop: 4 },
  metaLine: { fontWeight: '500', letterSpacing: 0.2, marginTop: 4 },
  distanceRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  progressBlock: {},
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  progressBar: { borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  footer: { marginTop: 'auto', paddingTop: 14 },
  // Closing row — Vitrina's analogue to Biblioteca's progress section.
  closingBlock: { marginTop: 14, paddingTop: 10, minHeight: 70 },
  // Price hero: own line, left-aligned, no competing siblings.
  priceHero: { marginTop: 12, alignItems: 'center' },
  // Owner trust footer: micro line above the price hero.
  ownerFooter: { marginTop: 10, alignItems: 'flex-start' },
  closingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  closingLeft: { flex: 1, minWidth: 0 },
  closingRight: { flexShrink: 0, alignItems: 'flex-end' },
  priceBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  priceStack: {
    flexShrink: 1,
    alignItems: 'center',
  },
  priceLabel: { textTransform: 'uppercase', fontWeight: '600', letterSpacing: 0.7, flexShrink: 0, marginBottom: 2 },
  priceValue: { fontWeight: '700', textAlign: 'center', flexShrink: 1, letterSpacing: 0.3 },
  priceValueEmpty: { fontWeight: '500', fontStyle: 'italic', textAlign: 'center', letterSpacing: 0.6 },
  imageGiltLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  placeholderBrush: {
    position: 'absolute',
    left: '10%',
    right: '10%',
    top: '38%',
    height: '24%',
  },
  actionInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionChevron: { marginLeft: 2 },
  distancePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 0,
    maxWidth: '55%',
  },
  distancePillText: {
    fontWeight: '600',
    letterSpacing: 0.25,
    textTransform: 'uppercase',
  },
  // Corner badges on the image — premium magazine-card affordances.
  imageStatusBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: '60%',
  },
  imageStatusBadgeText: {
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  imageDistanceBadge: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    maxWidth: '70%',
  },
  imageDistanceBadgeText: {
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  ornamentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '70%',
    alignSelf: 'center',
    marginBottom: 10,
  },
  ornamentRule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  actionButton: {
    marginTop: 10,
    alignSelf: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '55%',
    maxWidth: '85%',
  },
  actionText: { fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
});
