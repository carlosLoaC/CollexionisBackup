'use client';

import {
  governanceApi,
  type ContentReportEntityTypeFilter,
  type ContentReportItem,
  type ContentReportStatusFilter,
  type WikiMergeEntityType,
  type WikiMergePreview,
} from '@collexionis/lib/api';
import { useCallback, useEffect, useMemo, useState } from 'react';

type ResolveBusy = { busy: boolean; error: string | null };

const STATUS_OPTIONS: ContentReportStatusFilter[] = [
  'PENDING',
  'ESCALATED_COMMUNITY',
  'ESCALATED_EXPERT',
  'AUTO_RESOLVED',
  'RESOLVED_VALID',
  'RESOLVED_INVALID',
  'CANCELLED',
];

const ENTITY_OPTIONS: ContentReportEntityTypeFilter[] = [
  'COLLECTION',
  'ITEM',
  'ITEM_VERSION',
  'COLLECTION_TAG',
  'COLLECTION_TYPE',
  'PUBLISHER',
];

function entityToMergeType(entity: ContentReportEntityTypeFilter): WikiMergeEntityType {
  return entity;
}

export default function SystemReportsPage() {
  const [items, setItems] = useState<ContentReportItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterStatus, setFilterStatus] = useState<ContentReportStatusFilter | ''>('PENDING');
  const [filterEntity, setFilterEntity] = useState<ContentReportEntityTypeFilter | ''>('');
  const [filterEntityId, setFilterEntityId] = useState('');

  const [resolveNotes, setResolveNotes] = useState<Record<string, string>>({});
  const [resolveBusy, setResolveBusy] = useState<Record<string, ResolveBusy>>({});

  const [mergePreviews, setMergePreviews] = useState<Record<string, WikiMergePreview | null>>({});
  const [mergeBusy, setMergeBusy] = useState<Record<string, ResolveBusy>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await governanceApi.listContentReports({
        Status: filterStatus || undefined,
        EntityType: filterEntity || undefined,
        EntityId: filterEntityId.trim() || undefined,
        Limit: 100,
      });
      setItems(Array.isArray(res?.items) ? res.items : []);
      setTotal(Number(res?.total || 0));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible cargar los reportes');
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterEntity, filterEntityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const setBusy = (id: string, patch: Partial<ResolveBusy>) =>
    setResolveBusy((prev) => {
      const current: ResolveBusy = prev[id] ?? { busy: false, error: null };
      return { ...prev, [id]: { ...current, ...patch } };
    });

  const setMergeState = (id: string, patch: Partial<ResolveBusy>) =>
    setMergeBusy((prev) => {
      const current: ResolveBusy = prev[id] ?? { busy: false, error: null };
      return { ...prev, [id]: { ...current, ...patch } };
    });

  const resolveReport = async (
    report: ContentReportItem,
    decision: 'RESOLVED_VALID' | 'RESOLVED_INVALID',
  ) => {
    setBusy(report.Id, { busy: true, error: null });
    try {
      await governanceApi.resolveContentReport(
        report.Id,
        decision,
        resolveNotes[report.Id]?.trim() || undefined,
      );
      setItems((prev) => prev.map((r) => (r.Id === report.Id ? { ...r, Status: decision } : r)));
      setBusy(report.Id, { busy: false, error: null });
    } catch (e) {
      setBusy(report.Id, {
        busy: false,
        error: e instanceof Error ? e.message : 'Error resolviendo',
      });
    }
  };

  const previewMerge = async (report: ContentReportItem) => {
    if (!report.OriginalEntityId) return;
    setMergeState(report.Id, { busy: true, error: null });
    try {
      const preview = await governanceApi.previewWikiMerge({
        entityType: entityToMergeType(report.EntityType),
        sourceId: report.EntityId,
        canonicalId: report.OriginalEntityId,
      });
      setMergePreviews((prev) => ({ ...prev, [report.Id]: preview }));
      setMergeState(report.Id, { busy: false, error: null });
    } catch (e) {
      setMergeState(report.Id, {
        busy: false,
        error: e instanceof Error ? e.message : 'Error en preview',
      });
    }
  };

  const executeMerge = async (report: ContentReportItem) => {
    if (!report.OriginalEntityId) return;
    setMergeState(report.Id, { busy: true, error: null });
    try {
      await governanceApi.executeWikiMerge({
        entityType: entityToMergeType(report.EntityType),
        sourceId: report.EntityId,
        canonicalId: report.OriginalEntityId,
        reason: `ContentReport ${report.Id} resolved as COPY_OF_ORIGINAL`,
      });
      await governanceApi.resolveContentReport(
        report.Id,
        'RESOLVED_VALID',
        `Merged into canonical ${report.OriginalEntityId}`,
      );
      setItems((prev) =>
        prev.map((r) => (r.Id === report.Id ? { ...r, Status: 'RESOLVED_VALID' } : r)),
      );
      setMergePreviews((prev) => ({ ...prev, [report.Id]: null }));
      setMergeState(report.Id, { busy: false, error: null });
    } catch (e) {
      setMergeState(report.Id, {
        busy: false,
        error: e instanceof Error ? e.message : 'Error ejecutando merge',
      });
    }
  };

  const headerMeta = useMemo(() => ({ total, loaded: items.length }), [total, items.length]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Reportes de contenido</h1>
        <p className="text-muted-foreground mt-2">
          Resuelve reportes de usuarios. Para reportes <code className="text-xs">COPY_OF_ORIGINAL</code>{' '}
          con original definido puedes ejecutar el merge directamente al original canónico.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as ContentReportStatusFilter | '')}
          className="rounded-lg border border-border/30 bg-background/40 px-3 py-2 text-sm outline-none"
        >
          <option value="">Todos los estados</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={filterEntity}
          onChange={(e) => setFilterEntity(e.target.value as ContentReportEntityTypeFilter | '')}
          className="rounded-lg border border-border/30 bg-background/40 px-3 py-2 text-sm outline-none"
        >
          <option value="">Todas las entidades</option>
          {ENTITY_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="EntityId (UUID exacto)"
          value={filterEntityId}
          onChange={(e) => setFilterEntityId(e.target.value)}
          className="rounded-lg border border-border/30 bg-background/40 px-3 py-2 text-sm font-mono outline-none focus:border-accent/60"
        />
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-border/30 bg-background/30 px-4 py-2 text-sm hover:bg-background/50"
        >
          Aplicar / Recargar
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {loading ? 'Cargando…' : `${headerMeta.loaded} / ${headerMeta.total} reportes`}
      </p>

      {loading ? null : items.length === 0 ? (
        <div className="rounded-xl border border-border/25 bg-background/10 p-8 text-center text-sm text-muted-foreground">
          Sin reportes para los filtros actuales.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((report) => {
            const isResolved =
              report.Status === 'RESOLVED_VALID' ||
              report.Status === 'RESOLVED_INVALID' ||
              report.Status === 'CANCELLED' ||
              report.Status === 'AUTO_RESOLVED';
            const busy = resolveBusy[report.Id]?.busy || false;
            const errMsg = resolveBusy[report.Id]?.error || null;
            const mergeState = mergeBusy[report.Id];
            const mergePreview = mergePreviews[report.Id];
            const canMerge =
              report.Reason === 'COPY_OF_ORIGINAL' &&
              Boolean(report.OriginalEntityId) &&
              !isResolved;
            return (
              <div
                key={report.Id}
                className="rounded-xl border border-border/25 bg-background/10 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-x-2">
                    <span className="rounded-md border border-border/30 bg-background/30 px-2 py-0.5 font-mono">
                      {report.EntityType}
                    </span>
                    <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300">
                      {report.Reason}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 border ${
                        isResolved
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {report.Status}
                    </span>
                    <span className="text-muted-foreground">co-signs: {report.AggregateCount}</span>
                  </div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {new Date(report.CreatedAt).toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg border border-border/20 bg-background/20 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Entidad reportada
                    </p>
                    <p className="mt-1 break-all font-mono text-xs">{report.EntityId}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-emerald-300">
                      Original sugerido
                    </p>
                    <p className="mt-1 break-all font-mono text-xs">
                      {report.OriginalEntityId || (
                        <em className="text-muted-foreground">no especificado</em>
                      )}
                    </p>
                  </div>
                </div>

                {report.Description && (
                  <p className="text-xs text-muted-foreground italic">&ldquo;{report.Description}&rdquo;</p>
                )}

                {!isResolved && (
                  <>
                    <textarea
                      value={resolveNotes[report.Id] || ''}
                      onChange={(e) =>
                        setResolveNotes((prev) => ({ ...prev, [report.Id]: e.target.value }))
                      }
                      placeholder="Notas de resolución (opcional)"
                      rows={2}
                      className="w-full rounded-lg border border-border/20 bg-background/30 px-3 py-2 text-xs outline-none focus:border-accent/40"
                    />

                    {errMsg && <div className="text-xs text-destructive">{errMsg}</div>}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void resolveReport(report, 'RESOLVED_VALID')}
                        className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-200 disabled:opacity-40 hover:bg-emerald-500/25"
                      >
                        Resolver válido
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void resolveReport(report, 'RESOLVED_INVALID')}
                        className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive disabled:opacity-40 hover:bg-destructive/20"
                      >
                        Resolver inválido
                      </button>
                      {canMerge && (
                        <button
                          type="button"
                          disabled={mergeState?.busy}
                          onClick={() => void previewMerge(report)}
                          className="rounded-md border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs disabled:opacity-40 hover:bg-accent/25"
                        >
                          Vista previa de merge
                        </button>
                      )}
                      {busy && <span className="text-xs text-muted-foreground">Aplicando…</span>}
                    </div>

                    {mergeState?.error && (
                      <div className="text-xs text-destructive">{mergeState.error}</div>
                    )}

                    {mergePreview && (
                      <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 space-y-2 text-xs">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span>
                            <strong className="text-destructive">{mergePreview.sourceName}</strong>
                            <code className="ml-2 font-mono text-muted-foreground">
                              {mergePreview.sourceId.slice(0, 8)}
                            </code>
                          </span>
                          <span>→</span>
                          <span>
                            <strong className="text-emerald-300">{mergePreview.canonicalName}</strong>
                            <code className="ml-2 font-mono text-muted-foreground">
                              {mergePreview.canonicalId.slice(0, 8)}
                            </code>
                          </span>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Impacto
                          </p>
                          <ul className="mt-1 grid grid-cols-2 gap-1 font-mono text-[11px]">
                            {Object.entries(mergePreview.impact).map(([k, v]) => (
                              <li key={k}>
                                {k}: <span className="text-foreground">{String(v)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <button
                          type="button"
                          disabled={mergeState?.busy}
                          onClick={() => void executeMerge(report)}
                          className="rounded-md border border-destructive/50 bg-destructive/15 px-3 py-1.5 text-xs text-destructive disabled:opacity-40 hover:bg-destructive/25"
                        >
                          Ejecutar merge (irreversible)
                        </button>
                      </div>
                    )}
                  </>
                )}

                {isResolved && report.ResolutionNotes && (
                  <p className="text-xs text-muted-foreground">
                    Resolución: {report.ResolutionNotes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
