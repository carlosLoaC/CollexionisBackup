import { TransferList } from '@/components/features/Transfer.list';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { formatItemNumber } from '@/utils/format-item-number';
import { tradingApi, TradingTransferModel } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useState } from 'react';

function resolveAssetDetail(transfer: TradingTransferModel) {
	const detail = transfer.assetDetail || transfer.offerTargetDetail;
	if (detail) {
		const typeRaw = String(detail.type || transfer.assetType || '').toLowerCase();
		const isCollection = typeRaw.includes('collection');
		const name = String(detail.name || '').trim();
		const collectionName = String(detail.collectionName || '').trim();
		const tagName = String(detail.tagName || '').trim();
		const number = formatItemNumber(detail.itemNumber || '') || undefined;
		const imageUrl = detail.imageUrl;

		if (name || collectionName || tagName || number || imageUrl) {
			return {
				type: isCollection ? 'collection' : 'item',
				name: name || (isCollection ? 'Coleccion' : 'Item'),
				tagOrCollection: isCollection ? (tagName || 'Sin tag') : (collectionName || tagName || 'Sin coleccion'),
				itemNumber: isCollection ? undefined : number,
				imageUrl,
				completion: Number(detail.completionPercentage ?? 0),
			};
		}
	}

	const fallbackType = String(transfer?.assetType || '').toLowerCase().includes('collection')
		? 'collection'
		: 'item';

	return {
		type: fallbackType,
		name: fallbackType === 'collection' ? 'Coleccion' : 'Item',
		tagOrCollection: fallbackType === 'collection' ? 'Sin tag' : 'Sin coleccion',
		itemNumber: undefined,
		imageUrl: undefined,
		completion: 0,
	};
}

export default function TransfersScreen() {
	const { user, actorId } = useAuth();
	const responsive = useCollectorResponsive();
	const actorUserId = actorId || user?.id;
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [transfers, setTransfers] = useState<TradingTransferModel[]>([]);

	const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
		if (!actorUserId) return;
		try {
			if (mode === 'initial') setLoading(true);
			else setRefreshing(true);
			setError(null);
			const nextTransfers = await localFirst<TradingTransferModel[]>({
				key: `@trading/myTransfers:${actorUserId}`,
				fetcher: () => tradingApi.getMyTransfersModel(undefined),
				staleMs: 5 * 60_000,
				force: mode === 'refresh',
				onLocalHit: (value) => setTransfers(Array.isArray(value) ? value : []),
			}).catch(() => [] as TradingTransferModel[]);
			setTransfers(nextTransfers);
		} catch (e) {
			setError(e instanceof Error ? e.message : 'No se pudieron cargar transferencias');
		} finally {
			if (mode === 'initial') setLoading(false);
			setRefreshing(false);
		}
	}, [actorUserId]);

	useEffect(() => {
		void load('initial');
	}, [load]);

	return (
		<ApiDataTab
			title=""
			loading={loading}
			refreshing={refreshing}
			error={error}
			onRefresh={() => void load('refresh')}
			contentContainerStyle={{
				paddingHorizontal: 0,
				gap: 0,
				paddingBottom: Math.max(18, responsive.gutter + 6),
			}}
		>
			{transfers.slice(0, 50).map((transfer, index) => {
				const detail = resolveAssetDetail(transfer);
				return (
					<TransferList
						key={String(transfer?.id || index)}
						type={detail.type === 'collection' ? 'collection' : 'item'}
						name={String(detail.name || 'Item')}
						tagOrCollection={detail.tagOrCollection}
						itemNumber={detail.itemNumber}
						completion={Number(detail.completion ?? 0)}
						previousOwnerLabel={String(transfer?.fromUserId || 'N/D').slice(0, 8)}
						nextOwnerLabel={String(transfer?.toUserId || 'N/D').slice(0, 8)}
						direction={String(transfer?.fromUserId || '') === actorUserId ? 'sent' : 'received'}
						imageUrl={detail.imageUrl}
						dateLabel={(() => {
							const raw = transfer?.completedAt || transfer?.createdAt;
							return raw ? new Date(raw).toLocaleDateString() : undefined;
						})()}
					/>
				);
			})}
		</ApiDataTab>
	);
}
