import { AdSlotBanner } from '@/components/ads/AdSlotBanner';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { withAlpha } from '@/constants/globals';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { billingApi, socialApi } from '@collexionis/lib';
import type { HomeFeedCard, PlanInfo, TokenBalance } from '@collexionis/lib';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';

function daysUntil(isoDate: string | null | undefined): number {
	if (!isoDate) return 0;
	const diff = new Date(isoDate).getTime() - Date.now();
	return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export default function HomeScreen() {
	const { actorId, user } = useAuth();
	const { t } = useI18n();
	const palette = useThemePalette();
	const router = useRouter();

	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [planInfo, setPlanInfo] = useState<PlanInfo | null>(null);
	const [tokenBalance, setTokenBalance] = useState<TokenBalance | null>(null);
	const [homeFeedCards, setHomeFeedCards] = useState<HomeFeedCard[]>([]);
	const [feedVariant, setFeedVariant] = useState<'A' | 'B' | null>(null);
	const [adLoadRatio, setAdLoadRatio] = useState(0);
	const [sessionDepth, setSessionDepth] = useState(0);

	const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
		if (!actorId) {
			setLoading(false);
			return;
		}
		try {
			if (mode === 'initial') setLoading(true); else setRefreshing(true);
			setError(null);
			const nextInteractionScore = mode === 'refresh' ? 0.78 : 0.72;
			const nextFatigueScore = mode === 'refresh' ? 0.34 : 0.26;
			const nextNoveltyPreference = 0.82;

			const [plan, tokens, homeFeed] = await Promise.all([
				billingApi.getPlanInfo(actorId),
				billingApi.getTokenBalance(actorId),
				socialApi.getComposedHomeFeed({
					page: 1,
					limit: 20,
					placement: 'MOBILE_HOME',
					countryCode: ((user as any)?.countryCode as string | undefined) || undefined,
					language: ((user as any)?.language as string | undefined) || 'es',
					sessionDepth,
					interactionScore: nextInteractionScore,
					fatigueScore: nextFatigueScore,
					noveltyPreference: nextNoveltyPreference,
				}),
			]);
			setPlanInfo(plan);
			setTokenBalance(tokens);
			setHomeFeedCards(homeFeed.data || []);
			setFeedVariant(homeFeed.meta?.policy?.variant || null);
			setAdLoadRatio(homeFeed.meta?.adLoadRatio || 0);
			setSessionDepth((prev) => prev + (homeFeed.data?.length || 0));
		} catch (e: any) {
			setError(e?.message ?? 'Error');
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	}, [actorId, sessionDepth, user]);

	useEffect(() => { load('initial'); }, [load]);

	const plan = planInfo?.subscriptionPlan ?? 'FREE';
	const countryCode = (user as any)?.countryCode ?? null;
	const trialDays = daysUntil(planInfo?.trialEndsAt);
	const showTrialBanner = planInfo?.isInTrial && trialDays > 0;

	const { unreadCount } = useNotifications();
	const homeHeaderChips = useMemo(() => {
		const chips: Array<{
			key: string;
			icon: 'wallet' | 'star' | 'notifications';
			label: string;
			value?: string | number;
			tone?: 'info' | 'cta' | 'warn' | 'success';
			onPress?: () => void;
		}> = [
			{
				key: 'wallet',
				icon: 'wallet',
				label: 'Tokens',
				value: tokenBalance?.balance ?? 0,
				tone: 'cta',
				onPress: () => router.navigate('/(tabs)/Wallet' as never),
			},
			{
				key: 'plan',
				icon: 'star',
				label: 'Plan',
				value: plan,
				tone: plan === 'FREE' ? 'info' : 'success',
				onPress: () => router.navigate('/(tabs)/Wallet' as never),
			},
		];
		if (unreadCount > 0) {
			chips.push({
				key: 'unread',
				icon: 'notifications',
				label: 'Alertas',
				value: unreadCount,
				tone: 'warn',
				onPress: () => router.navigate('/(tabs)/Notifications' as never),
			});
		}
		return chips;
	}, [tokenBalance?.balance, plan, unreadCount, t, router]);

	const s = StyleSheet.create({
		trialBanner: {
			backgroundColor: withAlpha(palette.primary, 0.12),
			borderColor: withAlpha(palette.primary, 0.35),
		},
		trialText: { color: palette.primary },
		trialBtn: { backgroundColor: palette.primary },
		trialBtnText: { color: palette.primaryForeground ?? '#fff' },
		planCard: {
			backgroundColor: withAlpha(palette.collectorSurface, 0.85),
			borderColor: withAlpha(palette.primary, 0.2),
		},
		planTitle: { color: withAlpha(palette.text, 0.55) },
		planValue: { color: palette.text },
		tokenText: { color: palette.primary },
		upgradeText: { color: withAlpha(palette.text, 0.65) },
		upgradeBtn: {
			backgroundColor: withAlpha(palette.primary, 0.1),
			borderColor: withAlpha(palette.primary, 0.3),
		},
		upgradeBtnText: { color: palette.primary },
		feedMetaWrap: {
			marginHorizontal: 14,
			paddingVertical: 6,
		},
		feedMetaText: {
			color: withAlpha(palette.text, 0.58),
			fontSize: 12,
		},
		cardWrap: {
			marginHorizontal: 14,
			borderRadius: 12,
			borderWidth: 1,
			padding: 12,
			gap: 6,
		},
		userCard: {
			backgroundColor: withAlpha(palette.collectorSurface, 0.78),
			borderColor: withAlpha(palette.text, 0.12),
		},
		systemCard: {
			backgroundColor: withAlpha(palette.primary, 0.08),
			borderColor: withAlpha(palette.primary, 0.25),
		},
		sponsoredCard: {
			backgroundColor: withAlpha(palette.collectorAccent, 0.12),
			borderColor: withAlpha(palette.collectorAccent, 0.34),
		},
		cardTypeText: {
			fontSize: 11,
			fontWeight: '700',
			letterSpacing: 0.35,
			textTransform: 'uppercase',
			color: withAlpha(palette.text, 0.62),
		},
		cardTitleText: {
			fontSize: 14,
			fontWeight: '700',
			color: palette.text,
		},
		cardBodyText: {
			fontSize: 13,
			lineHeight: 18,
			color: withAlpha(palette.text, 0.78),
		},
	});

	const mapCardTypeLabel = (card: HomeFeedCard): string => {
		switch (card.type) {
			case 'SPONSORED_AD':
				return t('home.feedSponsored');
			case 'SYSTEM_EVENT':
				return t('home.feedSystemEvent');
			default:
				return t('home.feedUserPost');
		}
	};

	const renderFeedCard = (card: HomeFeedCard) => {
		const styleByType =
			card.type === 'SPONSORED_AD'
				? s.sponsoredCard
				: card.type === 'SYSTEM_EVENT'
					? s.systemCard
					: s.userCard;

		if (card.type === 'USER_POST') {
			return (
				<View key={card.id} style={[s.cardWrap, styleByType]}>
					<Text style={s.cardTypeText}>{mapCardTypeLabel(card)}</Text>
					{card.payload.title ? <Text style={s.cardTitleText}>{String(card.payload.title ?? '')}</Text> : null}
					<Text style={s.cardBodyText}>{card.payload.content}</Text>
				</View>
			);
		}

		if (card.type === 'SYSTEM_EVENT') {
			return (
				<View key={card.id} style={[s.cardWrap, styleByType]}>
					<Text style={s.cardTypeText}>{mapCardTypeLabel(card)}</Text>
					{card.payload.title ? <Text style={s.cardTitleText}>{String(card.payload.title ?? '')}</Text> : null}
					<Text style={s.cardBodyText}>{card.payload.renderedBody}</Text>
				</View>
			);
		}

		return (
			<View key={card.id} style={[s.cardWrap, styleByType]}>
				<Text style={s.cardTypeText}>{mapCardTypeLabel(card)}</Text>
				<Text style={s.cardTitleText}>{String(card.payload.title ?? '')}</Text>
				{card.payload.body ? <Text style={s.cardBodyText}>{String(card.payload.body)}</Text> : null}
			</View>
		);
	};

	return (
		<ApiDataTab
			title="menu.items.Home"
			loading={loading}
			refreshing={refreshing}
			error={error}
			onRefresh={() => load('refresh')}
			contentContainerStyle={{ gap: 14, paddingBottom: 32 }}
			header={{
				chips: homeHeaderChips,
			}}
		>
			{/* Trial countdown banner */}
			{showTrialBanner ? (
				<View style={[styles.trialBanner, s.trialBanner]}>
					<Text style={[styles.trialText, s.trialText]}>
						{t('home.trialBanner', { days: trialDays })}
					</Text>
					<Pressable
						style={[styles.trialBtn, s.trialBtn]}
						onPress={() => router.navigate('/(tabs)/Wallet' as never)}
					>
						<Text style={[styles.trialBtnText, s.trialBtnText]}>
							{t('home.activatePlan')}
						</Text>
					</Pressable>
				</View>
			) : null}

			{/* Plan + token balance card */}
			{planInfo ? (
				<View style={[styles.planCard, s.planCard]}>
					<View style={styles.planRow}>
						<View style={styles.planItem}>
							<Text style={[styles.planTitle, s.planTitle]}>
								{t('home.subscriptionSection')}
							</Text>
							<Text style={[styles.planValue, s.planValue]}>{plan}</Text>
						</View>
						<View style={styles.planItem}>
							<Text style={[styles.planTitle, s.planTitle]}>
								{t('home.tokenBalance', { count: 0 })}
							</Text>
							<Text style={[styles.tokenText, s.tokenText]}>
								{t('home.tokenBalance', { count: Number(tokenBalance?.balance ?? 0) })}
							</Text>
						</View>
					</View>
					{plan === 'FREE' ? (
						<View style={styles.upgradeRow}>
							<Text style={[styles.upgradeText, s.upgradeText]}>
								{t('home.upgradePrompt')}
							</Text>
							<Pressable
								style={[styles.upgradeBtn, s.upgradeBtn]}
								onPress={() => router.navigate('/(tabs)/Wallet' as never)}
							>
								<Text style={[styles.upgradeBtnText, s.upgradeBtnText]}>
									{t('home.activatePlan')}
								</Text>
							</Pressable>
						</View>
					) : null}
				</View>
			) : null}

			{/* Ad slot */}
			<AdSlotBanner
				placement="MOBILE_HOME"
				actorId={actorId}
				countryCode={countryCode}
				plan={plan}
				style={styles.adSlot}
			/>

			<View style={s.feedMetaWrap}>
				<Text style={s.feedMetaText}>
					{t('home.feedMixMeta', {
						variant: feedVariant || 'N/A',
						adLoad: `${Math.round(adLoadRatio * 100)}%`,
					})}
				</Text>
			</View>

			{homeFeedCards.slice(0, 8).map(renderFeedCard)}
		</ApiDataTab>
	);
}

const styles = StyleSheet.create({
	trialBanner: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		borderWidth: 1,
		borderRadius: 12,
		paddingHorizontal: 14,
		paddingVertical: 10,
		marginHorizontal: 14,
	},
	trialText: {
		fontSize: 13,
		fontWeight: '500',
		flex: 1,
	},
	trialBtn: {
		borderRadius: 8,
		paddingHorizontal: 12,
		paddingVertical: 6,
		marginLeft: 8,
	},
	trialBtnText: {
		fontSize: 12,
		fontWeight: '600',
	},
	planCard: {
		borderWidth: 1,
		borderRadius: 14,
		marginHorizontal: 14,
		padding: 14,
		gap: 10,
	},
	planRow: {
		flexDirection: 'row',
		gap: 20,
	},
	planItem: {
		flex: 1,
		gap: 2,
	},
	planTitle: {
		fontSize: 11,
		letterSpacing: 0.4,
		textTransform: 'uppercase',
	},
	planValue: {
		fontSize: 15,
		fontWeight: '700',
	},
	tokenText: {
		fontSize: 15,
		fontWeight: '700',
	},
	upgradeRow: {
		gap: 8,
	},
	upgradeText: {
		fontSize: 12,
	},
	upgradeBtn: {
		alignSelf: 'flex-start',
		borderWidth: 1,
		borderRadius: 8,
		paddingHorizontal: 12,
		paddingVertical: 6,
	},
	upgradeBtnText: {
		fontSize: 12,
		fontWeight: '600',
	},
	adSlot: {
		marginHorizontal: 14,
	},
});

