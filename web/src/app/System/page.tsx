'use client';

import { profileApi, tradingApi, wikiApi } from '@collexionis/lib/api';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

type DashboardData = {
  users: number;
  activeUsers: number;
  suspendedUsers: number;
  transactions: number;
  disputesOpen: number;
  suggestionsPending: number;
  suggestionsReviewed: number;
  achievements: number;
};

export default function SystemPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const [profiles, tx, disputes, suggestions, achievements] = await Promise.all([
          profileApi.getAdminProfiles({ page: 1, limit: 200 }),
          tradingApi.getAdminTransactionsModel(),
          tradingApi.getAdminDisputesModel('OPEN'),
          wikiApi.getAdminSuggestions({ page: 1, limit: 200 }),
          profileApi.getAllAchievements(),
        ]);

        const profileItems = Array.isArray(profiles?.items) ? profiles.items : [];
        const txItems = Array.isArray(tx) ? tx : [];
        const disputeItems = Array.isArray(disputes) ? disputes : [];
        const suggestionItems = Array.isArray(suggestions?.items) ? suggestions.items : [];
        const reviewed = suggestionItems.filter((entry: any) => {
          const status = String(entry?.status || '').toUpperCase();
          return ['APPROVED', 'REJECTED', 'MERGED'].includes(status);
        }).length;
        const pending = suggestionItems.length - reviewed;

        setData({
          users: Number(profiles?.total || profileItems.length || 0),
          activeUsers: profileItems.filter((entry: any) => String(entry?.actor?.status || '') === 'ACTIVE').length,
          suspendedUsers: profileItems.filter((entry: any) => String(entry?.actor?.status || '') === 'SUSPENDED').length,
          transactions: txItems.length,
          disputesOpen: disputeItems.length,
          suggestionsPending: pending,
          suggestionsReviewed: reviewed,
          achievements: Array.isArray(achievements) ? achievements.length : 0,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No fue posible cargar el dashboard');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, []);

  const cards = useMemo(
    () => [
      { label: 'Usuarios', value: data?.users ?? 0, href: '/System/Users' },
      { label: 'Usuarios activos', value: data?.activeUsers ?? 0, href: '/System/Users' },
      { label: 'Usuarios suspendidos', value: data?.suspendedUsers ?? 0, href: '/System/Users' },
      { label: 'Transacciones', value: data?.transactions ?? 0, href: '/System/Transactions' },
      { label: 'Disputas abiertas', value: data?.disputesOpen ?? 0, href: '/System/Transactions' },
      { label: 'Compliance', value: 'Audit', href: '/System/Compliance' },
      { label: 'Wiki pendiente', value: data?.suggestionsPending ?? 0, href: '/System/Items' },
      { label: 'Wiki revisadas', value: data?.suggestionsReviewed ?? 0, href: '/System/Items' },
      { label: 'Logros', value: data?.achievements ?? 0, href: '/System/Achievements' },
    ],
    [data],
  );

  return (
    <section className="space-y-6 pb-10">
      <div>
        <h1 className="text-3xl font-bold">System Dashboard</h1>
        <p className="text-muted-foreground mt-2">Resumen operativo global en tiempo real.</p>
      </div>

      {error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="rounded-xl border border-border/25 bg-background/10 p-4 hover:bg-background/20 transition-colors">
            <p className="text-sm text-muted-foreground">{card.label}</p>
            <p className="text-2xl font-semibold mt-1">{loading ? '…' : card.value}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
