"use client";

import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useActorId } from '@/hooks/useActorId';
import { wikiApi } from '@collexionis/lib';
import { CheckCircle2, Search, ShieldAlert, Trash2, XCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

type WikiSuggestionEntityType =
  | 'publisher'
  | 'collectionType'
  | 'collectionTag'
  | 'collection'
  | 'item'
  | 'itemVersion';

type WikiSuggestionStatus =
  | 'PENDING'
  | 'SIMILARITY_CHECK'
  | 'PUBLISHER_REVIEW'
  | 'COMMUNITY_VOTING'
  | 'SYSTEM_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'MERGED';

type SuggestionRow = {
  entityType: WikiSuggestionEntityType;
  id: string;
  name: string;
  suggestionStatus: WikiSuggestionStatus;
  rejectionReason?: string | null;
  createdAt: string;
  similarityMatches?: Array<{ entityId: string; entityName: string; score: number }>;
};

const entityOptions: Array<{ value: WikiSuggestionEntityType | 'all'; label: string }> = [
  { value: 'all', label: 'Todas las entidades' },
  { value: 'publisher', label: 'Publisher' },
  { value: 'collectionType', label: 'Collection Type' },
  { value: 'collectionTag', label: 'Collection Tag' },
  { value: 'collection', label: 'Collection' },
  { value: 'item', label: 'Item' },
  { value: 'itemVersion', label: 'Item Version' },
];

const statusOptions: Array<{ value: WikiSuggestionStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'PENDING', label: 'PENDING' },
  { value: 'SYSTEM_REVIEW', label: 'SYSTEM_REVIEW' },
  { value: 'APPROVED', label: 'APPROVED' },
  { value: 'REJECTED', label: 'REJECTED' },
  { value: 'MERGED', label: 'MERGED' },
];

function normalizeRows(payload: any): SuggestionRow[] {
  const rows = Array.isArray(payload?.items) ? payload.items : [];
  return rows.map((row: any) => ({
    entityType: row.entityType,
    id: row.id,
    name: row.name,
    suggestionStatus: row.suggestionStatus,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt,
    similarityMatches: Array.isArray(row.similarityMatches) ? row.similarityMatches : [],
  }));
}

export default function Page() {
  const { actorId, authUserId, isLoading: actorLoading } = useActorId();
  const moderatorId = actorId || authUserId;

  const [rows, setRows] = useState<SuggestionRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [entityFilter, setEntityFilter] = useState<WikiSuggestionEntityType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<WikiSuggestionStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [rejectReasonById, setRejectReasonById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchRows = useCallback(
    async (mode: 'initial' | 'refresh' = 'refresh') => {
      try {
        if (mode === 'initial') setIsLoading(true);
        else setIsRefreshing(true);
        setError(null);
        setSuccess(null);

        const result = await wikiApi.getAdminSuggestions({
          entityType: entityFilter === 'all' ? undefined : entityFilter,
          status: statusFilter === 'all' ? undefined : statusFilter,
          q: query.trim() || undefined,
          page: 1,
          limit: 120,
        });

        setRows(normalizeRows(result));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudieron cargar sugerencias');
      } finally {
        if (mode === 'initial') setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [entityFilter, statusFilter, query],
  );

  useEffect(() => {
    if (!actorLoading) {
      void fetchRows('initial');
    }
  }, [actorLoading, fetchRows]);

  const pendingCount = useMemo(
    () => rows.filter((row) => row.suggestionStatus === 'PENDING' || row.suggestionStatus === 'SYSTEM_REVIEW').length,
    [rows],
  );

  const onApprove = useCallback(
    async (row: SuggestionRow) => {
      setBusyId(row.id);
      try {
        await wikiApi.approveSuggestion(row.entityType, row.id, moderatorId || undefined);
        setSuccess('Sugerencia aprobada manualmente.');
        await fetchRows('refresh');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo aprobar la sugerencia');
      } finally {
        setBusyId(null);
      }
    },
    [fetchRows, moderatorId],
  );

  const onReject = useCallback(
    async (row: SuggestionRow) => {
      if (!moderatorId) {
        setError('No se pudo resolver el actor SYSTEM para esta operación.');
        return;
      }
      const reason = (rejectReasonById[row.id] || '').trim();
      if (!reason) {
        setError('Debes indicar un motivo para rechazar.');
        return;
      }

      setBusyId(row.id);
      try {
        await wikiApi.rejectSuggestion(row.entityType, row.id, moderatorId, reason);
        setSuccess('Sugerencia rechazada.');
        await fetchRows('refresh');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo rechazar la sugerencia');
      } finally {
        setBusyId(null);
      }
    },
    [fetchRows, moderatorId, rejectReasonById],
  );

  const onRecheck = useCallback(
    async (row: SuggestionRow) => {
      setBusyId(row.id);
      try {
        await wikiApi.recheckSuggestionSimilarity(row.entityType, row.id);
        setSuccess('Similitud recalculada y estado actualizado.');
        await fetchRows('refresh');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo recalcular similitud');
      } finally {
        setBusyId(null);
      }
    },
    [fetchRows],
  );

  const onDelete = useCallback(
    async (row: SuggestionRow) => {
      setBusyId(row.id);
      try {
        await wikiApi.deleteSuggestion(row.entityType, row.id, true);
        setSuccess('Sugerencia eliminada del sistema.');
        await fetchRows('refresh');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo eliminar la sugerencia');
      } finally {
        setBusyId(null);
      }
    },
    [fetchRows],
  );

  const onPurge = useCallback(async () => {
    try {
      setIsRefreshing(true);
      await wikiApi.purgeSuggestions({
        statuses: ['REJECTED', 'MERGED'],
        olderThanDays: 30,
        limit: 300,
      });
      setSuccess('Depuración ejecutada sobre sugerencias rechazadas/mergeadas.');
      await fetchRows('refresh');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo ejecutar depuración');
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchRows]);

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="SYSTEM · Wiki Moderation"
        subtitle="Creación, aceptación manual, rechazo, eliminación y depuración de sugerencias Wiki."
        showChecklist={false}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void onPurge()} disabled={isRefreshing}>
              <Trash2 className="h-4 w-4 mr-2" />
              Depurar
            </Button>
          </div>
        }
        rightAside={<span className="text-xs text-muted-foreground">Pendientes revisión: {pendingCount}</span>}
      />

      {error ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      ) : null}

      <div className="px-4 md:px-6 grid gap-3 md:grid-cols-4">
        <Select value={entityFilter} onValueChange={(value) => setEntityFilter(value as WikiSuggestionEntityType | 'all')}>
          <SelectTrigger>
            <SelectValue placeholder="Entidad" />
          </SelectTrigger>
          <SelectContent>
            {entityOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as WikiSuggestionStatus | 'all')}>
          <SelectTrigger>
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            {statusOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="md:col-span-2 flex items-center gap-2">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nombre..."
          />
          <Button variant="outline" onClick={() => void fetchRows('refresh')}>
            <Search className="h-4 w-4 mr-2" />
            Buscar
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      ) : (
        <div className="px-4 md:px-6 space-y-3">
          {rows.length === 0 ? (
            <div className="rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
              No hay sugerencias para los filtros actuales.
            </div>
          ) : (
            rows.map((row) => {
              const busy = busyId === row.id;
              const isReviewable = row.suggestionStatus === 'PENDING' || row.suggestionStatus === 'SYSTEM_REVIEW';

              return (
                <Card key={`${row.entityType}-${row.id}`} className="bg-background/10 border border-border/25 shadow-none">
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-medium text-foreground/90">
                        {row.entityType} · {row.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {row.suggestionStatus} · {new Date(row.createdAt).toLocaleString()}
                      </div>
                    </div>

                    {row.similarityMatches?.length ? (
                      <div className="text-xs text-muted-foreground">
                        Similaridad máxima detectada: {row.similarityMatches[0]?.score ?? 0}%
                      </div>
                    ) : null}

                    {row.rejectionReason ? (
                      <div className="text-xs text-destructive/90">Motivo rechazo: {row.rejectionReason}</div>
                    ) : null}

                    {isReviewable ? (
                      <div className="grid gap-2 md:grid-cols-2">
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" className="btn-cta" onClick={() => void onApprove(row)} disabled={busy}>
                            <CheckCircle2 className="h-4 w-4 mr-2" />
                            Aprobar
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void onRecheck(row)} disabled={busy}>
                            <ShieldAlert className="h-4 w-4 mr-2" />
                            Recalcular similitud
                          </Button>
                        </div>

                        <div className="space-y-2">
                          <Input
                            placeholder="Motivo rechazo"
                            value={rejectReasonById[row.id] || ''}
                            onChange={(event) =>
                              setRejectReasonById((prev) => ({ ...prev, [row.id]: event.target.value }))
                            }
                          />
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-destructive/40 text-destructive hover:bg-destructive/10"
                              onClick={() => void onReject(row)}
                              disabled={busy}
                            >
                              <XCircle className="h-4 w-4 mr-2" />
                              Rechazar
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => void onDelete(row)} disabled={busy}>
                              <Trash2 className="h-4 w-4 mr-2" />
                              Eliminar
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-end">
                        <Button size="sm" variant="outline" onClick={() => void onDelete(row)} disabled={busy}>
                          <Trash2 className="h-4 w-4 mr-2" />
                          Eliminar
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
