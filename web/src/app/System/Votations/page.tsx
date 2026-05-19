'use client';

import { governanceApi, wikiApi } from '@collexionis/lib/api';
import { useEffect, useMemo, useState } from 'react';

export default function SystemVotationsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [wikiPending, setWikiPending] = useState<any[]>([]);
  const [form, setForm] = useState({ type: 'COMMUNITY_VOTE', title: '', description: '' });
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [gov, wiki] = await Promise.all([
        governanceApi.listSuggestions(),
        wikiApi.getAdminSuggestions({ status: 'COMMUNITY_VOTING', page: 1, limit: 100 }),
      ]);
      setSuggestions(Array.isArray(gov) ? gov : []);
      setWikiPending(Array.isArray(wiki?.items) ? wiki.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar votaciones');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const byType = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of suggestions) {
      const type = String(entry?.EntityType || 'UNKNOWN');
      map.set(type, (map.get(type) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [suggestions]);

  const submit = async () => {
    if (!form.title.trim()) return;
    setSubmitting(true);
    try {
      await governanceApi.createSuggestion({
        EntityType: 'COLLECTION',
        TableName: 'Collection',
        FieldName: 'description',
        EntityId: 'system-votations',
        OldValue: 'none',
        NewValue: `${form.type}: ${form.title.trim()}${form.description.trim() ? `\n${form.description.trim()}` : ''}`,
      });
      setForm({ type: 'COMMUNITY_VOTE', title: '', description: '' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear sugerencia');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Votaciones Wiki</h1>
        <p className="text-muted-foreground mt-2">
          Gobernanza comunitaria real sobre propuestas y sugerencias wiki.
        </p>
      </div>

      {error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Sugerencias governance</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : suggestions.length}</p></div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Wiki en COMMUNITY_VOTING</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : wikiPending.length}</p></div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Tipos activos</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : byType.length}</p></div>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4 space-y-3">
        <h2 className="font-semibold">Crear propuesta de votación</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input value={form.type} onChange={(e) => setForm((prev) => ({ ...prev, type: e.target.value }))} className="rounded-md border border-border/30 bg-background/40 px-3 py-2 text-sm" placeholder="Tipo" />
          <input value={form.title} onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))} className="rounded-md border border-border/30 bg-background/40 px-3 py-2 text-sm md:col-span-2" placeholder="Título" />
          <textarea value={form.description} onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))} className="rounded-md border border-border/30 bg-background/40 px-3 py-2 text-sm md:col-span-3 min-h-[90px]" placeholder="Descripción" />
        </div>
        <button onClick={() => void submit()} disabled={submitting} className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50">{submitting ? 'Enviando...' : 'Publicar propuesta'}</button>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4 overflow-x-auto">
        <h2 className="font-semibold mb-3">Historial governance</h2>
        <table className="w-full text-sm">
          <thead className="text-left"><tr className="border-b border-border/20"><th className="py-2">Tipo</th><th className="py-2">Título</th><th className="py-2">Fecha</th></tr></thead>
          <tbody>
            {suggestions.map((entry) => (
              <tr key={String(entry?.Id)} className="border-b border-border/10 last:border-0">
                <td className="py-2">{entry?.EntityType || '—'}</td>
                <td className="py-2">{entry?.FieldName || entry?.TableName || '—'}</td>
                <td className="py-2">{entry?.CreatedAt ? new Date(entry.CreatedAt).toLocaleString() : '—'}</td>
              </tr>
            ))}
            {!loading && suggestions.length === 0 && <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">Sin sugerencias.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
