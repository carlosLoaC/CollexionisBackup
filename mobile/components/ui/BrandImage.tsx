/**
 * BrandImage
 * ----------
 * Single source of truth for any image surface in the app.
 *
 * Sizing rule:
 *   The watermark is laid out from min(width,height) of the host,
 *   measured via onLayout. This keeps the mark a perfect square no matter
 *   how tall or stretched the parent column becomes — no percentage hacks.
 *
 * Brand-asset trap guard:
 *   Some legacy seed data stores a *brand banner* (with the COLLEXIONIS
 *   wordmark) as `collection.imageUrl`. When clipped square with `cover`
 *   that yields an ugly "LLEXIC" crop. We detect those URLs and fall
 *   through to the watermark instead.
 */
import { useState } from 'react';
import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { CachedImage } from '@/components/ui/CachedImage';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Image, ImageStyle, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type Variant = 'thumbnail' | 'card' | 'hero';

type Props = {
  uri?: string | null;
  variant?: Variant;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
  accessibilityLabel?: string;
};

const LOGO = require('../../assets/images/logo-cx.transparent.png');
const WORDMARK = require('../../assets/images/wordmark-tight.png');

const WATERMARK_OPACITY: Record<Variant, number> = {
  thumbnail: 0.30,
  card: 0.22,
  hero: 0.4,
};

// Watermark sizing rule:
// - Hero/card: brand mark stays subtle as a small lockup centered in the
//   surface (logo + wordmark stacked). Used only as fallback when the
//   entity has no real image.
// - Thumbnail: tiny lockup, just enough to hint identity in list rows.
const LOGO_FRACTION: Record<Variant, number> = {
  thumbnail: 0.42,
  card: 0.32,
  hero: 0.34,
};

const WORDMARK_FRACTION: Record<Variant, number> = {
  thumbnail: 0.62,
  card: 0.5,
  hero: 0.6,
};

// URLs that point to brand assets we should NOT show inside square media
// surfaces (they get cropped to nonsense). Treat them as "no image".
const BRAND_ASSET_HINT = /(wordmark|collexionis-logo|brand-banner|logo-cx|cx-logo|logotype)/i;

// We render exclusively raster media. SVG assets are intentionally not
// loaded — every brand surface uses logo-cx.transparent.png +
// wordmark-tight.png as the watermark, so any inbound `.svg` URI falls
// through to the watermark below. This also keeps Android happy without
// requiring `react-native-svg` for raster fallbacks.
const SVG_URI = /\.svg(\?.*)?$/i;

function isBrandAssetUrl(uri: string): boolean {
  return BRAND_ASSET_HINT.test(uri) || SVG_URI.test(uri);
}

export function BrandImage({
  uri,
  variant = 'card',
  style,
  imageStyle,
  resizeMode = 'cover',
  accessibilityLabel,
}: Props) {
  const palette = useThemePalette();

  const trimmed = (uri ?? '').trim();
  const hasUsableUri = trimmed.length > 0 && !isBrandAssetUrl(trimmed);

  if (hasUsableUri) {
    return (
      <View style={[styles.root, style]}>
        <CachedImage
          source={{ uri: trimmed }}
          style={[styles.fill, imageStyle]}
          resizeMode={resizeMode}
          accessibilityLabel={accessibilityLabel}
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, style]} accessibilityLabel={accessibilityLabel ?? 'Collexionis'}>
      <View style={[styles.fill, { backgroundColor: withAlpha(palette.uiCardOverlay ?? palette.collectorSurface, 0.78) }]} />
      <LinearGradient
        colors={[
          withAlpha(palette.accentGold, variant === 'hero' ? 0.08 : 0.04),
          'transparent',
          withAlpha(palette.obsidianBlack, 0.16),
        ]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.fill}
      />

      <BrandMark
        variant={variant}
        tint={palette.ivoryWhite}
        accent={palette.accentGold}
      />
    </View>
  );
}

function BrandMark({ variant, tint, accent }: { variant: Variant; tint: string; accent: string }) {
  const isHero = variant === 'hero';
  const showWordmark = true; // every variant gets the wordmark as part of the lockup
  const opacity = WATERMARK_OPACITY[variant];
  const logoFraction = LOGO_FRACTION[variant];
  const wordmarkFraction = WORDMARK_FRACTION[variant];

  const [size, setSize] = useState<number>(0);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const next = Math.floor(Math.min(width, height));
    if (next !== size) setSize(next);
  };

  const logoBox = Math.max(0, Math.round(size * logoFraction));
  const wordmarkWidth = Math.max(0, Math.round(size * wordmarkFraction));
  const wordmarkHeight = Math.max(0, Math.round(wordmarkWidth / 5.4));

  return (
    <View pointerEvents="none" style={styles.markHost} onLayout={onLayout}>
      {size > 0 ? (
        <View style={[styles.markStack, { gap: showWordmark ? Math.round(size * 0.04) : 0 }]}>
          <Image
            source={LOGO}
            resizeMode="contain"
            style={{
              width: logoBox,
              height: logoBox,
              tintColor: isHero ? accent : tint,
              opacity,
            }}
          />
          {showWordmark && wordmarkWidth > 0 ? (
            <Image
              source={WORDMARK}
              resizeMode="contain"
              style={{
                width: wordmarkWidth,
                height: wordmarkHeight,
                tintColor: tint,
                opacity: Math.min(1, opacity + 0.08),
              }}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  markHost: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default BrandImage;
