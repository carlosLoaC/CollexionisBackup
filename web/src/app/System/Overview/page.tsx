'use client';

import { profileApi, tradingApi, wikiApi } from '@collexionis/lib/api';
import { useEffect, useState } from 'react';

export default function SystemReportsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<{
    totalUsers: number;
    activeUsers: number;
    totalTransactions: number;
    disputedTransactions: number;
    openDisputes: number;
    suggestionsTotal: number;
    suggestionsApproved: number;
    suggestionsRejected: number;
  } | null>(null);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const [profiles, transactions, openDisputes, suggestions] = await Promise.all([
          profileApi.getAdminProfiles({ page: 1, limit: 300 }),
          tradingApi.getAdminTransactionsModel(),
          tradingApi.getAdminDisputesModel('OPEN'),
          wikiApi.getAdminSuggestions({ page: 1, limit: 300 }),
        ]);

        const users = Array.isArray(profiles?.items) ? profiles.items : [];
        const tx = Array.isArray(transactions) ? transactions : [];
        const disputes = Array.isArray(openDisputes) ? openDisputes : [];
        const sugg = Array.isArray(suggestions?.items) ? suggestions.items : [];

        const approved = sugg.filter((entry: any) => String(entry?.status || '').toUpperCase() === 'APPROVED').length;
        const rejected = sugg.filter((entry: any) => String(entry?.status || '').toUpperCase() === 'REJECTED').length;
        const disputedTransactions = tx.filter((entry: any) => String(entry?.status || '').toUpperCase() === 'DISPUTED').length;

        setReport({
          totalUsers: Number(profiles?.total || users.length || 0),
          activeUsers: users.filter((entry: any) => String(entry?.actor?.status || '') === 'ACTIVE').length,
          totalTransactions: tx.length,
          disputedTransactions,
          openDisputes: disputes.length,
          suggestionsTotal: sugg.length,
          suggestionsApproved: approved,
          suggestionsRejected: rejected,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No fue posible construir reportes');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, []);

  const approvalRate = report && report.suggestionsTotal > 0
    ? Math.round((report.suggestionsApproved / report.suggestionsTotal) * 100)
    : 0;

  const disputeRate = report && report.totalTransactions > 0
    ? Math.round((report.disputedTransactions / report.totalTransactions) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Reportes del Sistema</h1>
        <p className="text-muted-foreground mt-2">
          Reporte consolidado de usuarios, trading y moderación wiki.
        </p>
      </div>

      {error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-sm text-muted-foreground">Usuarios activos</p>
          <p className="text-2xl font-semibold mt-1">{loading ? '…' : `${report?.activeUsers ?? 0} / ${report?.totalUsers ?? 0}`}</p>
        </div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-sm text-muted-foreground">Transacciones disputadas</p>
          <p className="text-2xl font-semibold mt-1">{loading ? '…' : `${report?.disputedTransactions ?? 0} (${disputeRate}%)`}</p>
        </div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-sm text-muted-foreground">Disputas abiertas</p>
          <p className="text-2xl font-semibold mt-1">{loading ? '…' : report?.openDisputes ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-sm text-muted-foreground">Aprobación wiki</p>
          <p className="text-2xl font-semibold mt-1">{loading ? '…' : `${approvalRate}%`}</p>
        </div>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4">
        <h2 className="font-semibold">Detalle moderación wiki</h2>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg border border-border/20 p-3">Total sugerencias: <strong>{loading ? '…' : report?.suggestionsTotal ?? 0}</strong></div>
          <div className="rounded-lg border border-border/20 p-3">Aprobadas: <strong>{loading ? '…' : report?.suggestionsApproved ?? 0}</strong></div>
          <div className="rounded-lg border border-border/20 p-3">Rechazadas: <strong>{loading ? '…' : report?.suggestionsRejected ?? 0}</strong></div>
        </div>
      </div>
    </div>
  );
}
