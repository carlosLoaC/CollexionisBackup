'use client';

import { tradingApi, wikiApi } from '@collexionis/lib/api';
import { useEffect, useMemo, useState } from 'react';

type AuditEvent = {
  id: string;
  type: 'WIKI' | 'TRANSACTION' | 'DISPUTE';
  action: string;
  when: string;
  payload: any;
};

export default function SystemAuditPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const [suggestions, transactions, disputes] = await Promise.all([
          wikiApi.getAdminSuggestions({ page: 1, limit: 80 }),
          tradingApi.getAdminTransactionsModel(),
          tradingApi.getAdminDisputesModel(),
        ]);

        const suggestionEvents: AuditEvent[] = (Array.isArray(suggestions?.items) ? suggestions.items : []).map((entry: any) => ({
          id: `wiki-${entry.id}`,
          type: 'WIKI',
          action: `Suggestion ${entry?.status || 'UNKNOWN'} (${entry?.entityType || 'entity'})`,
          when: String(entry?.updatedAt || entry?.createdAt || new Date().toISOString()),
          payload: entry,
        }));

        const txEvents: AuditEvent[] = (Array.isArray(transactions) ? transactions : []).map((entry: any) => ({
          id: `tx-${entry?.id}`,
          type: 'TRANSACTION',
          action: `Transaction ${entry?.status || 'UNKNOWN'}`,
          when: String(entry?.updatedAt || entry?.createdAt || new Date().toISOString()),
          payload: entry,
        }));

        const disputeEvents: AuditEvent[] = (Array.isArray(disputes) ? disputes : []).map((entry: any) => ({
          id: `dispute-${entry?.id}`,
          type: 'DISPUTE',
          action: `Dispute ${entry?.status || 'UNKNOWN'}`,
          when: String(entry?.updatedAt || entry?.createdAt || new Date().toISOString()),
          payload: entry,
        }));

        const timeline = [...suggestionEvents, ...txEvents, ...disputeEvents]
          .sort((a, b) => new Date(b.when).getTime() - new Date(a.when).getTime())
          .slice(0, 120);

        setEvents(timeline);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo cargar auditoría');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, []);

  const summary = useMemo(() => ({
    wiki: events.filter((entry) => entry.type === 'WIKI').length,
    transactions: events.filter((entry) => entry.type === 'TRANSACTION').length,
    disputes: events.filter((entry) => entry.type === 'DISPUTE').length,
  }), [events]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Auditoría Global</h1>
        <p className="text-muted-foreground mt-2">
          Timeline consolidado de eventos críticos en wiki y trading.
        </p>
      </div>

      {error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Eventos Wiki</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : summary.wiki}</p></div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Eventos Trading</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : summary.transactions}</p></div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Eventos Disputas</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : summary.disputes}</p></div>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left">
            <tr className="border-b border-border/20">
              <th className="py-2">Tipo</th>
              <th className="py-2">Acción</th>
              <th className="py-2">Fecha</th>
              <th className="py-2">Entidad</th>
            </tr>
          </thead>
          <tbody>
            {events.map((entry) => (
              <tr key={entry.id} className="border-b border-border/10 last:border-0">
                <td className="py-2">{entry.type}</td>
                <td className="py-2">{entry.action}</td>
                <td className="py-2">{new Date(entry.when).toLocaleString()}</td>
                <td className="py-2">{entry.payload?.id || '—'}</td>
              </tr>
            ))}
            {!loading && events.length === 0 && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-muted-foreground">Sin eventos para mostrar.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
