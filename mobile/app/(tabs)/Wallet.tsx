import { Colors, Fonts, withAlpha } from '@/constants/globals';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { billingApi } from '@collexionis/lib';
import type { BillingPlanInfo, BillingTokenBalance, BillingTokenTransaction } from '@collexionis/lib';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
	const { user } = useAuth();
	const actorId = (user as any)?.actorId || user?.id || '';
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [balance, setBalance] = useState<BillingTokenBalance | null>(null);
	const [plan, setPlan] = useState<BillingPlanInfo | null>(null);
	const [history, setHistory] = useState<BillingTokenTransaction[]>([]);

	const load = useCallback(
		async (mode: 'initial' | 'refresh' = 'refresh') => {
			if (!actorId) {
				setLoading(false);
				return;
			}
			try {
				if (mode === 'initial') setLoading(true);
				else setRefreshing(true);
				setError(null);
				const [b, p, h] = await Promise.all([
					billingApi.getTokenBalance(actorId).catch(() => null),
					billingApi.getPlanInfo(actorId).catch(() => null),
					billingApi.getTokenHistory(actorId).catch(() => [] as BillingTokenTransaction[]),
				]);
				setBalance(b);
				setPlan(p);
				setHistory(Array.isArray(h) ? h : []);
			} catch (e) {
				setError(e instanceof Error ? e.message : 'No se pudo cargar la billetera');
			} finally {
				if (mode === 'initial') setLoading(false);
				setRefreshing(false);
			}
		},
		[actorId],
	);

	useEffect(() => {
		void load('initial');
	}, [load]);

	const resolvedPlan = plan?.subscriptionPlan ?? 'FREE';
	const planChipIcon: 'rocket' | 'diamond' | 'planet' = resolvedPlan === 'PRO' ? 'rocket' : resolvedPlan === 'PLUS' ? 'diamond' : 'planet';
	const planChipTone = resolvedPlan === 'PRO' ? 'success' : resolvedPlan === 'PLUS' ? 'cta' : 'info';

	const walletChips = [
		{ key: 'balance', icon: 'wallet' as const, label: 'Tokens', value: balance?.balance ?? 0, tone: 'cta' as const },
		{ key: 'plan', icon: planChipIcon, label: 'Plan', value: resolvedPlan, tone: planChipTone as 'info' | 'cta' | 'success' },
		{ key: 'history', icon: 'time' as const, label: 'Movs.', value: history.length, tone: 'info' as const },
	];

	return (
		<ApiDataTab
			title="menu.items.Wallet"
			loading={loading}
			refreshing={refreshing}
			error={error}
			onRefresh={() => void load('refresh')}
			header={{ chips: walletChips }}
		>
			<View style={styles.heroCard}>
				<ThemedText style={styles.eyebrow}>SALDO DE TOKENS</ThemedText>
				<ThemedText style={styles.heroValue}>{balance?.balance ?? 0}</ThemedText>
				<View style={styles.rule} />
				<ThemedText style={styles.heroMeta}>
					{plan?.subscriptionPlan ?? 'FREE'}
					{plan?.subscriptionStatus ? `  ·  ${plan.subscriptionStatus}` : ''}
				</ThemedText>
			</View>

			{plan?.config?.monthlyTokenGrant ? (
				<View style={styles.card}>
					<ThemedText style={styles.eyebrow}>BENEFICIO MENSUAL</ThemedText>
					<ThemedText style={styles.cardValue}>{plan.config.monthlyTokenGrant} tokens</ThemedText>
				</View>
			) : null}

			{history.length > 0 ? (
				<View style={styles.ledger}>
					<ThemedText style={styles.eyebrow}>MOVIMIENTOS</ThemedText>
					{history.slice(0, 30).map((tx, idx) => (
						<View key={tx.id} style={[styles.row, idx === 0 && styles.rowFirst]}>
							<View style={{ flex: 1 }}>
								<ThemedText style={styles.rowTitle} numberOfLines={1}>
									{tx.kind}
								</ThemedText>
								{tx.description ? (
									<ThemedText style={styles.rowMeta} numberOfLines={1}>
										{tx.description}
									</ThemedText>
								) : null}
							</View>
							<ThemedText
								style={[
									styles.rowDelta,
									{ color: tx.delta >= 0 ? Colors.petrolio.collectorSuccess : Colors.petrolio.collectorDanger },
								]}
							>
								{tx.delta >= 0 ? '+' : ''}
								{tx.delta}
							</ThemedText>
						</View>
					))}
				</View>
			) : null}
		</ApiDataTab>
	);
}

const styles = StyleSheet.create({
	heroCard: {
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: withAlpha(Colors.petrolio.accentGold, 0.35),
		backgroundColor: withAlpha(Colors.petrolio.accentGold, 0.04),
		borderRadius: 14,
		paddingVertical: 22,
		paddingHorizontal: 20,
		gap: 6,
		marginBottom: 14,
	},
	heroValue: {
		fontFamily: Fonts.serif,
		fontSize: 44,
		lineHeight: 48,
		color: Colors.petrolio.ivoryWhite,
		fontVariant: ['tabular-nums'],
		letterSpacing: 0.5,
	},
	heroMeta: {
		fontSize: 11,
		letterSpacing: 1.2,
		color: Colors.petrolio.textSecondary,
		opacity: 0.85,
	},
	rule: {
		marginTop: 4,
		marginBottom: 6,
		width: 32,
		height: 1,
		backgroundColor: withAlpha(Colors.petrolio.accentGold, 0.6),
	},
	card: {
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: withAlpha(Colors.petrolio.ivoryWhite, 0.14),
		borderRadius: 12,
		paddingVertical: 14,
		paddingHorizontal: 16,
		gap: 4,
		marginBottom: 12,
	},
	cardValue: {
		fontFamily: Fonts.serif,
		fontSize: 22,
		color: Colors.petrolio.ivoryWhite,
		letterSpacing: 0.2,
	},
	ledger: {
		marginTop: 4,
		paddingTop: 8,
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingVertical: 12,
		paddingHorizontal: 4,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: withAlpha(Colors.petrolio.ivoryWhite, 0.1),
		gap: 12,
	},
	rowFirst: {
		borderTopWidth: 0,
	},
	rowTitle: {
		fontSize: 13,
		fontWeight: '600',
		color: Colors.petrolio.ivoryWhite,
		letterSpacing: 0.2,
	},
	rowMeta: {
		fontSize: 11,
		color: Colors.petrolio.textSecondary,
		opacity: 0.8,
		marginTop: 2,
	},
	rowDelta: {
		fontSize: 14,
		fontWeight: '700',
		fontVariant: ['tabular-nums'],
		letterSpacing: 0.3,
	},
	eyebrow: {
		fontSize: 10,
		letterSpacing: 2,
		fontWeight: '600',
		color: Colors.petrolio.textSecondary,
		opacity: 0.75,
		marginBottom: 8,
	},
});
