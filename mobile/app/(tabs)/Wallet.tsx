import { Colors, Fonts, withAlpha } from '@/constants/globals';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { billingApi } from '@collexionis/lib';
import type { BillingPlanInfo, BillingTokenBalance, BillingTokenTransaction } from '@collexionis/lib';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { analytics } from '@/utils/analytics';
import { localFirst, loadLocalSnapshot } from '@/utils/local-first-cache';

// Sandbox flag for closed-testing: when true, upgrade CTAs are disabled
// and shown as "Modo prueba" to avoid real-money flow during beta. Flip to
// 'false' once Stripe live is wired and we are ready to monetize.
const BILLING_SANDBOX = String(process.env.EXPO_PUBLIC_BILLING_SANDBOX ?? 'true').toLowerCase() !== 'false';
const CHECKOUT_SUCCESS_URL = process.env.EXPO_PUBLIC_BILLING_SUCCESS_URL || 'https://collexionis.com/billing/success';
const CHECKOUT_CANCEL_URL = process.env.EXPO_PUBLIC_BILLING_CANCEL_URL || 'https://collexionis.com/billing/cancel';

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
				// Plan Maestro 2026 §3.5 — local-first: en cold-start (initial)
				// pintamos desde disco al instante (onLocalHit) y dejamos que
				// la red revalide en background. En refresh forzamos red.
				const force = mode === 'refresh';
				const [b, p, h] = await Promise.all([
					localFirst<BillingTokenBalance>({
						key: `@wallet/balance:${actorId}`,
						fetcher: () => billingApi.getTokenBalance(actorId),
						staleMs: 5 * 60_000,
						force,
						onLocalHit: (value) => setBalance(value),
					}).catch(() => null),
					localFirst<BillingPlanInfo>({
						key: `@wallet/plan:${actorId}`,
						fetcher: () => billingApi.getPlanInfo(actorId),
						staleMs: 24 * 60 * 60_000,
						force,
						onLocalHit: (value) => setPlan(value),
					}).catch(() => null),
					localFirst<BillingTokenTransaction[]>({
						key: `@wallet/history:${actorId}`,
						fetcher: () => billingApi.getTokenHistory(actorId),
						staleMs: 5 * 60_000,
						force,
						onLocalHit: (value) =>
							setHistory(Array.isArray(value) ? value : []),
					}).catch(() => [] as BillingTokenTransaction[]),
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

	// Cold-start: pinta inmediato desde disco antes incluso de iniciar load().
	// Si no hay snapshot, load('initial') sigue su flujo normal.
	useEffect(() => {
		if (!actorId) return;
		void (async () => {
			const [bSnap, pSnap, hSnap] = await Promise.all([
				loadLocalSnapshot<BillingTokenBalance>(`@wallet/balance:${actorId}`),
				loadLocalSnapshot<BillingPlanInfo>(`@wallet/plan:${actorId}`),
				loadLocalSnapshot<BillingTokenTransaction[]>(`@wallet/history:${actorId}`),
			]);
			if (bSnap) setBalance(bSnap.value);
			if (pSnap) setPlan(pSnap.value);
			if (hSnap && Array.isArray(hSnap.value)) setHistory(hSnap.value);
			if (bSnap || pSnap || hSnap) setLoading(false);
		})();
	}, [actorId]);

	useEffect(() => {
		void load('initial');
	}, [load]);

	const openCheckout = useCallback(
		async (plan: 'PLUS' | 'PRO', interval: 'month' | 'year') => {
			analytics.track('tokens_purchase_started', { plan, interval, sandbox: BILLING_SANDBOX });
			if (BILLING_SANDBOX) {
				Alert.alert(
					'Modo prueba',
					'Estamos en beta cerrada. La compra real se habilitará al pasar a producción. Tu interés ya quedó registrado.',
				);
				return;
			}
			try {
				const session = await billingApi.createCheckout(
					plan as any,
					interval,
					CHECKOUT_SUCCESS_URL,
					CHECKOUT_CANCEL_URL,
				);
				if (session?.url) {
					await Linking.openURL(session.url);
				}
			} catch (e) {
				Alert.alert('No se pudo iniciar el pago', e instanceof Error ? e.message : 'Intenta de nuevo en un momento.');
			}
		},
		[],
	);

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

			{/* Upgrade CTAs — Plan Maestro 2026. Hidden behind BILLING_SANDBOX
			    until Stripe live is wired; the CTA still emits analytics so we
			    can measure intent during the closed-testing cohort. */}
			<View style={styles.ctaGroup}>
				{BILLING_SANDBOX ? (
					<View style={styles.sandboxPill}>
						<ThemedText style={styles.sandboxPillText}>MODO PRUEBA · BETA</ThemedText>
					</View>
				) : null}
				{resolvedPlan !== 'PRO' ? (
					<Pressable
						style={({ pressed }) => [styles.ctaPrimary, pressed && styles.ctaPressed]}
						onPress={() => void openCheckout('PRO', 'month')}
					>
						<ThemedText style={styles.ctaPrimaryText}>Mejorar a PRO</ThemedText>
						<ThemedText style={styles.ctaSubText}>Tokens mensuales + ventajas de coleccionista</ThemedText>
					</Pressable>
				) : null}
				{resolvedPlan === 'FREE' ? (
					<Pressable
						style={({ pressed }) => [styles.ctaSecondary, pressed && styles.ctaPressed]}
						onPress={() => void openCheckout('PLUS', 'month')}
					>
						<ThemedText style={styles.ctaSecondaryText}>Probar PLUS</ThemedText>
					</Pressable>
				) : null}
			</View>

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
	ctaGroup: {
		marginTop: 6,
		marginBottom: 14,
		gap: 10,
	},
	sandboxPill: {
		alignSelf: 'flex-start',
		paddingHorizontal: 10,
		paddingVertical: 4,
		borderRadius: 999,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: withAlpha(Colors.petrolio.accentGold, 0.5),
		backgroundColor: withAlpha(Colors.petrolio.accentGold, 0.08),
	},
	sandboxPillText: {
		fontSize: 9.5,
		letterSpacing: 1.6,
		fontWeight: '700',
		color: Colors.petrolio.accentGold,
	},
	ctaPrimary: {
		borderRadius: 14,
		paddingVertical: 16,
		paddingHorizontal: 18,
		backgroundColor: withAlpha(Colors.petrolio.accentGold, 0.18),
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: withAlpha(Colors.petrolio.accentGold, 0.55),
		gap: 4,
	},
	ctaPrimaryText: {
		fontFamily: Fonts.serif,
		fontSize: 17,
		color: Colors.petrolio.ivoryWhite,
		letterSpacing: 0.3,
	},
	ctaSubText: {
		fontSize: 11,
		color: Colors.petrolio.textSecondary,
		opacity: 0.85,
		letterSpacing: 0.2,
	},
	ctaSecondary: {
		borderRadius: 14,
		paddingVertical: 12,
		paddingHorizontal: 18,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: withAlpha(Colors.petrolio.ivoryWhite, 0.18),
	},
	ctaSecondaryText: {
		fontSize: 13,
		color: Colors.petrolio.ivoryWhite,
		letterSpacing: 0.3,
	},
	ctaPressed: {
		opacity: 0.7,
	},
});
