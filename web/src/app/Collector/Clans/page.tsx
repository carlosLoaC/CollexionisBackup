'use client';

import { governanceApi, profileApi } from '@collexionis/lib/api';
import { useEffect, useMemo, useState } from 'react';

export default function ClanesPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const [leaders, govSuggestions] = await Promise.all([
          profileApi.getLeaderboard(120),
          governanceApi.listSuggestions(),
        ]);
        setLeaderboard(Array.isArray(leaders) ? leaders : []);
        setSuggestions(Array.isArray(govSuggestions) ? govSuggestions : []);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudieron cargar los clanes');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, []);

  const clanCandidates = useMemo(() => {
    const grouped = new Map<string, { count: number; avgXp: number; users: string[] }>();
    for (const user of leaderboard) {
      const country = String(user?.countryCode || 'GLOBAL').toUpperCase();
      const display = user?.displayName || user?.username || user?.id || 'Usuario';
      const xp = Number(user?.xp || 0);
      const prev = grouped.get(country);
      if (!prev) {
        grouped.set(country, { count: 1, avgXp: xp, users: [display] });
      } else {
        const total = prev.avgXp * prev.count + xp;
        const nextCount = prev.count + 1;
        grouped.set(country, {
          count: nextCount,
          avgXp: total / nextCount,
          users: [...prev.users, display],
        });
      }
    }
    return Array.from(grouped.entries())
      .map(([country, info]) => ({ country, ...info }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }, [leaderboard]);

  const activeClanProposals = useMemo(
    () => suggestions.filter((entry: any) => `${entry?.EntityType || ''} ${entry?.FieldName || ''} ${entry?.NewValue || ''}`.toUpperCase().includes('CLAN')),
    [suggestions],
  );

  return (
    <section className="space-y-6 pb-10">
      <div>
        <h1 className="text-3xl font-bold">Clanes</h1>
        <p className="text-muted-foreground mt-2">Descubre clanes sugeridos por comunidad según leaderboard real.</p>
      </div>

      {error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Jugadores analizados</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : leaderboard.length}</p></div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Clanes sugeridos</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : clanCandidates.length}</p></div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Propuestas governance</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : activeClanProposals.length}</p></div>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4">
        <h2 className="font-semibold mb-3">Candidatos de clan por región</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {clanCandidates.map((entry) => (
            <div key={entry.country} className="rounded-lg border border-border/20 p-3">
              <p className="font-medium">{entry.country}</p>
              <p className="text-xs text-muted-foreground mt-1">Integrantes: {entry.count}</p>
              <p className="text-xs text-muted-foreground">XP promedio: {Math.round(entry.avgXp)}</p>
              <p className="text-xs text-muted-foreground mt-2 truncate">Líder potencial: {entry.users[0] || '—'}</p>
            </div>
          ))}
          {!loading && clanCandidates.length === 0 && <div className="text-muted-foreground text-sm">Sin datos suficientes para sugerir clanes.</div>}
        </div>
      </div>
    </section>
  );
}
