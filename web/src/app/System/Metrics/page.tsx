'use client';

import { useEffect, useMemo, useState } from 'react';

type ServiceMetric = {
  name: string;
  sourceUrl: string;
  status: 'ok' | 'error' | 'loading';
  uptime?: number;
  heapUsed?: number;
  heapTotal?: number;
  error?: string;
};

export default function SystemMetricsPage() {
  const [services, setServices] = useState<ServiceMetric[]>([
    { name: 'Auth', sourceUrl: '/api/system-health', status: 'loading' },
    { name: 'Profile', sourceUrl: '/api/system-health', status: 'loading' },
    { name: 'Wiki', sourceUrl: '/api/system-health', status: 'loading' },
    { name: 'Governance', sourceUrl: '/api/system-health', status: 'loading' },
    { name: 'Inventory', sourceUrl: '/api/system-health', status: 'loading' },
    { name: 'Trading', sourceUrl: '/api/system-health', status: 'loading' },
    { name: 'Search', sourceUrl: '/api/system-health', status: 'loading' },
    { name: 'Social', sourceUrl: '/api/system-health', status: 'loading' },
    { name: 'Storage', sourceUrl: '/api/system-health', status: 'loading' },
  ]);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/system-health', { signal: AbortSignal.timeout(7000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = await res.json();
        setServices(Array.isArray(payload?.services) ? payload.services : []);
      } catch {
        setServices((prev) => prev.map((entry) => ({ ...entry, status: 'error' as const, error: 'Health aggregator unavailable' })));
      }
    };

    void load();
    // No auto-poll. Per no-anti-sleep policy (2026-05-19): reload the page
    // to refresh metrics.
  }, []);

  const totals = useMemo(() => {
    const ok = services.filter((entry) => entry.status === 'ok');
    return {
      upServices: ok.length,
      totalServices: services.length,
      totalHeapUsedMb: ok.reduce((acc, entry) => acc + Number(entry.heapUsed || 0), 0) / 1024 / 1024,
      totalHeapMb: ok.reduce((acc, entry) => acc + Number(entry.heapTotal || 0), 0) / 1024 / 1024,
    };
  }, [services]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Métricas de Plataforma</h1>
        <p className="text-muted-foreground mt-2">
          Métricas en tiempo real de microservicios, rendimiento y recursos.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-sm text-muted-foreground">Servicios UP</p>
          <p className="text-2xl font-semibold mt-1">{totals.upServices}/{totals.totalServices}</p>
        </div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-sm text-muted-foreground">Heap utilizado</p>
          <p className="text-2xl font-semibold mt-1">{totals.totalHeapUsedMb.toFixed(1)} MB</p>
        </div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
          <p className="text-sm text-muted-foreground">Heap total</p>
          <p className="text-2xl font-semibold mt-1">{totals.totalHeapMb.toFixed(1)} MB</p>
        </div>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left">
            <tr className="border-b border-border/20">
              <th className="py-2">Servicio</th>
              <th className="py-2">Estado</th>
              <th className="py-2">Uptime (s)</th>
              <th className="py-2">Heap used</th>
              <th className="py-2">Heap total</th>
            </tr>
          </thead>
          <tbody>
            {services.map((entry) => (
              <tr key={entry.name} className="border-b border-border/10 last:border-0">
                <td className="py-2">{entry.name}</td>
                <td className="py-2">{entry.status === 'ok' ? 'OK' : entry.status === 'error' ? 'ERROR' : 'Cargando'}</td>
                <td className="py-2">{entry.uptime ? Math.floor(entry.uptime) : '—'}</td>
                <td className="py-2">{entry.heapUsed ? `${(entry.heapUsed / 1024 / 1024).toFixed(1)} MB` : '—'}</td>
                <td className="py-2">{entry.heapTotal ? `${(entry.heapTotal / 1024 / 1024).toFixed(1)} MB` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
