import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { formatItemNumber } from '@/utils/format-item-number';
import { Role, tradingApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

type TransactionCase = {
	id: string;
	createdAt?: string;
	assetType: 'collection' | 'item';
	name: string;
	tagOrCollection?: string;
	itemNumber?: string;
	status: string;
	direction: 'sender' | 'receiver' | 'system';
	directionLabel: string;
	canConfirm?: boolean;
	raw: any;
};

type TransactionDetailLine = {
	id: string;
	label: string;
	direction: 'sent' | 'received' | 'movement';
	isMoney?: boolean;
};

function toSimpleStatus(status: string | undefined) {
	const normalized = String(status || '').toUpperCase();
	return normalized === 'COMPLETED' ? 'COMPLETE' : 'PENDING';
}

function formatMoney(amount: number, locale: string, currency = 'USD') {
	if (!Number.isFinite(amount) || amount <= 0) return null;
	return new Intl.NumberFormat(locale || 'en', {
		style: 'currency',
		currency,
		maximumFractionDigits: 2,
	}).format(amount);
}

function buildTransactionDetailLines(tx: any, locale: string, viewerUserId?: string): TransactionDetailLine[] {
	const lines: TransactionDetailLine[] = [];
	const viewerPerspective = String(tx?.viewerPerspective || '').toLowerCase();
	const isSender = viewerPerspective === 'sender';
	const isReceiver = viewerPerspective === 'receiver';

	const transferRows = Array.isArray(tx?.transfers) ? tx.transfers : [];
	transferRows.forEach((transfer: any, index: number) => {
		const detail = transfer?.assetDetail;
		const isCollection = detail?.type === 'collection';
		const itemNumber = formatItemNumber(detail?.itemNumber) || undefined;
		const title = isCollection
			? String(detail?.name || 'Coleccion')
			: `${itemNumber ? `${itemNumber} · ` : ''}${String(detail?.name || 'Item')}`;
		const secondary = isCollection
			? String(detail?.tagName || 'Sin tag')
			: String(detail?.collectionName || detail?.tagName || 'Sin coleccion');
		const label = `${title} · ${secondary}`;

		let direction: TransactionDetailLine['direction'] = 'movement';
		if (isSender) {
			direction = transfer?.fromUserId === tx?.initiatorUserId ? 'sent' : 'received';
		} else if (isReceiver) {
			direction = transfer?.toUserId === tx?.initiatorUserId ? 'sent' : 'received';
		} else if (viewerUserId) {
			direction = transfer?.fromUserId === viewerUserId ? 'sent' : transfer?.toUserId === viewerUserId ? 'received' : 'movement';
		}

		lines.push({
			id: `transfer:${transfer?.id || index}`,
			label,
			direction,
		});
	});

	const amount = Number(tx?.offerAmount ?? 0) || 0;
	const currency = String(tx?.offerCurrency || 'USD');
	const amountLabel = formatMoney(amount, locale, currency);
	if (amountLabel) {
		const moneyDirection: TransactionDetailLine['direction'] = isSender
			? 'sent'
			: isReceiver
				? 'received'
				: viewerUserId
						? tx?.initiatorUserId === viewerUserId
						? 'sent'
						: 'received'
					: 'movement';
		lines.push({
			id: 'money',
			label: amountLabel,
			direction: moneyDirection,
			isMoney: true,
		});
	}

	return lines;
}

function resolveTargetDetail(tx: any) {
	const candidates = [
		tx?.offerTargetDetail,
	].filter(Boolean);

	for (const detail of candidates) {
		const rawType = String(detail?.type || '').toLowerCase();
		const isCollection = rawType.includes('collection');
		const name = String(detail?.name || '').trim();
		const tagName = String(detail?.tagName || '').trim();
		const collectionName = String(detail?.collectionName || '').trim();
		const itemNumber = formatItemNumber(String(detail?.itemNumber || '')) || undefined;

		if (name || tagName || collectionName || itemNumber) {
			return {
				assetType: (isCollection ? 'collection' : 'item') as 'collection' | 'item',
				name: name || (isCollection ? 'Coleccion' : 'Item'),
				tagOrCollection: isCollection ? (tagName || 'Sin tag') : (collectionName || tagName || 'Sin coleccion'),
				itemNumber: isCollection ? undefined : itemNumber,
			};
		}
	}

	const transfer = Array.isArray(tx?.transfers)
		? tx.transfers.find((entry: any) => entry?.assetDetail)
		: null;
	const td = transfer?.assetDetail;
	if (td) {
		const rawType = String(td.type || '').toLowerCase();
		const isCollection = rawType.includes('collection');
		return {
			assetType: (isCollection ? 'collection' : 'item') as 'collection' | 'item',
			name: String(td.name || (isCollection ? 'Coleccion' : 'Item')),
			tagOrCollection: String(isCollection ? (td.tagName || 'Sin tag') : (td.collectionName || 'Sin coleccion')),
			itemNumber: isCollection ? undefined : (formatItemNumber(String(td.itemNumber || '')) || undefined),
		};
	}

	return {
		assetType: 'item' as const,
		name: 'Item',
		tagOrCollection: 'Sin coleccion',
		itemNumber: undefined,
	};
}

export default function TransactionsScreen() {
	const palette = useThemePalette();
	const { width: screenWidth } = useWindowDimensions();
	const density = getFeatureDensity(screenWidth);
	const metrics = getFeatureListMetrics(screenWidth, density);
	const responsive = useCollectorResponsive();
	const { user, actorId, authUserId } = useAuth();
	const profileAuthUserId = authUserId || user?.id || null;
	const { t, locale } = useI18n();
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [cases, setCases] = useState<TransactionCase[]>([]);
	const [busyTransactionId, setBusyTransactionId] = useState<string | null>(null);
	const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);
	const transactionsWelcome = useTabWelcomeContent('Transactions');
	const tradingUserId = actorId || profileAuthUserId;

	const isSystemRole = useMemo(
		() => user?.role === Role.SYSTEM,
		[user?.role],
	);

	const loadData = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
		if (!tradingUserId) return;

		try {
			if (mode === 'initial') setLoading(true);
			else setRefreshing(true);
			setError(null);

			if (isSystemRole) {
				const txRes = await localFirst<any[]>({
					key: `@trading/adminTransactions`,
					fetcher: () => tradingApi.getAdminTransactionsModel() as Promise<any[]>,
					staleMs: 5 * 60_000,
					force: mode === 'refresh',
				}).catch(() => []);
				const txCases: TransactionCase[] = txRes.map((tx: any, index: number) => {
					const txId = String(tx?.id || `tx-${index}`);
					const detail = resolveTargetDetail(tx);
					return {
						id: `tx:${txId}`,
						createdAt: tx?.createdAt,
						assetType: detail.assetType,
						name: detail.name,
						tagOrCollection: detail.tagOrCollection,
						itemNumber: detail.itemNumber,
						status: toSimpleStatus(tx?.status),
						direction: 'system',
						directionLabel: t('transactions.direction.system'),
						canConfirm: false,
						raw: tx,
					};
				});
				setCases(txCases);
				return;
			}

			const txRes = await localFirst<any[]>({
				key: `@trading/myTransactions:${tradingUserId}`,
				fetcher: () => tradingApi.getMyTransactionsModel(tradingUserId) as Promise<any[]>,
				staleMs: 5 * 60_000,
				force: mode === 'refresh',
			}).catch(() => []);

			const txCases: TransactionCase[] = txRes.map((tx: any, index: number) => {
				const txId = String(tx?.id || `tx-${index}`);
				const detail = resolveTargetDetail(tx);
				const perspective = String(tx?.viewerPerspective || '').toLowerCase();
				const isSender = perspective === 'sender';
				const isReceiver = perspective === 'receiver';
				const pendingSelf =
					String(tx?.status || '') === 'PENDING_CONFIRMATION' &&
					((isSender && !tx?.initiatorConfirmedAt) || (isReceiver && !tx?.counterpartyConfirmedAt));

				return {
					id: `tx:${txId}`,
					createdAt: tx?.createdAt,
					assetType: detail.assetType,
					name: detail.name,
					tagOrCollection: detail.tagOrCollection,
					itemNumber: detail.itemNumber,
					status: toSimpleStatus(tx?.status),
					direction: isSender ? 'sender' : isReceiver ? 'receiver' : 'system',
					directionLabel: isSender
						? t('transactions.direction.youSend')
						: isReceiver
							? t('transactions.direction.youReceive')
							: t('transactions.direction.movement'),
					canConfirm: pendingSelf,
					raw: tx,
				};
			});

			const merged = [...txCases].sort((a, b) => {
				const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
				const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
				return bTime - aTime;
			});

			setCases(merged);
		} catch (e) {
			setError(e instanceof Error ? e.message : t('transactions.errors.load'));
		} finally {
			if (mode === 'initial') setLoading(false);
			setRefreshing(false);
		}
	}, [isSystemRole, t, tradingUserId]);

	const confirmTransaction = useCallback(async (transactionId: string) => {
		if (!tradingUserId) return;
		setBusyTransactionId(transactionId);
		try {
			setError(null);
			await tradingApi.confirmTransaction(transactionId, tradingUserId);
			await loadData('refresh');
		} catch (e) {
			setError(e instanceof Error ? e.message : t('transactions.errors.confirm'));
		} finally {
			setBusyTransactionId(null);
		}
	}, [loadData, t, tradingUserId]);

	useEffect(() => {
		void loadData('initial');
	}, [loadData]);

	return (
		<ApiDataTab
			title="menu.items.Transactions"
			loading={loading}
			refreshing={refreshing}
			error={error}
			onRefresh={() => void loadData('refresh')}
			contentContainerStyle={{ paddingHorizontal: 0, paddingBottom: Math.max(20, responsive.gutter + 8) }}
		>
			{cases.map((entry) => {
				const isExpanded = expandedCaseId === entry.id;
				const txId = String(entry.raw?.id || '');
				const isBusy = busyTransactionId === txId;
				const detailLines = buildTransactionDetailLines(entry.raw, locale, tradingUserId || undefined);
				const statusLabel = entry.status === 'COMPLETE' ? t('transactions.status.complete') : t('transactions.status.pending');
				const paddedItemNumber = formatItemNumber(entry.itemNumber);
				const summaryTitle =
					entry.assetType === 'item'
						? `${paddedItemNumber ? `${paddedItemNumber} · ` : ''}${entry.name}`
						: entry.name;
				const summaryMeta = entry.assetType === 'item'
					? entry.tagOrCollection || '—'
					: entry.tagOrCollection || 'Sin tag';

				return (
					<View key={entry.id} style={styles.txWrapper}>
						<Pressable
							onPress={() => setExpandedCaseId((prev) => (prev === entry.id ? null : entry.id))}
							style={({ pressed }) => [
								styles.txRow,
								{
									borderBottomWidth: 1,
									borderBottomColor: withAlpha(palette.uiListBorder, isExpanded ? 0.12 : 0.5),
									backgroundColor: isExpanded
										? withAlpha(palette.uiListBg, 0.98)
										: withAlpha(palette.uiListBg, pressed ? 0.8 : 0.66),
								},
							]}
						>
							{/* Title + Meta */}
							<View style={styles.txInfo}>
								<Text
									style={[
										styles.txTitle,
										{
											color: palette.collectorTextHeading,
											fontFamily: Fonts.serifSemiBold || undefined,
											fontSize: metrics.titleSize,
										},
									]}
									numberOfLines={1}
								>
									{summaryTitle}
								</Text>
								<Text
									style={[
										styles.txMeta,
										{ color: palette.collectorTextMeta, fontSize: metrics.metaSize },
									]}
									numberOfLines={1}
								>
									{summaryMeta}
								</Text>
							</View>

							{/* Status + Direction */}
							<View style={styles.txRight}>
								<View
									style={[
										styles.statusPill,
										{
											backgroundColor: entry.status === 'COMPLETE'
												? withAlpha(palette.collectorSuccess, 0.15)
												: withAlpha(palette.collectorAccent, 0.15),
											borderColor: entry.status === 'COMPLETE'
												? withAlpha(palette.collectorSuccess, 0.4)
												: withAlpha(palette.collectorAccent, 0.4),
										},
									]}
								>
									<Text
										style={[
											styles.statusPillText,
											{
												color: entry.status === 'COMPLETE'
													? palette.collectorSuccess
													: palette.collectorAccent,
											},
										]}
									>
										{statusLabel}
									</Text>
								</View>
								<View
									style={[
										styles.directionPill,
										{
											backgroundColor: entry.direction === 'sender'
												? withAlpha(palette.collectorDanger, 0.15)
												: entry.direction === 'receiver'
													? withAlpha(palette.collectorSuccess, 0.15)
													: withAlpha(palette.collectorTextMeta, 0.1),
											borderColor: entry.direction === 'sender'
												? withAlpha(palette.collectorDanger, 0.4)
												: entry.direction === 'receiver'
													? withAlpha(palette.collectorSuccess, 0.4)
													: withAlpha(palette.collectorTextMeta, 0.2),
										},
									]}
								>
									<Text
										style={[
											styles.directionPillText,
											{
												color: entry.direction === 'sender'
													? palette.collectorDanger
													: entry.direction === 'receiver'
														? palette.collectorSuccess
														: palette.collectorTextMeta,
											},
										]}
									>
										{entry.directionLabel}
									</Text>
								</View>
							</View>

							<Text style={[styles.expandChevron, { color: palette.collectorTextMeta }]}>
								{isExpanded ? '▲' : '▼'}
							</Text>
						</Pressable>

						{/* ── Expanded detail panel ── */}
						{isExpanded ? (
							<View style={[styles.txPanel, { backgroundColor: withAlpha(palette.uiCardBgBottom, 0.96) }]}>
								<LinearGradient
									colors={[withAlpha(palette.uiCardGlow, 0.07), 'transparent']}
									start={{ x: 0, y: 0 }}
									end={{ x: 0, y: 1 }}
									style={StyleSheet.absoluteFillObject}
									pointerEvents="none"
								/>
								<ScrollView
									style={styles.txDetailsScroll}
									contentContainerStyle={styles.txDetailsContent}
									showsVerticalScrollIndicator={false}
								>
									{detailLines.map((line) => (
										<View
											key={line.id}
											style={[
												styles.detailLine,
												{
													borderBottomColor: withAlpha(palette.uiListBorder, 0.15),
													backgroundColor: line.isMoney
														? withAlpha(palette.collectorAccent, 0.08)
														: 'transparent',
												},
											]}
										>
											<Text
												style={[
													styles.detailLabel,
													{ color: palette.collectorTextHeading, fontFamily: Fonts.serifSemiBold || undefined },
												]}
												numberOfLines={2}
											>
												{line.isMoney ? `${t('transactions.labels.money')} · ` : ''}{line.label}
											</Text>
											<View
												style={[
													styles.directionBadge,
													{
														backgroundColor: line.direction === 'sent'
															? withAlpha(palette.collectorDanger, 0.15)
															: line.direction === 'received'
																? withAlpha(palette.collectorSuccess, 0.15)
																: withAlpha(palette.collectorTextMeta, 0.08),
														borderColor: line.direction === 'sent'
															? withAlpha(palette.collectorDanger, 0.3)
															: line.direction === 'received'
																? withAlpha(palette.collectorSuccess, 0.3)
																: withAlpha(palette.collectorTextMeta, 0.15),
													},
												]}
											>
												<Text
													style={[
														styles.directionBadgeText,
														{
															color: line.direction === 'sent'
																? palette.collectorDanger
																: line.direction === 'received'
																	? palette.collectorSuccess
																	: palette.collectorTextMeta,
														},
													]}
												>
													{line.direction === 'sent'
														? t('transactions.direction.sent')
														: line.direction === 'received'
															? t('transactions.direction.received')
															: t('transactions.direction.movement')}
												</Text>
											</View>
										</View>
									))}
								</ScrollView>

								{entry.canConfirm ? (
									<Pressable
										onPress={() => void confirmTransaction(txId)}
										disabled={isBusy}
										style={({ pressed }) => [
											styles.confirmBtn,
											{
												backgroundColor: withAlpha(palette.collectorSuccess, pressed || isBusy ? 0.28 : 0.14),
												borderColor: withAlpha(palette.collectorSuccess, 0.45),
											},
										]}
									>
										<Text style={[styles.confirmBtnText, { color: palette.collectorSuccess }]}>
											{isBusy ? t('transactions.actions.processing') : t('transactions.actions.done')}
										</Text>
									</Pressable>
								) : null}
						</View>
					) : null}
				</View>
			);
			})}
		</ApiDataTab>
	);
}

const styles = StyleSheet.create({
	txWrapper: {
		overflow: 'hidden',
	},
	txRow: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingHorizontal: 16,
		paddingVertical: 14,
		gap: 12,
	},
	txInfo: {
		flex: 1,
		gap: 4,
		minWidth: 0,
	},
	txTitle: {
		fontWeight: '600',
	},
	txMeta: {
		fontWeight: '500',
	},
	txRight: {
		gap: 6,
	},
	statusPill: {
		paddingHorizontal: 10,
		paddingVertical: 5,
		borderRadius: 12,
		borderWidth: 1,
		alignItems: 'center',
		justifyContent: 'center',
	},
	statusPillText: {
		fontSize: 11,
		fontWeight: '700',
	},
	directionPill: {
		paddingHorizontal: 10,
		paddingVertical: 5,
		borderRadius: 12,
		borderWidth: 1,
		alignItems: 'center',
		justifyContent: 'center',
	},
	directionPillText: {
		fontSize: 11,
		fontWeight: '700',
	},
	expandChevron: {
		fontSize: 9,
		flexShrink: 0,
		marginLeft: 4,
	},
	txPanel: {
		overflow: 'hidden',
	},
	txDetailsScroll: {
		maxHeight: 350,
	},
	txDetailsContent: {
		paddingHorizontal: 12,
		paddingVertical: 12,
		gap: 1,
	},
	detailLine: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 10,
		paddingHorizontal: 12,
		paddingVertical: 11,
		borderBottomWidth: 1,
	},
	detailLabel: {
		flex: 1,
		fontSize: 13,
	},
	directionBadge: {
		paddingHorizontal: 9,
		paddingVertical: 5,
		borderRadius: 10,
		borderWidth: 1,
		flexShrink: 0,
	},
	directionBadgeText: {
		fontSize: 11,
		fontWeight: '700',
	},
	confirmBtn: {
		marginHorizontal: 12,
		marginTop: 10,
		marginBottom: 14,
		paddingVertical: 13,
		borderRadius: 10,
		borderWidth: 1,
		alignItems: 'center',
		justifyContent: 'center',
	},
	confirmBtnText: {
		fontSize: 14,
		fontWeight: '600',
	},
});
