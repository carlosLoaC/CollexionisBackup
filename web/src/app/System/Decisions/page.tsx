'use client';

import { governanceApi } from '@collexionis/lib/api';
import type { GovernanceSuggestion } from '@collexionis/lib/contracts';
import { useCallback, useEffect, useMemo, useState } from 'react';

type Stage = 'system' | 'expert';
type Decision = 'APPROVE' | 'REJECT' | 'ESCALATE_EXPERT';

type RowState = {
  reasoning: string;
  busy: boolean;
  error: string | null;
};

export default function SystemDecisionsPage() {
  const [stage, setStage] = useState<Stage>('system');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<GovernanceSuggestion[]>([]);
  const [rows, setRows] = useState<Record<string, RowState>>({});

  const load = useCallback(async (which: Stage) => {
    setLoading(true);
    setError(null);
    try {
      const data =
        which === 'system'
          ? await governanceApi.getSystemDecisionQueue({ limit: 100 })
          : await governanceApi.getExpertDecisionQueue({ limit: 100 });
      const list = Array.isArray(data) ? data : [];
      setItems(list);
      setRows(Object.fromEntries(list.map((s) => [s.Id, { reasoning: '', busy: false, error: null }])));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible cargar la cola');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(stage);
  }, [load, stage]);

  const counts = useMemo(() => ({ count: items.length }), [items]);

  const setRow = (id: string, patch: Partial<RowState>) =>
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const decide = async (suggestion: GovernanceSuggestion, decision: Decision) => {
    const row = rows[suggestion.Id];
    const reasoning = (row?.reasoning || '').trim();
    if (decision === 'REJECT' && !reasoning) {
      setRow(suggestion.Id, { error: 'Una rechazo requiere razonamiento.' });
      return;
    }
    setRow(suggestion.Id, { busy: true, error: null });
    try {
      if (stage === 'system') {
        await governanceApi.systemDecide(suggestion.Id, decision, reasoning || undefined);
      } else {
        if (decision === 'ESCALATE_EXPERT') {
          setRow(suggestion.Id, { busy: false, error: 'Expert no puede escalar.' });
          return;
        }
        await governanceApi.expertDecide(suggestion.Id, decision, reasoning || undefined);
      }
      setItems((prev) => prev.filter((s) => s.Id !== suggestion.Id));
    } catch (e) {
      setRow(suggestion.Id, {
        busy: false,
        error: e instanceof Error ? e.message : 'Error aplicando decisión',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Decisiones de gobernanza</h1>
        <p className="text-muted-foreground mt-2">
          Resuelve sugerencias que escalaron al rol del sistema o requirieron veredicto experto.
        </p>
      </div>

      <div className="flex items-center gap-2 border-b border-border/25 pb-2">
        {(['system', 'expert'] as Stage[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStage(s)}
            className={`rounded-md px-3 py-1.5 text-sm transition ${
              stage === s
                ? 'border border-accent/40 bg-accent/15 text-foreground'
                : 'border border-transparent text-muted-foreground hover:text-foreground hover:bg-background/40'
            }`}
          >
            {s === 'system' ? 'Pendientes SYSTEM' : 'Pendientes EXPERT'}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void load(stage)}
          className="ml-auto rounded-md border border-border/30 bg-background/30 px-3 py-1.5 text-xs hover:bg-background/50"
        >
          Recargar
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-border/25 bg-background/10 p-8 text-center text-sm text-muted-foreground">
          Cargando…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-border/25 bg-background/10 p-8 text-center text-sm text-muted-foreground">
          No hay sugerencias en {stage === 'system' ? 'PENDING_SYSTEM' : 'PENDING_EXPERT'}.
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{counts.count} en cola</p>
          <div className="space-y-3">
            {items.map((s) => {
              const row = rows[s.Id] || { reasoning: '', busy: false, error: null };
              return (
                <div key={s.Id} className="rounded-xl border border-border/25 bg-background/10 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-x-2 text-xs">
                      <span className="rounded-md border border-border/30 bg-background/30 px-2 py-0.5 font-mono">
                        {s.EntityType}
                      </span>
                      <span className="text-muted-foreground">{s.TableName}.{s.FieldName}</span>
                      <span className="rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5">
                        {s.Status}
                      </span>
                    </div>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      {new Date(s.CreatedAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg border border-border/20 bg-background/20 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Valor anterior</p>
                      <p className="mt-1 break-all font-mono text-xs">{s.OldValue ?? <em className="text-muted-foreground">vacío</em>}</p>
                    </div>
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-emerald-300">Valor propuesto</p>
                      <p className="mt-1 break-all font-mono text-xs">{s.NewValue ?? <em className="text-muted-foreground">vacío</em>}</p>
                    </div>
                  </div>

                  <div className="text-xs text-muted-foreground">
                    Entidad: <code className="font-mono">{s.EntityId}</code> · Propuesto por:{' '}
                    <code className="font-mono">{(s.ProposedBy || '').slice(0, 8) || '—'}</code> · Votos: ✓
                    {s.Votes.Approve} / ✗{s.Votes.Reject}
                  </div>

                  <textarea
                    value={row.reasoning}
                    onChange={(e) => setRow(s.Id, { reasoning: e.target.value, error: null })}
                    placeholder="Razonamiento (obligatorio si rechazas)"
                    rows={2}
                    className="w-full rounded-lg border border-border/20 bg-background/30 px-3 py-2 text-xs outline-none focus:border-accent/40"
                  />

                  {row.error && <div className="text-xs text-destructive">{row.error}</div>}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={row.busy}
                      onClick={() => void decide(s, 'APPROVE')}
                      className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-200 disabled:opacity-40 hover:bg-emerald-500/25"
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      disabled={row.busy}
                      onClick={() => void decide(s, 'REJECT')}
                      className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive disabled:opacity-40 hover:bg-destructive/20"
                    >
                      Rechazar
                    </button>
                    {stage === 'system' && (
                      <button
                        type="button"
                        disabled={row.busy}
                        onClick={() => void decide(s, 'ESCALATE_EXPERT')}
                        className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 disabled:opacity-40 hover:bg-amber-500/20"
                      >
                        Escalar a experto
                      </button>
                    )}
                    {row.busy && <span className="text-xs text-muted-foreground">Aplicando…</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
