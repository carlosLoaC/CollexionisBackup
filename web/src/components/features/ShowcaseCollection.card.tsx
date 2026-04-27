'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { cn } from '@/utils/utils';
import { Bookmark, Sparkles } from 'lucide-react';
import { Cormorant_Garamond } from 'next/font/google';
import Image from 'next/image';

const titleFont = Cormorant_Garamond({
	subsets: ['latin'],
	weight: ['600', '700'],
});

export type ShowcaseCollectionCardData = {
	id: string;
	name: string;
	imageUrl?: string;
	collectionTagName?: string;
	collectionCompletion?: number;
	collectionMarketValue?: number;
	collectionInventoryValue?: number;
	distanceKm?: number;
	distanceLabel?: string;
	status: 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';
	matchLevel?: 'none' | 'needs' | 'mutual' | 'chain';
	highlight?: 'none' | 'gold' | 'orange';
	pulse?: boolean;
	currency?: string;
};

export interface ShowcaseCollectionCardProps {
	collection: ShowcaseCollectionCardData;
	onSelect?: () => void;
	onAction?: () => void;
	actionLabel?: string;
	actionAccent?: boolean;
	actionDisabled?: boolean;
	actionLoading?: boolean;
}

const statusLabel = (status: ShowcaseCollectionCardData['status']) => {
	switch (status) {
		case 'ForSale':
			return 'Venta';
		case 'ForTrade':
			return 'Intercambio';
		case 'ForAuction':
			return 'Puja';
			case 'Trading':
				return 'En transacción';
		default:
			return 'Mercado';
	}
};

const auraClasses = (highlight?: ShowcaseCollectionCardData['highlight'], pulse?: boolean) => {
	if (highlight === 'gold') {
		return cn('match-aura-strong', pulse && 'match-aura-pulse-strong');
	}
	if (highlight === 'orange') {
		return 'match-aura-soft';
	}
	return '';
};

export function ShowcaseCollectionCard({
	collection,
	onSelect,
	onAction,
	actionLabel,
	actionAccent,
	actionDisabled,
	actionLoading,
}: ShowcaseCollectionCardProps) {
	const formatMoney = (value?: number) => {
		if (!Number.isFinite(Number(value)) || Number(value) <= 0) return 'N/D';
		return new Intl.NumberFormat('es-CO', {
			style: 'currency',
			currency: collection.currency || 'USD',
			maximumFractionDigits: 2,
		}).format(Number(value));
	};

	const completion = Number.isFinite(Number(collection.collectionCompletion))
		? `${Math.round(Number(collection.collectionCompletion))}%`
		: 'N/D';

	const matchBadge =
		collection.matchLevel && collection.matchLevel !== 'none' ? (
			<Badge variant="secondary" className="gap-1">
				<Sparkles className="h-3 w-3" />
				{collection.matchLevel === 'mutual'
					? 'Match'
					: collection.matchLevel === 'needs'
						? 'Necesitas'
						: 'Cadena'}
			</Badge>
		) : null;

	const distanceText = Number.isFinite(Number(collection.distanceKm))
		? `${collection.distanceLabel || 'Distancia'} · ${Number(collection.distanceKm).toFixed(1)} km`
		: collection.distanceLabel || 'Distancia no disponible';

	return (
		<button
			type="button"
			onClick={onSelect}
			className={cn(
				'relative isolate w-full text-left rounded-xl border border-border/30 bg-card/30 backdrop-blur-sm overflow-visible transition hover:translate-y-[-1px] hover:border-border/60',
			)}
		>
			{collection.highlight && collection.highlight !== 'none' ? (
				<span
					aria-hidden="true"
					className={cn('pointer-events-none absolute -inset-1.5 rounded-2xl block z-0', auraClasses(collection.highlight, collection.pulse))}
				/>
			) : null}
			<div className="relative z-10">
				<div className="relative aspect-[4/3] rounded-t-xl overflow-hidden bg-gradient-to-br from-background/60 to-background/10">
				{collection.imageUrl ? (
					<Image
						src={collection.imageUrl}
						alt={collection.name}
						fill
						sizes="(max-width: 768px) 100vw, 33vw"
						className="object-cover"
					/>
				) : null}
				<div className="absolute left-3 top-3 flex items-center gap-2">
					<Badge variant="outline" className="gap-1 bg-background/70">
						<Bookmark className="h-3.5 w-3.5" />
						{statusLabel(collection.status)}
					</Badge>
					{matchBadge}
				</div>
				</div>

				<div className="flex h-[248px] flex-col px-6 pt-5 pb-5">
					<div className="min-h-[56px]">
						<div className={cn(titleFont.className, 'line-clamp-2 text-3xl leading-tight font-semibold tracking-tight text-foreground')}>
							{collection.name}
						</div>
					</div>
					<div className="mt-1 text-[15px] font-medium text-accent line-clamp-1">{collection.collectionTagName || 'Sin tag'}</div>
					<div className="mt-2 space-y-1.5 text-[14px] text-muted-foreground">
						<div className="line-clamp-1">Completitud: {completion}</div>
						<div className="line-clamp-1">{distanceText}</div>
						<div className="line-clamp-1">Valor mercado: {formatMoney(collection.collectionMarketValue)}</div>
						<div className="line-clamp-1">Valor inventario: {formatMoney(collection.collectionInventoryValue)}</div>
					</div>

					{onAction && actionLabel ? (
						<div className="mt-auto pt-4">
							<Button
								size="sm"
								variant={actionAccent ? 'default' : 'outline'}
								disabled={actionDisabled || actionLoading}
								onClick={(e) => {
									e.stopPropagation();
									onAction();
								}}
								className={cn('h-10 w-full min-w-[132px]', actionAccent ? 'bg-accent text-accent-foreground hover:bg-accent/90' : '')}
							>
								{actionLoading ? 'Procesando…' : actionLabel}
							</Button>
						</div>
					) : null}
				</div>
			</div>
		</button>
	);
}
