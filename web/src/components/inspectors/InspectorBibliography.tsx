'use client';

import { brandFont } from '@/components/shell/brand-font';
import type { InspectorData } from '@/contexts/InspectorContext';
import { cn } from '@/utils/utils';
import { useMemo } from 'react';

type KV = { label: string; value: unknown };

type Section = {
  title: string;
  items: KV[];
};

function asStringArray(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v)).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value.trim() || '—';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    if (value.length === 0) return '—';
    const preview = value
      .slice(0, 6)
      .map((v) => (typeof v === 'string' ? v : JSON.stringify(v)))
      .join(', ');
    return value.length > 6 ? `${preview} (+${value.length - 6})` : preview;
  }
  if (typeof value === 'object') {
    try {
      const asRecord = value as Record<string, unknown>;
      const keys = Object.keys(asRecord);
      if (keys.length === 0) return '—';
      if (keys.length <= 3) {
        return keys
          .map((k) => {
            const v = asRecord[k];
            const short = typeof v === 'string' ? v : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'Sí' : 'No') : '';
            return short ? `${k}: ${short}` : k;
          })
          .join(' · ');
      }
      return `${keys.slice(0, 3).join(', ')} (+${keys.length - 3})`;
    } catch {
      return '[objeto]';
    }
  }
  return String(value);
}

function compact(items: KV[]): KV[] {
  return items.filter((item) => item.value !== undefined && item.value !== null && formatValue(item.value) !== '—');
}

export function InspectorBibliography(props: {
  data: InspectorData | null;
  activeCopy?: Record<string, unknown> | null;
  className?: string;
}) {
  const { data, activeCopy, className } = props;

  const sections = useMemo<Section[]>(() => {
    const identification: KV[] = [
      { label: 'Tipo', value: data?.kind },
      { label: 'ID (selección)', value: data?.id },
      { label: 'UserCollectionId', value: data?.userCollectionId },
      { label: 'UserItemId', value: data?.userItemId },
      { label: 'ItemId', value: data?.itemId },
      { label: 'CollectionId', value: data?.collection?.id },
    ];

    const display: KV[] = [
      { label: 'Nombre', value: data?.name ?? data?.collection?.name },
      { label: 'Nickname', value: data?.nickname ?? activeCopy?.nickname },
      { label: 'Número', value: data?.number },
      { label: 'Rareza', value: data?.rarity ?? data?.collection?.rarity },
      { label: 'Año', value: data?.year ?? data?.collection?.year },
      { label: 'Fabricante', value: data?.manufacturer ?? data?.collection?.manufacturer },
      { label: 'Estado', value: data?.status ?? activeCopy?.status },
      { label: 'Condición', value: data?.condition ?? activeCopy?.condition },
      { label: 'Grado', value: data?.grade ?? activeCopy?.grade },
      { label: 'Ubicación', value: data?.location ?? activeCopy?.location },
      { label: 'Precio pagado', value: data?.purchasePrice ?? activeCopy?.purchasePrice },
      { label: 'Favorito', value: data?.isFavorite },
      { label: 'Visibilidad', value: data?.visibility },
      { label: 'Tipo (interno)', value: data?.type },
    ];

    const times: KV[] = [
      { label: 'Añadido', value: data?.addedAt },
      { label: 'Visto por última vez', value: data?.lastViewedAt },
      { label: 'Adquirido', value: (activeCopy as any)?.acquiredAt },
    ];

    const stats: KV[] = [
      { label: 'Vistas', value: data?.stats?.views },
      { label: 'Likes', value: data?.stats?.likes },
      { label: 'Ofertas', value: data?.stats?.offers },
      { label: 'Completitud', value: data?.stats?.completionPercentage },
      { label: 'Ítems (poseídos)', value: data?.stats?.ownedItemsCount },
      { label: 'Ítems (total)', value: data?.stats?.totalItemsCount },
      { label: 'Copias (total)', value: data?.stats?.totalCopies },
      { label: 'Copias (usuario)', value: data?.stats?.userCopies },
      { label: 'Colecciones (total)', value: data?.overviewMetrics?.totalCollections },
      { label: 'Completitud global', value: data?.overviewMetrics?.completionGlobal },
      { label: 'Valor global', value: data?.overviewMetrics?.globalValue },
      { label: 'Más completa', value: data?.overviewMetrics?.mostComplete },
      { label: 'Menos completa', value: data?.overviewMetrics?.leastComplete },
      { label: 'Más valiosa', value: data?.overviewMetrics?.mostValuable },
      { label: 'Más rara', value: data?.overviewMetrics?.rarest },
      { label: 'Más nueva', value: data?.overviewMetrics?.newest },
      { label: 'Más antigua', value: data?.overviewMetrics?.oldest },
    ];

    const market: KV[] = [
      { label: 'Precio promedio', value: data?.market?.averagePrice },
      { label: 'Última venta', value: data?.market?.lastSalePrice },
      { label: 'Min / Max', value: data?.market ? { min: data.market.minPrice, max: data.market.maxPrice } : undefined },
      { label: 'Tendencia', value: data?.market?.trends },
      { label: 'Listados activos', value: data?.market?.activeListings },
      { label: 'En intercambio', value: data?.marketStatus?.exchange },
      { label: 'En venta', value: data?.marketStatus?.sale },
      { label: 'En subasta', value: data?.marketStatus?.auction },
      { label: 'Precio de venta', value: data?.marketStatus?.salePrice },
      { label: 'Mínimo subasta', value: data?.marketStatus?.auctionMinimum },
      { label: 'Valor interno', value: data?.valueSummary?.totalInnerValue },
      { label: 'Mercado (min/avg/max)', value: data?.valueSummary ? { min: data.valueSummary.marketMin, avg: data.valueSummary.marketAvg, max: data.valueSummary.marketMax } : undefined },
    ];

    const extra: KV[] = [
      { label: 'Tags', value: data?.tags },
      { label: 'Imágenes (conteo)', value: Array.isArray(data?.images) ? data?.images.length : undefined },
      { label: 'Atributos (conteo)', value: data?.attributes ? Object.keys(asRecord(data.attributes)).length : undefined },
    ];

    return [
      { title: 'Identificación', items: identification },
      { title: 'Descripción', items: display },
      { title: 'Fechas', items: times },
      { title: 'Estadísticas', items: stats },
      { title: 'Mercado', items: market },
      { title: 'Extras', items: extra },
    ].map((s) => ({ ...s, items: compact(s.items) })).filter((s) => s.items.length > 0);
  }, [activeCopy, data]);

  const tags = useMemo(() => asStringArray(data?.tags), [data?.tags]);
  const images = useMemo(() => asStringArray(data?.images), [data?.images]);
  const attributesEntries = useMemo(() => Object.entries(asRecord(data?.attributes)), [data?.attributes]);

  if (!data && !activeCopy) return null;

  return (
    <section className={cn('mt-6 space-y-5', className)}>
      <div className="border-t border-border/25 pt-5">
        <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Bibliografía</p>
        <h3 className={cn(brandFont.className, 'mt-1 text-lg font-semibold text-foreground')}>
          Detalles completos
        </h3>
      </div>

      {sections.map((section) => (
        <div key={section.title} className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-xs font-semibold text-foreground/85">{section.title}</p>
          <dl className="mt-3 grid grid-cols-1 gap-2">
            {section.items.map((item) => (
              <div key={item.label} className="flex items-start justify-between gap-4">
                <dt className="text-[11px] text-muted-foreground">{item.label}</dt>
                <dd className="text-[11px] text-foreground/90 text-right break-words max-w-[60%]">
                  {formatValue(item.value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}

      {tags.length > 0 && (
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-xs font-semibold text-foreground/85">Tags ({tags.length})</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-full border border-border/30 bg-background/20 text-[11px] text-foreground/85"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {attributesEntries.length > 0 && (
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-xs font-semibold text-foreground/85">Atributos ({attributesEntries.length})</p>
          <dl className="mt-3 grid grid-cols-1 gap-2">
            {attributesEntries.map(([key, value]) => (
              <div key={key} className="flex items-start justify-between gap-4">
                <dt className="text-[11px] text-muted-foreground">{key}</dt>
                <dd className="text-[11px] text-foreground/90 text-right break-words max-w-[60%]">
                  {formatValue(value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {images.length > 0 && (
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-xs font-semibold text-foreground/85">Imágenes ({images.length})</p>
          <div className="mt-3 space-y-1">
            {images.map((url, idx) => (
              <div key={`${idx}-${url}`} className="text-[11px] text-foreground/85 break-all">
                {url}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
