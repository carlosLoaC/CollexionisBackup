import { withAlpha } from '@/constants/globals';
import { useI18n } from '@/contexts/I18nContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import type { HomeFeedCard } from '@collexionis/lib';
import { ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { CachedImage } from '../ui/CachedImage';

const COLLEXIONIS_AVATAR: ImageSourcePropType = require('@/assets/images/logo-cx.transparent.png');
const COLLEXIONIS_AUTHOR_NAME = 'Collexionis';

/**
 * Full-screen feed item (Reels/TikTok pattern).
 *
 * Containerless on purpose: no rounded frame, no scrims, no card chrome.
 * The post lives directly on the "content layer" provided by TabScreen,
 * whose MaskedView softly fades the top/bottom edges into the header and
 * tab-menu safe-zones as the user pages.
 *
 * When the payload has NO image, the card becomes a theme-aware editorial
 * surface: two translucent radial highlights using the active palette
 * (primary + accentGold) wash the background. Petrolio feels emerald,
 * amatista feels amethyst — the same component, different mood per theme.
 *
 *  - Background  : full-bleed image when available; editorial halo otherwise.
 *  - Safe-zones  : author chip offset from headerHeight; title/body offset
 *                  from menuHeight so nothing lives under the chrome.
 *  - Legibility  : text-shadow + accent rule replace scrims, so the image
 *                  (when present) stays uncompromised.
 *
 * Keep render cost low — this is the hot-path for the entire beta feed.
 */

type Props = {
  card: HomeFeedCard;
  width: number;
  height: number;
  onCtaPress?: (card: HomeFeedCard) => void;
};

export function FeedStoryCard({ card, width, height, onCtaPress }: Props) {
  const palette = useThemePalette();
  const { t } = useI18n();
  const { headerHeight, menuHeight } = useTabLayer();

  const meta = resolveCardMeta(card, t);
  const imageUrl = meta.imageUrl;

  const topInset = headerHeight + 12;
  const bottomInset = menuHeight + 18;

  return (
    <View style={[styles.root, { width, height }]}>
      {imageUrl ? (
        <CachedImage
          source={{ uri: imageUrl }}
          style={StyleSheet.absoluteFillObject}
          resizeMode="cover"
        />
      ) : null}
      {/* When no image, the card stays transparent so the fixed editorial
          halo painted by the Home screen (behind the FlatList) shows through.
          That way decorative circles don't scroll with the content. */}

      {/* Vertical accent rule — a subtle brand signature on the left edge.
          Tinted by the active palette so every theme owns it. */}
      <View
        pointerEvents="none"
        style={[
          styles.accentRule,
          {
            top: topInset,
            bottom: bottomInset,
            backgroundColor: withAlpha(palette.primary, 0.55),
          },
        ]}
      />

      {/* top author chip — respects header safe-zone. Tinted with slateNavy
          from the active palette so it reads as glass, not a black pill. */}
      <View style={[styles.topRow, { top: topInset }]} pointerEvents="box-none">
        <View
          style={[
            styles.authorChip,
            {
              backgroundColor: withAlpha(palette.slateNavy, 0.55),
              borderColor: withAlpha(palette.primary, 0.35),
            },
          ]}
        >
          {meta.avatarSource ? (
            <CachedImage source={meta.avatarSource} style={styles.avatar} />
          ) : meta.avatarUrl ? (
            <CachedImage source={{ uri: meta.avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: withAlpha(palette.primary, 0.6) }]}>
              <Text style={styles.avatarInitial}>
                {(meta.authorName?.[0] ?? '·').toUpperCase()}
              </Text>
            </View>
          )}
          <View style={styles.authorText}>
            <Text numberOfLines={1} style={[styles.authorName, { color: palette.ivoryWhite }]}>
              {meta.authorName}
            </Text>
            {meta.kindLabel ? (
              <Text numberOfLines={1} style={[styles.authorKind, { color: withAlpha(palette.ivoryWhite, 0.72) }]}>
                {meta.kindLabel}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      {/* bottom content — respects menu safe-zone */}
      <View style={[styles.bottom, { bottom: bottomInset }]} pointerEvents="box-none">
        {meta.title ? (
          <Text numberOfLines={2} style={[styles.title, { color: palette.ivoryWhite }]}>
            {meta.title}
          </Text>
        ) : null}
        {meta.body ? (
          <Text numberOfLines={4} style={[styles.body, { color: withAlpha(palette.ivoryWhite, 0.92) }]}>
            {meta.body}
          </Text>
        ) : null}
        {meta.ctaLabel ? (
          <Pressable
            onPress={() => onCtaPress?.(card)}
            style={({ pressed }) => [
              styles.cta,
              {
                backgroundColor: palette.primary,
                opacity: pressed ? 0.85 : 1,
                shadowColor: palette.primary,
              },
            ]}
          >
            <Text style={[styles.ctaText, { color: palette.primaryForeground ?? '#fff' }]}>
              {meta.ctaLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

type CardMeta = {
  imageUrl?: string | null;
  /** Local require() source preferred over remote URL when present (zero egress). */
  avatarSource?: ImageSourcePropType;
  avatarUrl?: string | null;
  authorName: string;
  kindLabel?: string;
  title?: string | null;
  body?: string;
  ctaLabel?: string | null;
};

function resolveCardMeta(
  card: HomeFeedCard,
  t: (k: string, p?: Record<string, string | number>) => string,
): CardMeta {
  if (card.type === 'USER_POST') {
    const p = card.payload;
    return {
      imageUrl: null,
      avatarUrl: null,
      authorName: shortId(p.authorId) || 'Collector',
      kindLabel: t('home.feedUserPost'),
      title: p.title ?? null,
      body: p.content,
    };
  }
  if (card.type === 'SYSTEM_EVENT') {
    const p = card.payload;
    return {
      imageUrl: p.imageUrl ?? null,
      avatarSource: COLLEXIONIS_AVATAR,
      authorName: COLLEXIONIS_AUTHOR_NAME,
      kindLabel: t('home.feedSystemEvent'),
      title: p.title ?? null,
      body: p.renderedBody,
      ctaLabel: p.ctaLabel ?? null,
    };
  }
  if (card.type === 'SPONSORED_AD') {
    const p = card.payload;
    return {
      imageUrl: p.imageUrl ?? null,
      avatarUrl: null,
      authorName: shortCampaignId(p.campaignId),
      kindLabel: t('home.feedSponsored'),
      title: p.title ?? null,
      body: p.body ?? undefined,
      ctaLabel: p.ctaLabel ?? null,
    };
  }
  // Generic fallback (COLLECTION_HIGHLIGHT, TRADE_ACTIVITY, WIKI_UPDATE)
  const payload = card.payload as Record<string, unknown>;
  return {
    imageUrl: (payload.imageUrl as string | null | undefined) ?? null,
    avatarUrl: null,
    authorName: 'Collexionis',
    kindLabel: String(card.type).toLowerCase().replace(/_/g, ' '),
    title: (payload.title as string | null | undefined) ?? null,
    body: (payload.body as string | undefined) ?? (payload.content as string | undefined),
  };
}

function shortId(id?: string) {
  if (!id) return null;
  return `@${id.slice(0, 6)}`;
}

function shortCampaignId(id: string) {
  const parts = id.split('-');
  return parts.length >= 2 ? parts.slice(0, 2).join('-') : id;
}

const styles = StyleSheet.create({
  root: {
    // No frame, no rounded edges, no background — the post lives directly
    // on the app's content layer. TabScreen's MaskedView handles top/bottom
    // fade into the header and tab-menu safe-zones.
    backgroundColor: 'transparent',
    position: 'relative',
    overflow: 'hidden',
  },
  accentRule: {
    position: 'absolute',
    left: 20,
    width: 2,
    borderRadius: 1,
  },
  topRow: {
    position: 'absolute',
    left: 32,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    paddingRight: 14,
    borderRadius: 999,
    gap: 10,
    maxWidth: '80%',
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  authorText: {
    flexShrink: 1,
  },
  authorName: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: 0.1,
  },
  authorKind: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  bottom: {
    position: 'absolute',
    left: 32,
    right: 22,
    gap: 12,
  },
  title: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  body: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0.1,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  cta: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 999,
    shadowOpacity: 0.38,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  ctaText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
