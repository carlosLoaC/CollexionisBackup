import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { CachedImage } from '@/components/ui/CachedImage';
import { ContentTransition } from '@/components/ui/ContentTransition';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { TabScreen } from '@/components/ui/TabScreen';
import { ServiceErrorCard } from '@/components/ui/ServiceErrorCard';
import { withAlpha } from '@/constants/globals';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { billingApi, socialApi } from '@collexionis/lib';
import type { HomeFeedCard, PlanInfo } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import type { ContextualHeaderProps } from '@/components/ui/ContextualHeader';
import type { ComponentProps } from 'react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
	FlatList,
	Image,
	Pressable,
	RefreshControl,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// System publications are authored by Collexionis itself. The avatar is a
// bundled local asset (zero Supabase egress) and the publisher name is a
// constant — these should never depend on payload fields.
const COLLEXIONIS_AUTHOR_NAME = 'Collexionis';
const COLLEXIONIS_AVATAR = require('@/assets/images/logo-cx.transparent.png');
const COLLEXIONIS_WORDMARK = require('@/assets/images/wordmark-removebg.png');

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

function asRecord(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	return value as Record<string, unknown>;
}

function readString(record: Record<string, unknown>, key: string): string | null {
	const value = record[key];
	if (typeof value !== 'string') return null;
	const normalized = value.trim();
	return normalized.length > 0 ? normalized : null;
}

function resolveSubscriptionBadge(plan: string, t: (key: string) => string): {
	icon: IoniconsName;
	label: string;
	tone: 'info' | 'cta' | 'success';
} {
	if (plan === 'PLUS') {
		return { icon: 'diamond-outline', label: t('home.plusPlan'), tone: 'cta' };
	}
	if (plan === 'PRO') {
		return { icon: 'rocket-outline', label: t('home.proPlan'), tone: 'success' };
	}
	return { icon: 'planet-outline', label: t('home.freePlan'), tone: 'info' };
}

function resolvePublisherName(card: HomeFeedCard, t: (key: string) => string): string {
	if (card.type === 'SYSTEM_EVENT') return COLLEXIONIS_AUTHOR_NAME;
	const p = asRecord(card.payload);
	return String(
		readString(p, 'authorName') ??
		readString(p, 'publisherName') ??
		readString(p, 'username') ??
		readString(p, 'displayName') ??
		readString(p, 'author') ??
		t('home.feedUnknownPublisher'),
	);
}

function resolveMediaUrl(card: HomeFeedCard): string | null {
	const p = asRecord(card.payload);
	const value =
		readString(p, 'imageUrl') ??
		readString(p, 'mediaUrl') ??
		readString(p, 'coverUrl') ??
		readString(p, 'thumbnailUrl');
	if (!value) return null;
	return value;
}

type FeedCardProps = {
	item: HomeFeedCard;
	palette: ReturnType<typeof useThemePalette>;
	t: (key: string) => string;
	pageHeight: number;
	topInset: number;
	bottomInset: number;
	typeLabel: string;
};

function FeedCardBase({ item, palette, t, pageHeight, topInset, bottomInset, typeLabel }: FeedCardProps) {
	const [expanded, setExpanded] = useState(false);
	const p = asRecord(item.payload);
	const isSystem = item.type === 'SYSTEM_EVENT';
	const publisher = resolvePublisherName(item, t);
	const mediaUrl = resolveMediaUrl(item);
	const avatarUrl = isSystem
		? ''
		: (readString(p, 'avatarUrl') ??
			readString(p, 'authorAvatarUrl') ??
			readString(p, 'publisherAvatarUrl') ??
			'');
	const body = String(
		item.type === 'SYSTEM_EVENT'
			? (readString(p, 'renderedBody') ?? readString(p, 'body') ?? readString(p, 'content') ?? '')
			: item.type === 'SPONSORED_AD'
				? (readString(p, 'body') ?? readString(p, 'content') ?? '')
				: (readString(p, 'content') ?? readString(p, 'body') ?? ''),
	);
	const title = readString(p, 'title') ?? '';
	const caption = [title, body].filter(Boolean).join('\n\n').trim();
	const isLong = caption.length > 180;

	return (
		<View style={[styles.page, { height: pageHeight, paddingTop: topInset, paddingBottom: bottomInset }]}>
			<View style={styles.card}>
				<View style={styles.publisherRow}>
					{isSystem ? (
						<Image source={COLLEXIONIS_AVATAR} style={styles.avatar} resizeMode="contain" />
					) : avatarUrl ? (
						<CachedImage source={{ uri: avatarUrl }} style={styles.avatar} resizeMode="cover" />
					) : (
						<View style={[styles.avatar, styles.avatarFallback, { backgroundColor: withAlpha(palette.ivoryWhite, 0.16) }]}>
							<Ionicons name="person-outline" size={14} color={withAlpha(palette.ivoryWhite, 0.9)} />
						</View>
					)}
					<View style={styles.publisherMeta}>
						<Text style={[styles.publisherName, { color: palette.ivoryWhite }]} numberOfLines={1}>{publisher}</Text>
						<Text style={[styles.publisherType, { color: withAlpha(palette.ivoryWhite, 0.72) }]} numberOfLines={1}>{typeLabel}</Text>
					</View>
				</View>

				<View style={styles.mediaWrap}>
					{mediaUrl ? (
						<CachedImage source={{ uri: mediaUrl }} style={styles.media} resizeMode="cover" />
					) : isSystem ? (
						<View style={[styles.media, styles.mediaSystemFallback, { backgroundColor: withAlpha(palette.accentGold, 0.06) }]}>
							<View style={[styles.mediaHaloPrimary, { backgroundColor: withAlpha(palette.collectorAccent, 0.22) }]} />
							<View style={[styles.mediaHaloAccent, { backgroundColor: withAlpha(palette.accentGold, 0.18) }]} />
							<Image source={COLLEXIONIS_WORDMARK} style={styles.mediaWordmark} resizeMode="contain" />
						</View>
					) : (
						<View style={[styles.media, styles.mediaFallback, { backgroundColor: withAlpha(palette.ivoryWhite, 0.07) }]}>
							<Ionicons name="image-outline" size={24} color={withAlpha(palette.ivoryWhite, 0.64)} />
						</View>
					)}
				</View>

				<View style={styles.captionBlock}>
					<Text
						style={[styles.captionText, { color: withAlpha(palette.ivoryWhite, 0.92) }]}
						numberOfLines={expanded ? 10 : 2}
					>
						{caption}
					</Text>
					{isLong ? (
						<Pressable onPress={() => setExpanded((prev) => !prev)} hitSlop={6}>
							<Text style={[styles.readMoreText, { color: palette.accentGold }]}>
								{expanded ? t('home.feedReadLess') : t('home.feedReadMore')}
							</Text>
						</Pressable>
					) : null}
				</View>
			</View>
		</View>
	);
}

// Heavy card with images and large text; memoize so swipes don't re-render the
// entire viewport when only the active index changes.
const FeedCard = React.memo(FeedCardBase);

// Engagement scoring constants for the composed feed query. Tuned to bias
// refreshes toward novelty without overwhelming returning sessions.
const FEED_INTERACTION_SCORE_REFRESH = 0.78;
const FEED_INTERACTION_SCORE_INITIAL = 0.72;
const FEED_FATIGUE_SCORE_REFRESH = 0.34;
const FEED_FATIGUE_SCORE_INITIAL = 0.26;
const FEED_NOVELTY_PREFERENCE = 0.82;

// FlatList virtualization caps for the vertical pager. The home feed pages by
// full screens, so we only need a tiny ring of mounted cards around the
// active index. Mounting more cards burns memory and image cache for nothing.
const FEED_INITIAL_NUM_TO_RENDER = 2;
const FEED_MAX_TO_RENDER_PER_BATCH = 2;
const FEED_WINDOW_SIZE = 3;

const FEED_CONTENT_CONTAINER_STYLE = { paddingTop: 0, paddingBottom: 0 } as const;

export default function HomeScreen() {
	const { actorId } = useAuth();
	const { t, locale } = useI18n();
	const palette = useThemePalette();
	const { contentTopInset, menuCollapsedVisualHeight, screenHeight } = useTabLayer();
	const homeWelcome = useTabWelcomeContent('Home');

	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [planInfo, setPlanInfo] = useState<PlanInfo | null>(null);
	const [homeFeedCards, setHomeFeedCards] = useState<HomeFeedCard[]>([]);
	const sessionDepthRef = useRef(0);
	const listRef = useRef<FlatList<HomeFeedCard> | null>(null);
	const settledIndexRef = useRef(0);

	const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial', requestedSessionDepth?: number) => {
		if (!actorId) {
			setLoading(false);
			return;
		}
		try {
			if (mode === 'initial') setLoading(true); else setRefreshing(true);
			setError(null);
			const nextSessionDepth = requestedSessionDepth ?? sessionDepthRef.current;
			const nextInteractionScore = mode === 'refresh' ? FEED_INTERACTION_SCORE_REFRESH : FEED_INTERACTION_SCORE_INITIAL;
			const nextFatigueScore = mode === 'refresh' ? FEED_FATIGUE_SCORE_REFRESH : FEED_FATIGUE_SCORE_INITIAL;
			const nextNoveltyPreference = FEED_NOVELTY_PREFERENCE;

			const [planResult, tokenResult, homeFeedResult] = await Promise.allSettled([
				localFirst<PlanInfo>({
					key: `@wallet/plan:${actorId}`,
					fetcher: () => billingApi.getPlanInfo(actorId),
					staleMs: 24 * 60 * 60_000,
					force: mode === 'refresh',
					onLocalHit: (value) => setPlanInfo(value),
				}),
				localFirst({
					key: `@wallet/balance:${actorId}`,
					fetcher: () => billingApi.getTokenBalance(actorId),
					staleMs: 5 * 60_000,
					force: mode === 'refresh',
				}),
				localFirst({
					key: `@social/composedHomeFeed:MOBILE_HOME:${locale}:p1`,
					fetcher: () => socialApi.getComposedHomeFeed({
						page: 1,
						limit: 20,
						placement: 'MOBILE_HOME',
						language: locale,
						sessionDepth: nextSessionDepth,
						interactionScore: nextInteractionScore,
						fatigueScore: nextFatigueScore,
						noveltyPreference: nextNoveltyPreference,
					}),
					staleMs: 2 * 60_000,
					force: mode === 'refresh',
				}),
			]);

			if (planResult.status === 'fulfilled') {
				setPlanInfo(planResult.value);
			} else {
				setPlanInfo(null);
			}

			// tokenResult is fetched to warm the billing cache and surface auth
			// failures alongside the plan/feed lookups, but Home no longer renders
			// the balance directly (Wallet owns that surface).
			void tokenResult;

			if (homeFeedResult.status !== 'fulfilled') {
				throw homeFeedResult.reason;
			}

			const homeFeed = homeFeedResult.value;
			setHomeFeedCards(homeFeed.data || []);
			const resolvedSessionDepth = nextSessionDepth + (homeFeed.data?.length || 0);
			sessionDepthRef.current = resolvedSessionDepth;
		} catch (e: unknown) {
			const message = e instanceof Error ? e.message : null;
			setError(message ?? t('common.errorUnknown'));
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	}, [actorId, locale, t]);

	useEffect(() => {
		// Hydrate once per actor (effect re-runs only when actorId or the
		// stable `load` closure changes). Subsequent focus events don't refetch
		// the feed; pull-to-refresh is the explicit user gesture for new content.
		if (!actorId) return;
		void load('initial', 0);
	}, [actorId, load]);

	const plan = planInfo?.subscriptionPlan ?? 'FREE';
	const subscriptionBadge = useMemo(() => resolveSubscriptionBadge(plan, t), [plan, t]);

	const homeHeaderChips = useMemo<NonNullable<ContextualHeaderProps['chips']>>(() => [{
		key: 'subscription-type',
		icon: subscriptionBadge.icon,
		label: t('home.headerSubscriptionType'),
		value: subscriptionBadge.label,
		tone: subscriptionBadge.tone,
		active: false,
	}], [subscriptionBadge, t]);

	const headerOwnerId = 'HomeScreen:feed';
	const homeHeaderContent = useMemo(
		() => <CollectorLayerHeader title="common.brandWordmark" header={{ chips: homeHeaderChips }} />,
		[homeHeaderChips],
	);
	useHeaderOverlay({ ownerId: headerOwnerId, content: homeHeaderContent, priority: 10 });

	const feedTopInset = getGlobalTabPreContentInset(contentTopInset, screenHeight);
	const feedBottomInset = Math.round(Math.max(menuCollapsedVisualHeight + 12, 72));
	const pageHeight = screenHeight;

	const mapCardTypeLabel = useCallback((card: HomeFeedCard): string => {
		switch (card.type) {
			case 'SPONSORED_AD': return t('home.feedSponsored');
			case 'SYSTEM_EVENT': return t('home.feedSystemEvent');
			default: return t('home.feedUserPost');
		}
	}, [t]);

	const renderCard = useCallback(({ item }: { item: HomeFeedCard }) => {
		return (
			<FeedCard
				item={item}
				palette={palette}
				t={t}
				pageHeight={pageHeight}
				topInset={feedTopInset}
				bottomInset={feedBottomInset}
				typeLabel={mapCardTypeLabel(item)}
			/>
		);
	}, [feedBottomInset, feedTopInset, mapCardTypeLabel, pageHeight, palette, t]);

	const handleMomentumScrollEnd = useCallback((event: { nativeEvent: { contentOffset: { y: number } } }) => {
		const y = Math.max(0, event.nativeEvent.contentOffset.y);
		const rawIndex = Math.round(y / Math.max(1, pageHeight));
		const maxIndex = Math.max(0, homeFeedCards.length - 1);
		const clampedRaw = Math.max(0, Math.min(maxIndex, rawIndex));
		const prev = settledIndexRef.current;
		const next = Math.max(prev - 1, Math.min(prev + 1, clampedRaw));

		if (next !== clampedRaw && listRef.current) {
			listRef.current.scrollToOffset({
				offset: next * pageHeight,
				animated: true,
			});
		}

		settledIndexRef.current = next;
	}, [pageHeight, homeFeedCards.length]);

	return (
		<TabScreen respectLayerSpacing={false}>
			<ContentTransition loading={loading} style={styles.list}>
				{error && homeFeedCards.length === 0 ? (
					<View style={[styles.errorWrap, { paddingTop: feedTopInset, paddingBottom: feedBottomInset }]}>
						<ServiceErrorCard error={error} onRetry={() => load('initial', 0)} />
					</View>
				) : homeFeedCards.length === 0 ? (
					<View style={[styles.emptyWrap, { paddingTop: feedTopInset, paddingBottom: feedBottomInset }]}>
						<TabWelcome content={homeWelcome} />
					</View>
				) : (
					<FlatList
						ref={listRef}
						data={homeFeedCards}
						keyExtractor={(item) => item.id}
						renderItem={renderCard}
						pagingEnabled
						snapToInterval={pageHeight}
						snapToAlignment="start"
						disableIntervalMomentum
						decelerationRate="fast"
						showsVerticalScrollIndicator={false}
						contentContainerStyle={FEED_CONTENT_CONTAINER_STYLE}
						initialNumToRender={FEED_INITIAL_NUM_TO_RENDER}
						maxToRenderPerBatch={FEED_MAX_TO_RENDER_PER_BATCH}
						windowSize={FEED_WINDOW_SIZE}
						removeClippedSubviews
						onMomentumScrollEnd={handleMomentumScrollEnd}
						refreshControl={
							<RefreshControl
								refreshing={refreshing}
								onRefresh={() => load('refresh')}
								tintColor={palette.accentGold}
								colors={[palette.accentGold]}
							/>
						}
						style={styles.list}
					/>
				)}
			</ContentTransition>
		</TabScreen>
	);
}

const styles = StyleSheet.create({
	list: {
		flex: 1,
	},
	page: {
		width: '100%',
		paddingHorizontal: 0,
		paddingTop: 0,
		paddingBottom: 0,
	},
	card: {
		flex: 1,
		backgroundColor: 'transparent',
		borderWidth: 0,
		justifyContent: 'flex-start',
	},
	publisherRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		marginBottom: 8,
		paddingHorizontal: 16,
	},
	avatar: {
		width: 34,
		height: 34,
		borderRadius: 999,
	},
	avatarFallback: {
		alignItems: 'center',
		justifyContent: 'center',
	},
	publisherMeta: {
		flex: 1,
		minWidth: 0,
	},
	publisherName: {
		fontSize: 14,
		fontWeight: '700',
		lineHeight: 18,
	},
	publisherType: {
		fontSize: 11,
		lineHeight: 14,
	},
	mediaWrap: {
		flex: 1,
		minHeight: 180,
		overflow: 'hidden',
		borderRadius: 14,
		backgroundColor: 'transparent',
	},
	media: {
		width: '100%',
		height: '100%',
	},
	mediaFallback: {
		alignItems: 'center',
		justifyContent: 'center',
	},
	mediaSystemFallback: {
		alignItems: 'center',
		justifyContent: 'center',
		overflow: 'hidden',
	},
	mediaHaloPrimary: {
		position: 'absolute',
		top: '-20%',
		left: '-25%',
		width: '90%',
		height: '90%',
		borderRadius: 9999,
		opacity: 0.9,
	},
	mediaHaloAccent: {
		position: 'absolute',
		bottom: '-25%',
		right: '-20%',
		width: '85%',
		height: '85%',
		borderRadius: 9999,
		opacity: 0.9,
	},
	mediaWordmark: {
		width: '70%',
		height: 80,
	},
	captionBlock: {
		paddingHorizontal: 16,
		paddingTop: 10,
		paddingBottom: 10,
		gap: 6,
	},
	captionText: {
		fontSize: 12.8,
		lineHeight: 18,
		textShadowColor: 'rgba(0,0,0,0.18)',
		textShadowRadius: 2,
		textShadowOffset: { width: 0, height: 1 },
	},
	readMoreText: {
		fontSize: 12,
		fontWeight: '700',
	},
	errorWrap: {
		flex: 1,
		paddingHorizontal: 20,
		justifyContent: 'center',
	},
	emptyWrap: {
		flex: 1,
		paddingHorizontal: 20,
		justifyContent: 'center',
	},
});

