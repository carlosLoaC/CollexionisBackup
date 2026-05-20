import { getStandardCardLayoutContract } from '@/components/features/card-standard';
import { formatPublisherYearLine, getFeatureCardMetrics } from '@/components/features/feature-layout';
import { getDefaultBrushColors, ListBrushMarker } from '@/components/features/ListBrushMarker';
import { CardFinish } from '@/components/features/_shared/CardFinish';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { BrandImage } from '@/components/ui/BrandImage';
import { Colors, Fonts, withAlpha } from '@/constants/globals';
import { formatItemNumber } from '@/utils/format-item-number';
import { useThemePalette } from '@/hooks/use-theme-palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useEffect, useRef } from 'react';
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

const ITEM_GRAY = {
  bgTop: '#6E6E6E',
  bgBottom: '#6E6E6E',
  border: '#565656',
  frame: '#626262',
  imageLightTop: '#888888',
  imageLightBottom: '#626262',
  title: '#F2F2F2',
  secondary: '#E0E0E0',
  meta: '#C8C8C8',
  imageVeil: 'rgba(72, 72, 72, 0.52)',
};

export interface ItemCardProps {
  id?: string;
  name: string;
  nickname?: string;
  number?: number | string;
  tagName?: string;
  variantsCount?: number;
  copiesCount?: number;
  imageUrl?: string;
  collectionName?: string;
  manufacturer?: string;
  year?: number;
  condition?: string;
  rarity?: string;
  statusLabel?: string;
  versionLabel?: string;
  hideVariantsLine?: boolean;
  /** Optional discrete price line. When provided, replaces the variants line
   *  so market context shows value without disturbing the library layout. */
  priceLine?: string;
  /** Optional status icon displayed at the right of the price line. */
  priceStatusIcon?: keyof typeof Ionicons.glyphMap | 'gavel';
  /** Optional secondary line rendered immediately after the title.
   *  Used by ItemVersionCard to show the underlying item name when the
   *  primary title is the version name. */
  subtitle?: string;
  isNew?: boolean;
  owned?: boolean;
  isActive?: boolean;
  isTransitioning?: boolean;
  actionLabel?: string;
  actionDisabled?: boolean;
  onAction?: () => void;
  onAdd?: (id: string) => void;
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
  size?: 'md' | 'sm' | 'xs' | 'compact';
  cardWidthOverride?: number;
  imageHeightOverride?: number;
  containerStyle?: StyleProp<ViewStyle>;
}

export function ItemCard({
  id,
  name,
  nickname,
  number,
  tagName,
  variantsCount,
  copiesCount = 0,
  imageUrl,
  collectionName,
  manufacturer,
  year,
  rarity,
  statusLabel,
  isNew = false,
  owned = false,
  isActive,
  isTransitioning = false,
  hideVariantsLine = false,
  priceLine,
  priceStatusIcon,
  versionLabel,
  subtitle,
  onSelect,
  onLongPress,
  delayLongPress,
  size = 'compact',
  cardWidthOverride,
  imageHeightOverride,
  containerStyle,
}: ItemCardProps) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const isOwned = isActive ?? owned;

  // Animación de transición
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isTransitioning && isOwned) {
      // Pulso sutil en el brillo cuando se obtiene
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isTransitioning, isOwned, glowAnim]);

  // Pulso vivo del borde cuando la copia es NEW (recién recibida y no
  // clasificada). Loop infinito mientras `isFresh` esté activo; se detiene
  // limpio al desmontar o al activarse la copia. `useNativeDriver: false`
  // porque animamos `borderColor`, que vive en el hilo JS.
  const freshPulseAnim = useRef(new Animated.Value(0)).current;

  const cardMetrics = getFeatureCardMetrics(screenWidth, size, cardWidthOverride, imageHeightOverride);
  const standardLayout = getStandardCardLayoutContract(cardMetrics);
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

  const badgeFontSize = Math.round((isCompact ? 12 : isXs ? 10 : isSm ? 12 : 14) * layoutScale);
  const badgeInset = Math.max(6, Math.round(10 * layoutScale));
  const badgePadX = Math.max(6, Math.round(9 * layoutScale));
  const badgePadY = Math.max(3, Math.round(4 * layoutScale));
  const markerTextValue = String(nickname || statusLabel || '').slice(0, 10);
  const markerFontSize = Math.max(11, Math.round(badgeFontSize * 1.02));
  const markerLineHeight = Math.max(markerFontSize + 4, Math.round(markerFontSize * 1.28));
  const markerBrushHeight = Math.max(40, Math.round(markerLineHeight + 16 * layoutScale));
  const markerTenCharsSlotWidth = Math.round(markerFontSize * 0.64 * 10 + 24);
  const markerBrushWidth = Math.max(markerTenCharsSlotWidth, Math.round(cardWidth * 0.56));
  const markerColors = getDefaultBrushColors(isOwned ? palette.card : ITEM_GRAY.bgTop, palette.uiBadgeAccentText);

  const numberLabel = formatItemNumber(number);
  const titleText = numberLabel ? `${numberLabel} - ${name}` : name;
  const collectionLine = collectionName || '—';
  const tagLine = String(tagName || '').trim() || '—';
  const secondaryLine = formatPublisherYearLine(manufacturer, year) || '—';
  const variantsValue = Number(variantsCount);
  const variantsLine = Number.isFinite(variantsValue) && variantsValue > 0
    ? `${Math.max(1, Math.round(variantsValue)) > 1 ? `1 de ${Math.round(variantsValue)} versiones` : 'Unica version'}`
    : 'Unica version';
  const showCopies = isOwned && copiesCount > 0;
  // First copy = checkmark. Extra copies = numeric badge (×1, ×2, ...).
  const extraCopies = Math.max(0, copiesCount - 1);
  const copiesLabel = extraCopies > 0 ? `×${extraCopies}` : '✓';
  const isFresh = isOwned && isNew;

  useEffect(() => {
    if (!isFresh) {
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
  }, [isFresh, freshPulseAnim]);

  const freshBorderOpacity = freshPulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={[
        styles.card,
        {
          width: cardWidth,
          borderRadius: cardRadius,
          borderWidth: cardBorder,
          backgroundColor: isOwned ? palette.card : ITEM_GRAY.bgTop,
          borderColor: isFresh
            ? 'transparent'
            : isOwned
              ? withAlpha(palette.uiListBorder, 0.9)
              : ITEM_GRAY.border,
          opacity: isOwned ? 1 : 0.5,
        },
        containerStyle,
      ]}
      onPress={onSelect}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
    >
      <View style={styles.visualStateLayer}>
        <LinearGradient
          colors={
            isOwned
              ? [palette.uiCardBgTop, palette.uiCardBgBottom]
              : [ITEM_GRAY.bgTop, ITEM_GRAY.bgBottom]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
        <Animated.View
          style={[
            styles.glowOverlay,
            {
              opacity: glowAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [isOwned ? 0.16 : 0.14, isOwned ? 0.28 : 0.22],
              }),
            },
          ]}
        >
          <LinearGradient
            colors={[
              isOwned ? withAlpha(palette.uiCardGlow, 0.16) : 'rgba(0,0,0,0.14)',
              'transparent',
            ]}
            start={{ x: 0.5, y: -0.15 }}
            end={{ x: 0.5, y: 0.6 }}
            style={StyleSheet.absoluteFillObject}
          />
        </Animated.View>
        <View
          style={[
            styles.innerFrame,
            {
              top: frameInset,
              right: frameInset,
              bottom: frameInset,
              left: frameInset,
              borderRadius: frameRadius,
              borderColor: isOwned ? withAlpha(palette.uiListBorder, 0.7) : ITEM_GRAY.frame,
            },
          ]}
        />

        {isOwned ? <CardFinish variant="card" /> : null}

        <View style={[styles.imageContainer, { height: imageHeight }]}>

          <BrandImage
            uri={imageUrl}
            variant="card"
            style={styles.image}
            imageStyle={!isOwned ? styles.imageMuted : undefined}
          />

          {!isOwned ? (
            <View style={[styles.missingOverlay, { backgroundColor: ITEM_GRAY.imageVeil }]} />
          ) : null}

          <LinearGradient
            colors={[
              'transparent',
              isOwned ? withAlpha(palette.uiCardOverlay, 0.35) : ITEM_GRAY.imageLightTop,
              isOwned ? withAlpha(palette.uiCardOverlay, 0.85) : ITEM_GRAY.imageLightBottom,
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.gradientOverlay}
          />

          {showCopies ? (
            <View
              style={[
                styles.badge,
                styles.rightBadge,
                {
                  right: badgeInset,
                  top: badgeInset,
                  paddingHorizontal: badgePadX,
                  paddingVertical: badgePadY,
                  backgroundColor: withAlpha(palette.uiBadgeBg, 0.88),
                  borderColor: palette.uiBadgeBorder,
                },
              ]}
            >
              <Text style={[styles.badgeText, { color: palette.uiBadgeAccentText, fontSize: badgeFontSize }]}>{copiesLabel}</Text>
            </View>
          ) : null}

          {markerTextValue ? (
            <ListBrushMarker
              label={markerTextValue}
              textColor={markerColors.textColor}
              brushColor={markerColors.brushColor}
              strokeColor={markerColors.strokeColor}
              fontSize={markerFontSize}
              lineHeight={markerLineHeight}
              top={Math.max(6, Math.round(10 * layoutScale))}
              left={0}
              width={markerBrushWidth}
              height={markerBrushHeight}
            />
          ) : null}
        </View>

        <View
          style={[
            styles.contentContainer,
            {
              paddingHorizontal,
              paddingTop,
              paddingBottom,
              gap: Math.max(3, Math.round(standardLayout.infoGap / 2.5)),
            },
          ]}
        >
          {versionLabel ? (
            <Text
              style={[styles.versionLabel, { color: isOwned ? palette.collectorAccent : ITEM_GRAY.secondary, fontSize: metaFontSize }]}
              numberOfLines={1}
            >
              {versionLabel}
            </Text>
          ) : null}
          <View style={[styles.titleWrap, { minHeight: titleBlockHeight }]}>
            <Text
              style={[
                styles.title,
                {
                  color: isOwned ? palette.ivoryWhite : ITEM_GRAY.title,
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

          {subtitle ? (
            <Text
              style={[styles.nickname, { color: isOwned ? palette.uiBadgeAccentText : ITEM_GRAY.secondary, fontSize: metaFontSize, fontWeight: '600' }]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}

          <Text
            style={[styles.nickname, { color: isOwned ? palette.uiBadgeAccentText : ITEM_GRAY.secondary, fontSize: metaFontSize }]}
            numberOfLines={1}
          >
            {collectionLine}
          </Text>

          <Text
            style={[styles.meta, { color: isOwned ? palette.uiBadgeAccentText : ITEM_GRAY.secondary, fontSize: metaFontSize }]}
            numberOfLines={1}
          >
            {tagLine}
          </Text>

          <Text
            style={[styles.meta, { color: isOwned ? palette.uiMeta : ITEM_GRAY.meta, fontSize: metaFontSize }]}
            numberOfLines={1}
          >
            {secondaryLine}
          </Text>

          {!hideVariantsLine ? (
            priceLine ? (
              <View style={styles.priceRow}>
                <Text
                  style={[styles.meta, { color: isOwned ? palette.uiBadgeAccentText : ITEM_GRAY.secondary, fontSize: metaFontSize, fontWeight: '600', marginTop: 0 }]}
                  numberOfLines={1}
                >
                  {priceLine}
                </Text>
                {priceStatusIcon ? (
                  priceStatusIcon === 'gavel' ? (
                    <MaterialCommunityIcons
                      name="gavel"
                      size={Math.round(metaFontSize * 1.15)}
                      color={isOwned ? palette.uiBadgeAccentText : ITEM_GRAY.secondary}
                    />
                  ) : (
                    <Ionicons
                      name={priceStatusIcon}
                      size={Math.round(metaFontSize * 1.15)}
                      color={isOwned ? palette.uiBadgeAccentText : ITEM_GRAY.secondary}
                    />
                  )
                ) : null}
              </View>
            ) : (
              <Text
                style={[styles.meta, { color: isOwned ? palette.ivoryWhite : ITEM_GRAY.secondary, fontSize: metaFontSize }]}
                numberOfLines={1}
              >
                {variantsLine}
              </Text>
            )
          ) : null}
        </View>
      </View>
      {isFresh ? (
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
  visualStateLayer: {
    width: '100%',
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
  image: {
    ...StyleSheet.absoluteFillObject,
  },
  imageMuted: {
    opacity: 0.22,
  },
  imagePlaceholder: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  missingOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  placeholderText: {
    fontSize: 12,
    fontWeight: '500',
  },
  gradientOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  badge: {
    position: 'absolute',
    left: 10,
    top: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  rightBadge: {
    left: undefined,
    right: 10,
  },
  badgeText: {
    fontWeight: '700',
  },
  contentContainer: {
    flex: 1,
  },
  titleWrap: {
    justifyContent: 'center',
  },
  title: {
    fontWeight: '600',
  },
  versionLabel: {
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 1,
  },
  nickname: {
    fontWeight: '500',
    marginTop: 2,
  },
  meta: {
    fontWeight: '400',
    marginTop: 4,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
});
