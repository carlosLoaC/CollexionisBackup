import { getStandardCardLayoutContract } from '@/components/features/card-standard';
import { formatPublisherYearLine, getFeatureCardMetrics } from '@/components/features/feature-layout';
import { getDefaultBrushColors, ListBrushMarker } from '@/components/features/ListBrushMarker';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Colors, Fonts, withAlpha } from '@/constants/globals';
import { formatItemNumber } from '@/utils/format-item-number';
import { useThemePalette } from '@/hooks/use-theme-palette';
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
  copiesCount?: number;
  imageUrl?: string;
  collectionName?: string;
  manufacturer?: string;
  year?: number;
  condition?: string;
  rarity?: string;
  statusLabel?: string;
  isNew?: boolean;
  newCount?: number;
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
  copiesCount = 0,
  imageUrl,
  collectionName,
  manufacturer,
  year,
  rarity,
  statusLabel,
  isNew = false,
  newCount = 0,
  owned = false,
  isActive,
  isTransitioning = false,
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
  const rarityLine = rarity || '—';
  const secondaryLine = formatPublisherYearLine(manufacturer, year) || rarityLine;
  const showCopies = isOwned && copiesCount > 0;
  const copiesLabel = copiesCount > 1 ? `×${copiesCount}` : '✓';
  const isFresh = isOwned && isNew;
  const freshLabel = newCount > 1 ? `NEW x${newCount}` : 'NEW';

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
            ? withAlpha(palette.collectorAccent, 0.9)
            : isOwned
              ? withAlpha(palette.uiCardBorder, 0.85)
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
              borderColor: isOwned ? withAlpha(palette.uiCardBorderSoft, 0.8) : ITEM_GRAY.frame,
            },
          ]}
        />

        <View style={[styles.imageContainer, { height: imageHeight }]}>
          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={[styles.image, !isOwned && styles.imageMuted]} resizeMode="cover" />
          ) : (
            <View style={[styles.imagePlaceholder, { backgroundColor: withAlpha(palette.uiCardOverlay, 0.75) }]}>
              <Text style={[styles.placeholderText, { color: palette.uiMeta }]}>Sin imagen</Text>
            </View>
          )}

          {!isOwned ? (
            <View style={[styles.missingOverlay, { backgroundColor: ITEM_GRAY.imageVeil }]} />
          ) : null}

          {isFresh ? (
            <View style={[styles.newBadge, { backgroundColor: withAlpha(palette.collectorAccent, 0.92) }]}>
              <Text style={[styles.newBadgeText, { color: palette.card }]}>{freshLabel}</Text>
            </View>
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
              right={0}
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

          <Text
            style={[styles.nickname, { color: isOwned ? palette.uiBadgeAccentText : ITEM_GRAY.secondary, fontSize: metaFontSize }]}
            numberOfLines={1}
          >
            {collectionLine}
          </Text>

          <Text
            style={[styles.meta, { color: isOwned ? palette.uiMeta : ITEM_GRAY.meta, fontSize: metaFontSize }]}
            numberOfLines={1}
          >
            {secondaryLine}
          </Text>
        </View>
      </View>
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
  newBadge: {
    position: 'absolute',
    left: 8,
    top: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  newBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.45,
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
  nickname: {
    fontWeight: '500',
    marginTop: 2,
  },
  meta: {
    fontWeight: '400',
    marginTop: 4,
  },
});
