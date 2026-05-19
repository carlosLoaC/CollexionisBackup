'use client';

import {
  governanceApi,
  wikiApi,
  type WikiMergeEntityType,
  type WikiMergePreview,
} from '@collexionis/lib/api';
import { useCallback, useEffect, useMemo, useState } from 'react';

const ENTITY_OPTIONS: WikiMergeEntityType[] = [
  'COLLECTION',
  'ITEM',
  'ITEM_VERSION',
  'COLLECTION_TAG',
  'COLLECTION_TYPE',
  'PUBLISHER',
];

type SearchHit = { id: string; name: string };

function pickRecords(payload: unknown): Record<string, unknown>[] {
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as Record<string, unknown>;
  for (const key of ['items', 'results', 'data']) {
    const v = obj[key];
    if (Array.isArray(v)) return v as Record<string, unknown>[];
  }
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  return [];
}

function toHit(rec: Record<string, unknown>): SearchHit | null {
  const id = (rec.id || rec.Id) as string | undefined;
  const name =
    (rec.name as string | undefined) ||
    (rec.Name as string | undefined) ||
    (rec.versionName as string | undefined) ||
    (rec.title as string | undefined);
  if (!id) return null;
  return { id, name: name || '(sin nombre)' };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function searchEntity(entity: WikiMergeEntityType, query: string): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    switch (entity) {
      case 'COLLECTION': {
        const r = await wikiApi.searchCollections(q);
        return pickRecords(r).map(toHit).filter(Boolean) as SearchHit[];
      }
      case 'ITEM': {
        const r = await wikiApi.searchItems(q);
        return pickRecords(r).map(toHit).filter(Boolean) as SearchHit[];
      }
      case 'PUBLISHER': {
        const r = await wikiApi.searchPublishers(q);
        return (r as Record<string, unknown>[]).map(toHit).filter(Boolean) as SearchHit[];
      }
      case 'COLLECTION_TAG': {
        const r = await wikiApi.searchCollectionTags(q);
        return (r as Record<string, unknown>[]).map(toHit).filter(Boolean) as SearchHit[];
      }
      case 'COLLECTION_TYPE': {
        const r = await wikiApi.searchCollectionTypes(q);
        return (r as Record<string, unknown>[]).map(toHit).filter(Boolean) as SearchHit[];
      }
      default:
        return [];
    }
  } catch {
    return [];
  }
}

function EntityPicker({
  label,
  entity,
  value,
  onChange,
  accent,
}: {
  label: string;
  entity: WikiMergeEntityType;
  value: string;
  onChange: (id: string) => void;
  accent: 'destructive' | 'emerald';
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const searchable = entity !== 'ITEM_VERSION';

  useEffect(() => {
    setHits([]);
    setQuery('');
  }, [entity]);

  const runSearch = useCallback(async () => {
    if (!searchable) return;
    setSearching(true);
    const r = await searchEntity(entity, query);
    setHits(r.slice(0, 12));
    setSearching(false);
  }, [entity, query, searchable]);

  const borderClass =
    accent === 'destructive'
      ? 'border-destructive/30 bg-destructive/5'
      : 'border-emerald-500/30 bg-emerald-500/5';
  const labelColor = accent === 'destructive' ? 'text-destructive' : 'text-emerald-300';

  return (
    <div className={`rounded-xl border ${borderClass} p-4 space-y-3`}>
      <p className={`text-xs uppercase tracking-wider ${labelColor}`}>{label}</p>

      <input
        type="text"
        placeholder="UUID exacto"
        value={value}
        onChange={(e) => onChange(e.target.value.trim())}
        className="w-full rounded-lg border border-border/30 bg-background/40 px-3 py-2 text-xs font-mono outline-none focus:border-accent/60"
      />

      {searchable && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder={`Buscar ${entity.toLowerCase()} por nombre…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void runSearch();
              }}
              className="flex-1 rounded-lg border border-border/20 bg-background/30 px-3 py-2 text-xs outline-none"
            />
            <button
              type="button"
              onClick={() => void runSearch()}
              className="rounded-lg border border-border/30 bg-background/30 px-3 py-2 text-xs hover:bg-background/50"
              disabled={searching || !query.trim()}
            >
              {searching ? '…' : 'Buscar'}
            </button>
          </div>

          {hits.length > 0 && (
            <ul className="max-h-48 overflow-auto rounded-lg border border-border/20 bg-background/20 divide-y divide-border/10">
              {hits.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => onChange(h.id)}
                    className={`w-full text-left px-3 py-2 text-xs hover:bg-background/40 ${
                      value === h.id ? 'bg-background/40' : ''
                    }`}
                  >
                    <div className="truncate">{h.name}</div>
                    <code className="text-[10px] font-mono text-muted-foreground">{h.id}</code>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function SystemMergePage() {
  const [entity, setEntity] = useState<WikiMergeEntityType>('ITEM');
  const [sourceId, setSourceId] = useState('');
  const [canonicalId, setCanonicalId] = useState('');
  const [reason, setReason] = useState('');

  const [preview, setPreview] = useState<WikiMergePreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const valid = useMemo(() => {
    return (
      UUID_RE.test(sourceId) &&
      UUID_RE.test(canonicalId) &&
      sourceId.toLowerCase() !== canonicalId.toLowerCase()
    );
  }, [sourceId, canonicalId]);

  const reset = () => {
    setPreview(null);
    setError(null);
    setSuccess(null);
  };

  const runPreview = async () => {
    reset();
    setPreviewing(true);
    try {
      const p = await governanceApi.previewWikiMerge({
        entityType: entity,
        sourceId,
        canonicalId,
      });
      setPreview(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error en preview');
    } finally {
      setPreviewing(false);
    }
  };

  const runExecute = async () => {
    if (!preview) return;
    setError(null);
    setSuccess(null);
    setExecuting(true);
    try {
      const r = await governanceApi.executeWikiMerge({
        entityType: entity,
        sourceId,
        canonicalId,
        reason: reason.trim() || undefined,
      });
      setSuccess(`Merge ejecutado. Audit ${r.adminActorId} @ ${r.appliedAt}`);
      setPreview(null);
      setSourceId('');
      setCanonicalId('');
      setReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error ejecutando merge');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Merge de entidades wiki</h1>
        <p className="text-muted-foreground mt-2">
          Fusiona una entidad <strong className="text-destructive">source</strong> en su{' '}
          <strong className="text-emerald-300">canonical</strong>. Toda referencia de usuarios
          (inventario, wishlist, etc.) se redirige al canonical. La operación es{' '}
          <strong>irreversible</strong>.
        </p>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4 space-y-3">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">
          Tipo de entidad
        </label>
        <select
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value as WikiMergeEntityType);
            reset();
            setSourceId('');
            setCanonicalId('');
          }}
          className="w-full rounded-lg border border-border/30 bg-background/40 px-3 py-2 text-sm outline-none"
        >
          {ENTITY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {entity === 'ITEM_VERSION' && (
          <p className="text-[11px] text-muted-foreground">
            ITEM_VERSION no tiene endpoint de búsqueda; ingresa los UUID directamente.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <EntityPicker
          label="Source (será absorbido)"
          entity={entity}
          value={sourceId}
          onChange={(v) => {
            setSourceId(v);
            reset();
          }}
          accent="destructive"
        />
        <EntityPicker
          label="Canonical (recibe todo)"
          entity={entity}
          value={canonicalId}
          onChange={(v) => {
            setCanonicalId(v);
            reset();
          }}
          accent="emerald"
        />
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4 space-y-2">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">
          Motivo (recomendado, queda en AdminActionAudit)
        </label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
          placeholder="Ej: Confirmado duplicado tras revisión manual de tickets #123"
          className="w-full rounded-lg border border-border/20 bg-background/30 px-3 py-2 text-xs outline-none focus:border-accent/40"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {success}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!valid || previewing}
          onClick={() => void runPreview()}
          className="rounded-lg border border-accent/40 bg-accent/15 px-4 py-2 text-sm disabled:opacity-40 hover:bg-accent/25"
        >
          {previewing ? 'Calculando…' : 'Calcular impacto'}
        </button>
        {!valid && (sourceId || canonicalId) && (
          <span className="text-xs text-amber-300 self-center">
            UUIDs inválidos o iguales.
          </span>
        )}
      </div>

      {preview && (
        <div className="rounded-xl border border-accent/30 bg-accent/5 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-destructive">Source</p>
              <p className="font-semibold">{preview.sourceName}</p>
              <code className="text-[10px] font-mono text-muted-foreground">
                {preview.sourceId}
              </code>
            </div>
            <span className="text-2xl">→</span>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-emerald-300">Canonical</p>
              <p className="font-semibold">{preview.canonicalName}</p>
              <code className="text-[10px] font-mono text-muted-foreground">
                {preview.canonicalId}
              </code>
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              Impacto (filas a redirigir)
            </p>
            <ul className="grid grid-cols-2 md:grid-cols-3 gap-1 font-mono text-[11px]">
              {Object.entries(preview.impact).map(([k, v]) => (
                <li key={k} className="rounded border border-border/20 bg-background/20 px-2 py-1">
                  {k}: <span className="text-foreground">{String(v)}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            disabled={executing}
            onClick={() => void runExecute()}
            className="rounded-lg border border-destructive/50 bg-destructive/15 px-4 py-2 text-sm text-destructive disabled:opacity-40 hover:bg-destructive/25"
          >
            {executing ? 'Ejecutando…' : 'Confirmar y ejecutar merge'}
          </button>
        </div>
      )}
    </div>
  );
}
