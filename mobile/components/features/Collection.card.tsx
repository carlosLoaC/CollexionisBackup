import { formatPublisherYearLine, getCardInfoSlotGap, getFeatureCardMetrics } from '@/components/features/feature-layout';
import { getStandardCardLayoutContract } from '@/components/features/card-standard';
import { CardFinish } from '@/components/features/_shared/CardFinish';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { BrandImage } from '@/components/ui/BrandImage';
import { Colors, Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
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
import Svg, { Path } from 'react-native-svg';

export interface CollectionCardProps {
  id?: string;
  name: string;
  tagName?: string;
  nickname?: string;
  imageUrl?: string;
  manufacturer?: string;
  year?: number;
  copiesCount?: number;
  ownedItemsCount?: number;
  missingItemsCount?: number;
  itemsCount?: number;
  completionPercentage?: number;
  isNew?: boolean;
  isCollectionNew?: boolean;
  /** Optional discrete price line. When provided, replaces the progress
   *  block so market context shows value without disturbing library layout. */
  priceLine?: string;
  /** Optional status icon displayed at the right of the price line. */
  priceStatusIcon?: keyof typeof Ionicons.glyphMap | 'gavel';
  onSelect?: () => void;
  statusLabel?: string;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
  size?: 'md' | 'sm' | 'xs' | 'compact';
  cardWidthOverride?: number;
  imageHeightOverride?: number;
  containerStyle?: StyleProp<ViewStyle>;
}

export function CollectionCard({
  name,
  tagName,
  nickname,
  imageUrl,
  manufacturer,
  year,
  copiesCount = 0,
  ownedItemsCount = 0,
  missingItemsCount,
  itemsCount = 0,
  completionPercentage,
  isNew = false,
  isCollectionNew = false,
  priceLine,
  priceStatusIcon,
  onSelect,
  statusLabel,
  onLongPress,
  delayLongPress,
  size = 'compact',
  cardWidthOverride,
  imageHeightOverride,
  containerStyle,
}: CollectionCardProps) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();

  const progress = useMemo(
    () => Math.max(0, Math.min(100, Math.round(completionPercentage || 0))),
    [completionPercentage]
  );
  const safeTotalItems = Math.max(0, itemsCount || 0);
  const safeOwnedItems = Math.max(0, ownedItemsCount || 0);
  const safeCopies = Math.max(0, copiesCount || 0);
  const markerLabel = nickname || statusLabel;

  const [displayProgress, setDisplayProgress] = useState(progress);
  const [displayOwnedItems, setDisplayOwnedItems] = useState(safeOwnedItems);
  const [displayTotalItems, setDisplayTotalItems] = useState(safeTotalItems);
  const [displayCopies, setDisplayCopies] = useState(safeCopies);
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const prevOwnedRef = useRef(safeOwnedItems);
  const prevCopiesRef = useRef(safeCopies);

  useEffect(() => {
    const animateNumber = (
      from: number,
      to: number,
      setter: (value: number) => void,
      duration = 760,
    ) => {
      if (from === to) {
        setter(to);
        return () => undefined;
      }
      let frame = 0;
      const startedAt = Date.now();
      const tick = () => {
        const elapsed = Date.now() - startedAt;
        const t = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setter(from + (to - from) * eased);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    };

    const stopProgress = animateNumber(displayProgress, progress, setDisplayProgress, 980);
    const stopOwned = animateNumber(displayOwnedItems, safeOwnedItems, setDisplayOwnedItems, 860);
    const stopTotal = animateNumber(displayTotalItems, safeTotalItems, setDisplayTotalItems, 860);
    const stopCopies = animateNumber(displayCopies, safeCopies, setDisplayCopies, 860);

    return () => {
      stopProgress();
      stopOwned();
      stopTotal();
      stopCopies();
    };
  }, [progress, safeOwnedItems, safeTotalItems, safeCopies]);

  useEffect(() => {
    const increased = safeOwnedItems > prevOwnedRef.current || safeCopies > prevCopiesRef.current;
    if (increased) {
      pulseAnim.setValue(0);
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 340, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 620, useNativeDriver: true }),
      ]).start();
    }
    prevOwnedRef.current = safeOwnedItems;
    prevCopiesRef.current = safeCopies;
  }, [safeOwnedItems, safeCopies, pulseAnim]);

  // Pulso vivo del borde mientras la colección esté marcada como NEW
  // (recibida por transferencia y aún no abierta/activada). Se detiene
  // limpio al desmontar o cuando isFresh cae a false.
  const isFreshCollection = isCollectionNew || isNew;
  const freshPulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isFreshCollection) {
      freshPulseAnim.stopAnimation();
      freshPulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(freshPulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(freshPulseAnim, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isFreshCollection, freshPulseAnim]);

  const freshBorderOpacity = freshPulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });

  const cardMetrics = getFeatureCardMetrics(screenWidth, size, cardWidthOverride, imageHeightOverride);
  const { isSm, isXs, isCompact } = cardMetrics;
  const {
    cardWidth,
    imageHeight,
    layoutScale,
    paddingHorizontal,
    paddingTop,
    paddingBottom,
    titleFontSize,
    titleLineHeight,
    titleBlockHeight,
    metaFontSize,
    cardRadius,
    cardBorder,
    frameInset,
    frameRadius,
  } = cardMetrics;

  const progressLeftFont = Math.round((isCompact ? 13 : isXs ? 11 : isSm ? 16 : 18) * layoutScale);
  // The right slot ("96 %" / price) must mark hierarchy without canibalizing
  // the title. Earlier it was taller than the title and broke the editorial
  // balance — we now keep it ≈ the left counter, gold, weight 600 so it
  // still reads as the focal value but lives in harmony with the meta row.
  const progressRightFont = Math.round((isCompact ? 13 : isXs ? 11 : isSm ? 15 : 16) * layoutScale);

  const progressBarHeight = Math.max(3, Math.round((isCompact ? 5 : isXs ? 3 : isSm ? 6 : 8) * layoutScale));
  const gapTop = Math.round((isCompact ? 9 : isXs ? 6 : isSm ? 8 : 16) * layoutScale);
  const standardLayout = getStandardCardLayoutContract(cardMetrics);
  const slotGap = Math.max(getCardInfoSlotGap(imageHeight, 5), standardLayout.infoGap);
  const markerTop = Math.max(6, Math.round(10 * layoutScale));
  const markerTextValue = String(markerLabel || '').slice(0, 10);
  const markerFontSize = Math.max(11, Math.round(metaFontSize * 1.12));
  const markerLineHeight = Math.max(markerFontSize + 4, Math.round(markerFontSize * 1.28));
  const markerPadX = Math.max(10, Math.round(12 * layoutScale));
  const markerBrushHeight = Math.max(40, Math.round(markerLineHeight + 16 * layoutScale));
  const markerTenCharsSlotWidth = Math.round(markerFontSize * 0.64 * 10 + markerPadX * 2);
  // Stretch the brush horizontally so it clearly reaches the right card edge.
  const markerBrushWidth = Math.max(markerTenCharsSlotWidth, Math.round(cardWidth * 0.56));
  const markerLeft = 0;
  const markerStrokeWidth = Math.max(2.4, 2.4 * layoutScale);
  const markerTextOffsetY = -2;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={[
        styles.card,
        {
          width: cardWidth,
          borderRadius: cardRadius,
          borderWidth: cardBorder,
          backgroundColor: palette.card,
          borderColor: isFreshCollection ? 'transparent' : withAlpha(palette.uiListBorder, 0.9),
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
      {/* Premium depth treatment */}
      <CardFinish variant="card" />
      <View
        style={[
          styles.innerFrame,
          {
            top: frameInset,
            right: frameInset,
            bottom: frameInset,
            left: frameInset,
            borderRadius: frameRadius,
            borderColor: withAlpha(palette.uiListBorder, 0.68),
          },
        ]}
      />

      <View style={[styles.imageContainer, { height: imageHeight }]}>
        <BrandImage
          uri={imageUrl}
          variant="card"
          style={styles.image}
        />

        <LinearGradient
          colors={['transparent', withAlpha(palette.uiCardOverlay, 0.4), withAlpha(palette.uiCardOverlay, 0.88)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.gradientOverlay}
        />

        {markerTextValue ? (
          <View style={[styles.markerAnchor, { top: markerTop, left: markerLeft }]}>
            <View style={[styles.markerBrush, { width: markerBrushWidth, minHeight: markerBrushHeight }]}>
              <Svg style={[styles.markerSvg, styles.markerSvgMirrored]} viewBox="0 0 300 80" preserveAspectRatio="none">
                <Path
                  d="M10 30 C 16 22, 26 18, 38 20 L 248 20 C 266 20, 279 23, 292 28 L 292 42 C 279 47, 266 50, 248 50 L 40 50 C 27 53, 18 50, 10 43 C 6 39, 6 34, 10 30 Z"
                  fill={withAlpha(palette.uiBadgeAccentText, 0.92)}
                />
                <Path
                  d="M20 22 C 48 15, 76 24, 106 19 C 136 14, 168 24, 200 19 C 226 16, 252 21, 282 26"
                  stroke={withAlpha(palette.uiBadgeAccentText, 0.68)}
                  strokeWidth={markerStrokeWidth}
                  strokeLinecap="round"
                  fill="none"
                />
                <Path
                  d="M18 55 C 48 63, 78 52, 108 58 C 138 64, 170 53, 202 58 C 228 61, 254 56, 282 50"
                  stroke={withAlpha(palette.uiBadgeAccentText, 0.7)}
                  strokeWidth={markerStrokeWidth}
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
              <View
                style={[
                  styles.markerTextCenter,
                  { width: markerTenCharsSlotWidth, transform: [{ translateY: markerTextOffsetY }] },
                ]}
              >
                <Text
                  style={[
                    styles.markerText,
                    {
                      color: palette.card,
                      fontSize: markerFontSize,
                      lineHeight: markerLineHeight,
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  ellipsizeMode="clip"
                >
                  {markerTextValue}
                </Text>
              </View>
            </View>
          </View>
        ) : null}
      </View>

      <View style={[styles.contentContainer, { paddingHorizontal, paddingTop, paddingBottom }]}>
        <View style={[styles.titleWrap, { minHeight: titleBlockHeight }]}>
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
            {name}
          </Text>
        </View>

        <Text
          style={[
            styles.tag,
            {
              color: palette.uiBadgeAccentText,
              fontSize: metaFontSize,
              minHeight: metaFontSize + 2,
            },
          ]}
          numberOfLines={1}
        >
          {tagName || '\u00A0'}
        </Text>

        {Boolean(manufacturer || year) ? (
          <Text
            style={[
              styles.meta,
              {
                color: palette.uiMeta,
                fontSize: metaFontSize,
              },
            ]}
            numberOfLines={1}
          >
            {formatPublisherYearLine(manufacturer, year)}
          </Text>
        ) : null}

        <Animated.View
          style={[
            styles.progressSection,
            {
              marginTop: Math.max(gapTop, slotGap),
              transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) }],
            },
          ]}
        >
          {priceLine ? (
            <View style={styles.progressLabel}>
              <Text
                style={{
                  color: palette.uiMeta,
                  fontSize: Math.max(11, Math.round(metaFontSize * 0.95)),
                  fontWeight: '600',
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                }}
                numberOfLines={1}
              >
                Precio
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text
                  style={{
                    color: palette.uiBadgeAccentText,
                    fontSize: progressRightFont,
                    fontWeight: '600',
                    fontFamily: Fonts.serifSemiBold || Fonts.serif,
                    letterSpacing: 0.4,
                  }}
                  numberOfLines={1}
                >
                  {priceLine}
                </Text>
                {priceStatusIcon ? (
                  priceStatusIcon === 'gavel' ? (
                    <MaterialCommunityIcons
                      name="gavel"
                      size={Math.round(progressRightFont * 1.05)}
                      color={palette.uiBadgeAccentText}
                    />
                  ) : (
                    <Ionicons
                      name={priceStatusIcon}
                      size={Math.round(progressRightFont * 1.05)}
                      color={palette.uiBadgeAccentText}
                    />
                  )
                ) : null}
              </View>
            </View>
          ) : (
            <>
          <View style={styles.progressLabel}>
            <Text style={[styles.progressValue, { fontSize: progressLeftFont, color: palette.ivoryWhite }]}>
              <Text style={{ color: palette.uiBadgeAccentText, fontWeight: '700' }}>{Math.round(displayOwnedItems)}</Text>
              <Text style={{ color: palette.ivoryWhite }}>{' / '}</Text>
              <Text style={{ color: palette.ivoryWhite }}>{Math.round(displayTotalItems)}</Text>
              {Math.round(displayCopies) > 0 ? <Text style={{ color: palette.uiMeta }}>{' / '}</Text> : null}
              {Math.round(displayCopies) > 0 ? <Text style={{ color: palette.uiMeta }}>{Math.round(displayCopies)}</Text> : null}
            </Text>
            <Text
              style={{
                color: palette.uiBadgeAccentText,
                fontSize: progressRightFont,
                fontWeight: '600',
                letterSpacing: 0.4,
                fontVariant: ['tabular-nums'],
              }}
            >
              {Math.round(displayProgress)}%
            </Text>
          </View>

          <View style={[styles.progressBar, { height: progressBarHeight, backgroundColor: palette.uiProgressTrack }]}>
            <LinearGradient
              colors={[withAlpha(palette.uiProgressEnd, 0.74), withAlpha(palette.uiProgressStart, 0.94)]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, displayProgress))}%` }]}
            />
          </View>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.progressPulse,
              {
                backgroundColor: withAlpha(palette.pastelGold, 0.28),
                opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.42] }),
                transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }],
              },
            ]}
          />
            </>
          )}
        </Animated.View>
      </View>
      {isFreshCollection ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            {
              borderRadius: cardRadius,
              borderWidth: cardBorder,
              borderColor: palette.collectorAccent,
              opacity: freshBorderOpacity,
              margin: -cardBorder,
            },
          ]}
        />
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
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
    overflow: 'visible',
  },
  image: { ...StyleSheet.absoluteFillObject },
  imagePlaceholder: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: { fontSize: 12, fontWeight: '500' },
  gradientOverlay: { ...StyleSheet.absoluteFillObject },
  markerAnchor: {
    position: 'absolute',
    top: 10,
    left: -16,
    maxWidth: '115%',
  },
  markerBrush: {
    minWidth: 88,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  markerSvg: {
    ...StyleSheet.absoluteFillObject,
  },
  markerSvgMirrored: {
    transform: [{ scaleX: -1 }],
  },
  markerTextCenter: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markerText: {
    fontFamily: Fonts.serifSemiBold || Fonts.serif,
    fontWeight: '700',
    letterSpacing: 0.15,
    marginVertical: 0,
    lineHeight: 18,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    width: '100%',
  },
  contentContainer: { flex: 1 },
  title: { fontWeight: '600' },
  titleWrap: { justifyContent: 'center' },
  tag: { fontWeight: '500', marginTop: 2 },
  meta: { fontWeight: '400', marginTop: 4 },
  progressSection: { gap: 6, position: 'relative' },
  progressLabel: {
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  progressValue: { fontWeight: '500' },
  progressBar: { borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  progressPulse: {
    position: 'absolute',
    left: -6,
    right: -6,
    top: -6,
    bottom: -6,
    borderRadius: 14,
  },
});
