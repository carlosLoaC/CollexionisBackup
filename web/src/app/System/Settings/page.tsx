'use client';

import { administrationApi, type SystemSetting } from '@collexionis/lib/api';
import { useActorId } from '@/hooks/useActorId';
import { useCallback, useEffect, useMemo, useState } from 'react';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

type EditState = {
  value: string;
  description: string;
  saveState: SaveState;
  error: string | null;
};

function groupByCategory(items: SystemSetting[]): Record<string, SystemSetting[]> {
  const grouped: Record<string, SystemSetting[]> = {};
  for (const item of items) {
    const key = item.category?.trim() || 'general';
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(item);
  }
  for (const key of Object.keys(grouped)) {
    grouped[key].sort((a, b) => a.key.localeCompare(b.key));
  }
  return grouped;
}

export default function SystemSettingsPage() {
  const { actorId, authUserId } = useActorId();
  const updatedBy = actorId || authUserId || null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<SystemSetting[]>([]);
  const [edit, setEdit] = useState<Record<string, EditState>>({});
  const [filter, setFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await administrationApi.listSystemSettings({ limit: 200 });
      const data = Array.isArray(res?.items) ? res.items : [];
      setItems(data);
      setEdit(
        Object.fromEntries(
          data.map((s) => [
            s.key,
            { value: s.value, description: s.description ?? '', saveState: 'idle' as SaveState, error: null },
          ]),
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible cargar SystemSettings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const grouped = useMemo(() => {
    const trimmed = filter.trim().toLowerCase();
    const filtered = trimmed
      ? items.filter(
          (s) =>
            s.key.toLowerCase().includes(trimmed) ||
            (s.description || '').toLowerCase().includes(trimmed) ||
            (s.category || '').toLowerCase().includes(trimmed),
        )
      : items;
    return groupByCategory(filtered);
  }, [items, filter]);

  const setEditField = (key: string, patch: Partial<EditState>) => {
    setEdit((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  };

  const save = async (item: SystemSetting) => {
    const current = edit[item.key];
    if (!current) return;
    const newValue = current.value;
    const newDescription = current.description.trim();
    const noChange =
      newValue === item.value && (item.description ?? '') === newDescription;
    if (noChange) {
      setEditField(item.key, { saveState: 'saved', error: null });
      return;
    }
    setEditField(item.key, { saveState: 'saving', error: null });
    try {
      const updated = await administrationApi.updateSystemSetting(item.key, {
        value: newValue,
        description: newDescription || undefined,
        updatedBy: updatedBy || undefined,
      });
      setItems((prev) => prev.map((s) => (s.key === item.key ? updated : s)));
      setEditField(item.key, {
        value: updated.value,
        description: updated.description ?? '',
        saveState: 'saved',
        error: null,
      });
    } catch (e) {
      setEditField(item.key, {
        saveState: 'error',
        error: e instanceof Error ? e.message : 'Error guardando',
      });
    }
  };

  const reset = (item: SystemSetting) => {
    setEditField(item.key, {
      value: item.value,
      description: item.description ?? '',
      saveState: 'idle',
      error: null,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Configuración del sistema</h1>
        <p className="text-muted-foreground mt-2">
          Edita umbrales, claves y parámetros operativos. Cada cambio queda registrado por <code className="text-xs">updatedBy</code>.
        </p>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <input
          type="text"
          placeholder="Filtrar por clave, descripción o categoría…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full md:max-w-md rounded-lg border border-border/30 bg-background/40 px-3 py-2 text-sm outline-none focus:border-accent/60"
        />
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-border/30 bg-background/30 px-4 py-2 text-sm hover:bg-background/50"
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
      ) : Object.keys(grouped).length === 0 ? (
        <div className="rounded-xl border border-border/25 bg-background/10 p-8 text-center text-sm text-muted-foreground">
          No hay SystemSettings para los filtros actuales.
        </div>
      ) : (
        Object.entries(grouped)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([category, list]) => (
            <section key={category} className="space-y-3">
              <h2 className="text-xs uppercase tracking-widest text-muted-foreground">{category}</h2>
              <div className="space-y-3">
                {list.map((item) => {
                  const state = edit[item.key];
                  if (!state) return null;
                  const dirty =
                    state.value !== item.value || (item.description ?? '') !== state.description.trim();
                  const isLong = state.value.length > 80 || /[\n{[]/.test(state.value);
                  return (
                    <div
                      key={item.key}
                      className="rounded-xl border border-border/25 bg-background/10 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <code className="font-mono text-sm text-foreground">{item.key}</code>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          actualizado: {new Date(item.updatedAt).toLocaleString()}
                          {item.updatedBy ? ` · por ${item.updatedBy.slice(0, 8)}…` : ''}
                        </span>
                      </div>

                      {isLong ? (
                        <textarea
                          value={state.value}
                          onChange={(e) => setEditField(item.key, { value: e.target.value, saveState: 'idle' })}
                          rows={Math.min(10, Math.max(3, state.value.split('\n').length + 1))}
                          className="w-full rounded-lg border border-border/30 bg-background/40 px-3 py-2 font-mono text-sm outline-none focus:border-accent/60"
                          spellCheck={false}
                        />
                      ) : (
                        <input
                          type="text"
                          value={state.value}
                          onChange={(e) => setEditField(item.key, { value: e.target.value, saveState: 'idle' })}
                          className="w-full rounded-lg border border-border/30 bg-background/40 px-3 py-2 font-mono text-sm outline-none focus:border-accent/60"
                          spellCheck={false}
                        />
                      )}

                      <textarea
                        value={state.description}
                        onChange={(e) => setEditField(item.key, { description: e.target.value, saveState: 'idle' })}
                        placeholder="Descripción (opcional)"
                        rows={2}
                        className="w-full rounded-lg border border-border/20 bg-background/30 px-3 py-2 text-xs text-muted-foreground outline-none focus:border-accent/40"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <div className="text-xs">
                          {state.saveState === 'saving' && <span className="text-muted-foreground">Guardando…</span>}
                          {state.saveState === 'saved' && <span className="text-emerald-400">Guardado ✓</span>}
                          {state.saveState === 'error' && <span className="text-destructive">{state.error}</span>}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={!dirty || state.saveState === 'saving'}
                            onClick={() => reset(item)}
                            className="rounded-md border border-border/30 bg-background/30 px-3 py-1.5 text-xs disabled:opacity-40 hover:bg-background/50"
                          >
                            Descartar
                          </button>
                          <button
                            type="button"
                            disabled={!dirty || state.saveState === 'saving'}
                            onClick={() => void save(item)}
                            className="rounded-md border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs text-foreground disabled:opacity-40 hover:bg-accent/25"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
      )}
    </div>
  );
}
