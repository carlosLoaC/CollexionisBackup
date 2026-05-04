import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { TabScreen } from '@/components/ui/TabScreen';
import { TabLoadingState } from '@/components/ui/TabLoadingState';
import { ServiceErrorCard } from '@/components/ui/ServiceErrorCard';
import { withAlpha } from '@/constants/globals';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { billingApi, socialApi } from '@collexionis/lib';
import type { HomeFeedCard, PlanInfo, TokenBalance } from '@collexionis/lib';
import type { ComponentProps } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

function clamp(value: number, min: number, max: number) {
	return Math.max(min, Math.min(max, value));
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
	const p = card.payload as any;
	return String(
		p.authorName ??
		p.publisherName ??
		p.username ??
		p.displayName ??
		p.author ??
		t('home.feedUnknownPublisher'),
	);
}

function resolveMediaUrl(card: HomeFeedCard): string | null {
	const p = card.payload as any;
	const value = p.imageUrl ?? p.mediaUrl ?? p.coverUrl ?? p.thumbnailUrl ?? null;
	if (!value) return null;
	const asString = String(value).trim();
	return asString.length > 0 ? asString : null;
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

function FeedCard({ item, palette, t, pageHeight, topInset, bottomInset, typeLabel }: FeedCardProps) {
	const [expanded, setExpanded] = useState(false);
	const p = item.payload as any;
	const publisher = resolvePublisherName(item, t);
	const mediaUrl = resolveMediaUrl(item);
	const avatarUrl = String(p.avatarUrl ?? p.authorAvatarUrl ?? p.publisherAvatarUrl ?? '').trim();
	const body = String(
		item.type === 'SYSTEM_EVENT'
			? (p.renderedBody ?? p.body ?? p.content ?? '')
			: item.type === 'SPONSORED_AD'
				? (p.body ?? p.content ?? '')
				: (p.content ?? p.body ?? ''),
	);
	const title = String(p.title ?? '').trim();
	const caption = [title, body].filter(Boolean).join('\n\n').trim();
	const isLong = caption.length > 180;

	return (
		<View style={[styles.page, { height: pageHeight, paddingTop: topInset, paddingBottom: bottomInset }]}>
			<View style={styles.card}>
				<View style={styles.publisherRow}>
					{avatarUrl ? (
						<Image source={{ uri: avatarUrl }} style={styles.avatar} resizeMode="cover" />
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
						<Image source={{ uri: mediaUrl }} style={styles.media} resizeMode="cover" />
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

export default function HomeScreen() {
	const { actorId, user } = useAuth();
	const { t } = useI18n();
	const palette = useThemePalette();
	const { contentTopInset, menuCollapsedVisualHeight, screenHeight } = useTabLayer();

	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [planInfo, setPlanInfo] = useState<PlanInfo | null>(null);
	const [tokenBalance, setTokenBalance] = useState<TokenBalance | null>(null);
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
			const nextInteractionScore = mode === 'refresh' ? 0.78 : 0.72;
			const nextFatigueScore = mode === 'refresh' ? 0.34 : 0.26;
			const nextNoveltyPreference = 0.82;

			const [planResult, tokenResult, homeFeedResult] = await Promise.allSettled([
				billingApi.getPlanInfo(actorId),
				billingApi.getTokenBalance(actorId),
				socialApi.getComposedHomeFeed({
					page: 1,
					limit: 20,
					placement: 'MOBILE_HOME',
					countryCode: ((user as any)?.countryCode as string | undefined) || undefined,
					language: ((user as any)?.language as string | undefined) || 'es',
					sessionDepth: nextSessionDepth,
					interactionScore: nextInteractionScore,
					fatigueScore: nextFatigueScore,
					noveltyPreference: nextNoveltyPreference,
				}),
			]);

			if (planResult.status === 'fulfilled') {
				setPlanInfo(planResult.value);
			} else {
				setPlanInfo(null);
			}

			if (tokenResult.status === 'fulfilled') {
				setTokenBalance(tokenResult.value);
			} else {
				setTokenBalance(null);
			}

			if (homeFeedResult.status !== 'fulfilled') {
				throw homeFeedResult.reason;
			}

			const homeFeed = homeFeedResult.value;
			setHomeFeedCards(homeFeed.data || []);
			const resolvedSessionDepth = nextSessionDepth + (homeFeed.data?.length || 0);
			sessionDepthRef.current = resolvedSessionDepth;
		} catch (e: any) {
			setError(e?.message ?? t('common.errorUnknown'));
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	}, [actorId, t, user]);

	useEffect(() => {
		void load('initial', 0);
	}, [load]);

	const plan = planInfo?.subscriptionPlan ?? 'FREE';
	const subscriptionBadge = useMemo(() => resolveSubscriptionBadge(plan, t), [plan, t]);

	const homeHeaderChips = useMemo(() => [{
		key: 'subscription-type',
		icon: subscriptionBadge.icon,
		label: t('home.headerSubscriptionType'),
		value: subscriptionBadge.label,
		tone: subscriptionBadge.tone,
		active: false,
	}] as const, [subscriptionBadge, t]);

	const headerOwnerId = 'HomeScreen:feed';
	const homeHeaderContent = useMemo(
		() => <CollectorLayerHeader title="menu.items.Home" header={{ chips: homeHeaderChips as any }} />,
		[homeHeaderChips],
	);
	useHeaderOverlay({ ownerId: headerOwnerId, content: homeHeaderContent, priority: 20 });

	// Use one vertical anchor from the layer context to avoid double top compensation.
	// Keep Home content below layer-2 top transparency for consistent legibility.
	const feedTopInset = Math.round(clamp(contentTopInset + 6, 82, 126));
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

	if (loading) {
		return <TabLoadingState />;
	}

	if (error && homeFeedCards.length === 0) {
		return (
			<TabScreen respectLayerSpacing={false}>
				<View style={[styles.errorWrap, { paddingTop: feedTopInset, paddingBottom: feedBottomInset }]}>
					<ServiceErrorCard error={error} onRetry={() => load('initial', 0)} />
				</View>
			</TabScreen>
		);
	}

	return (
		<TabScreen respectLayerSpacing={false}>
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
				contentContainerStyle={{ paddingTop: 0, paddingBottom: 0 }}
				onMomentumScrollEnd={(event) => {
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
				}}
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
});

