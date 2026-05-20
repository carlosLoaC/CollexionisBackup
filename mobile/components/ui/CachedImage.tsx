/**
 * CachedImage — thin wrapper over expo-image with safe defaults for the
 * Plan Maestro 2026 free-tier budget.
 *
 * Why this exists:
 *  - React Native's bundled <Image> has no on-disk cache by default and is
 *    aggressive on egress: every screen mount re-downloads the same URL.
 *    For Render + Supabase free tiers this is a direct quota killer.
 *  - expo-image supports memory + disk cache out of the box. With
 *    cachePolicy="memory-disk" and a stable URL, the same image is fetched
 *    AT MOST ONCE per device install.
 *
 * Drop-in surface kept compatible with react-native <Image>:
 *  - `source={{ uri }}` and `source={require(...)}` both work.
 *  - `style` is forwarded as-is.
 *  - `resizeMode` is mapped to `contentFit` (default 'cover').
 *  - `onLoad`, `onError` forwarded.
 *  - extra `placeholder` prop optional (blurhash or local require).
 *
 * Hard rules:
 *  - Never throw.
 *  - Never block layout: expo-image fades in on load.
 *  - Always disk-cache remote URLs; never disk-cache require()'d locals
 *    (they are already in the bundle).
 */

import { Image, ImageContentFit, ImageProps as ExpoImageProps } from 'expo-image';
import React from 'react';
import type { ImageResizeMode, ImageStyle, StyleProp } from 'react-native';

type ResizeMode = ImageResizeMode | ImageContentFit;

const RESIZE_TO_CONTENT_FIT: Record<string, ImageContentFit> = {
  cover: 'cover',
  contain: 'contain',
  stretch: 'fill',
  center: 'none',
  repeat: 'cover',
};

export interface CachedImageProps extends Omit<ExpoImageProps, 'contentFit' | 'style' | 'source' | 'resizeMode'> {
  source: ExpoImageProps['source'];
  style?: StyleProp<ImageStyle>;
  resizeMode?: ResizeMode;
  contentFit?: ImageContentFit;
}

export const CachedImage = React.memo(function CachedImage({
  source,
  style,
  resizeMode,
  contentFit,
  // Transition disabled by default. expo-image's crossfade fires on every
  // mount and every source-swap (including cache hits), which the user
  // perceives as a "dim and return" flicker while scrolling lists or
  // navigating between inspector slides. Press feedback (TouchableOpacity
  // activeOpacity) remains the only intentional visual response to taps.
  // Surfaces that genuinely want a fade-in (e.g. hero images on first
  // mount) can opt in explicitly via the `transition` prop.
  transition = 0,
  cachePolicy = 'memory-disk',
  ...rest
}: CachedImageProps) {
  const fit: ImageContentFit =
    contentFit ?? (resizeMode ? RESIZE_TO_CONTENT_FIT[resizeMode] ?? 'cover' : 'cover');
  return (
    <Image
      {...rest}
      source={source as ExpoImageProps['source']}
      style={style as ExpoImageProps['style']}
      contentFit={fit}
      cachePolicy={cachePolicy}
      transition={transition}
    />
  );
});

export default CachedImage;
