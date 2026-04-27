'use client';

import { wikiApi } from '@collexionis/lib/api';
import { useEffect, useMemo, useState } from 'react';

export default function SystemCollectionsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collections, setCollections] = useState<any[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [publishers, setPublishers] = useState<any[]>([]);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const [collectionsRes, typeRes, publisherRes] = await Promise.all([
          wikiApi.getCollections({ page: 1, limit: 150 }),
          wikiApi.getCollectionTypes(),
          wikiApi.getPublishers(),
        ]);

        setCollections(Array.isArray(collectionsRes?.items) ? collectionsRes.items : Array.isArray(collectionsRes) ? collectionsRes : []);
        setTypes(Array.isArray(typeRes?.items) ? typeRes.items : Array.isArray(typeRes) ? typeRes : []);
        setPublishers(Array.isArray(publisherRes?.items) ? publisherRes.items : Array.isArray(publisherRes) ? publisherRes : []);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo cargar colecciones wiki');
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, []);

  const topPublishers = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of collections) {
      const name = entry?.publisher?.name || entry?.publisherName || 'Sin publisher';
      map.set(name, (map.get(name) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [collections]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Colecciones Globales</h1>
        <p className="text-muted-foreground mt-2">
          Inventario wiki real: colecciones, tipos y publishers aprobados.
        </p>
      </div>

      {error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Colecciones</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : collections.length}</p></div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Tipos</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : types.length}</p></div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4"><p className="text-sm text-muted-foreground">Publishers</p><p className="text-2xl font-semibold mt-1">{loading ? '…' : publishers.length}</p></div>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4">
        <h2 className="font-semibold mb-3">Top publishers por colecciones</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          {topPublishers.map(([name, count]) => (
            <div key={name} className="rounded-lg border border-border/20 p-3 flex items-center justify-between">
              <span className="truncate pr-2">{name}</span>
              <strong>{count}</strong>
            </div>
          ))}
          {!loading && topPublishers.length === 0 && (
            <div className="text-muted-foreground">Sin datos.</div>
          )}
        </div>
      </div>
    </div>
  );
}
