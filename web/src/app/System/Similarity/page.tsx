'use client';

import {
  governanceApi,
  type SimilarityEntityStats,
  type SimilarityStatsResponse,
  type SimilaritySuggestionStatus,
} from '@collexionis/lib/api';
import { useCallback, useEffect, useState } from 'react';

const STATUS_ORDER: SimilaritySuggestionStatus[] = [
  'PENDING',
  'SIMILARITY_CHECK',
  'PUBLISHER_REVIEW',
  'COMMUNITY_VOTING',
  'SYSTEM_REVIEW',
  'APPROVED',
  'REJECTED',
  'MERGED',
];

const STATUS_COLOR: Record<SimilaritySuggestionStatus, string> = {
  PENDING: 'bg-amber-500/15 text-amber-200 border-amber-500/30',
  SIMILARITY_CHECK: 'bg-sky-500/15 text-sky-200 border-sky-500/30',
  PUBLISHER_REVIEW: 'bg-indigo-500/15 text-indigo-200 border-indigo-500/30',
  COMMUNITY_VOTING: 'bg-violet-500/15 text-violet-200 border-violet-500/30',
  SYSTEM_REVIEW: 'bg-purple-500/15 text-purple-200 border-purple-500/30',
  APPROVED: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30',
  REJECTED: 'bg-destructive/15 text-destructive border-destructive/30',
  MERGED: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/30',
};

const STATUS_BAR_BG: Record<SimilaritySuggestionStatus, string> = {
  PENDING: 'bg-amber-500',
  SIMILARITY_CHECK: 'bg-sky-500',
  PUBLISHER_REVIEW: 'bg-indigo-500',
  COMMUNITY_VOTING: 'bg-violet-500',
  SYSTEM_REVIEW: 'bg-purple-500',
  APPROVED: 'bg-emerald-500',
  REJECTED: 'bg-red-500',
  MERGED: 'bg-cyan-500',
};

function Kpi({ label, value, accent }: { label: string; value: number | string; accent?: string }) {
  return (
    <div className="rounded-xl border border-border/25 bg-background/10 p-4">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${accent || ''}`}>{value}</p>
    </div>
  );
}

function StatusBar({ entity }: { entity: SimilarityEntityStats }) {
  const total = entity.total || 1;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <p className="font-mono text-sm">{entity.entityType}</p>
        <p className="text-xs text-muted-foreground">
          {entity.total} total · 7d: {entity.createdLast7d} · 30d: {entity.createdLast30d}
        </p>
      </div>
      <div className="flex h-3 overflow-hidden rounded-md border border-border/20 bg-background/30">
        {STATUS_ORDER.map((status) => {
          const value = entity.byStatus[status] || 0;
          if (value === 0) return null;
          const pct = (value / total) * 100;
          return (
            <div
              key={status}
              style={{ width: `${pct}%` }}
              title={`${status}: ${value} (${pct.toFixed(1)}%)`}
              className={STATUS_BAR_BG[status]}
            />
          );
        })}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 text-[10px] font-mono">
        {STATUS_ORDER.filter((s) => entity.byStatus[s] > 0).map((s) => (
          <span
            key={s}
            className={`rounded border px-1.5 py-0.5 ${STATUS_COLOR[s]}`}
          >
            {s}: {entity.byStatus[s]}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function SystemSimilarityPage() {
  const [data, setData] = useState<SimilarityStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await governanceApi.getSimilarityStats();
      setData(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible cargar las métricas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Métricas de similitud wiki</h1>
          <p className="text-muted-foreground mt-2">
            Estado del ciclo de vida de sugerencias para cada tipo de entidad wiki. Datos
            agregados desde las tablas Publisher, CollectionType, CollectionTag, Collection,
            Item, ItemVersion.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="rounded-lg border border-border/30 bg-background/30 px-4 py-2 text-sm hover:bg-background/50 disabled:opacity-40"
        >
          {loading ? 'Cargando…' : 'Recargar'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Kpi label="Total entidades" value={data.totals.total} />
            <Kpi
              label="Pendientes decisión"
              value={data.totals.pendingDecisionTotal}
              accent="text-amber-300"
            />
            <Kpi label="Aprobadas" value={data.totals.approvedTotal} accent="text-emerald-300" />
            <Kpi label="Rechazadas" value={data.totals.rejectedTotal} accent="text-destructive" />
            <Kpi label="Mergeadas" value={data.totals.mergedTotal} accent="text-cyan-300" />
          </div>

          <div className="space-y-4">
            {data.entities.map((entity) => (
              <div
                key={entity.entityType}
                className="rounded-xl border border-border/25 bg-background/10 p-4"
              >
                <StatusBar entity={entity} />
              </div>
            ))}
          </div>

          <p className="text-[10px] text-muted-foreground text-right">
            Generado: {new Date(data.generatedAt).toLocaleString()}
          </p>
        </>
      )}
    </div>
  );
}
