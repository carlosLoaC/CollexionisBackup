'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { useEffect, useState } from 'react';

interface ServiceHealth {
  name: string;
  sourceUrl: string;
  status: 'loading' | 'ok' | 'error';
  uptime?: number;
  memoryUsed?: number;
  httpStatus?: number;
  error?: string;
}

export default function SystemHealthPage() {
	const { t } = useI18n();
  const [services, setServices] = useState<ServiceHealth[]>([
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
    const checkHealth = async () => {
      try {
        const res = await fetch('/api/system-health', { signal: AbortSignal.timeout(7000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const rows = Array.isArray(data?.services) ? data.services : [];
        setServices(rows);
      } catch {
        setServices((prev) => prev.map((svc) => ({ ...svc, status: 'error' as const, error: t('health.aggregatorUnavailable') })));
      }
    };
    void checkHealth();
    // NOTE: no auto-poll. Per no-anti-sleep policy (2026-05-19), we never
    // periodically ping backend /health endpoints — that burns Render free-tier
    // hours. Use the "Refresh" action below or reload the page to re-check.
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t('health.title')}</h1>
        <p className="text-muted-foreground mt-2">
          {t('health.subtitle')}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {services.map((svc) => (
          <div
            key={svc.name}
            className={`border rounded-lg p-4 ${svc.status === 'ok' ? 'bg-green-50 border-green-200' : svc.status === 'error' ? 'bg-red-50 border-red-200' : 'bg-gray-50'}`}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold">{svc.name}</h3>
              <span
                className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${svc.status === 'ok' ? 'bg-green-100 text-green-800' : svc.status === 'error' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'}`}
              >
                {svc.status === 'ok' ? t('health.statusOk') : svc.status === 'error' ? t('health.statusError') : t('health.statusLoading')}
              </span>
            </div>
            {svc.status === 'ok' && (
              <div className="text-xs text-muted-foreground space-y-1">
                {svc.uptime && <div>{t('health.uptime', { seconds: Math.floor(svc.uptime) })}</div>}
                {svc.memoryUsed && (
					<div>{t('health.memory', { mb: (svc.memoryUsed / 1024 / 1024).toFixed(1) })}</div>
                )}
              </div>
            )}
            {svc.status === 'error' && (
				<div className="text-xs text-red-600">{t('health.notResponding', { reason: svc.error || 'timeout/error' })}</div>
            )}
          </div>
        ))}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm">
			<p className="font-medium text-blue-900">{t('health.noteTitle')}</p>
        <p className="text-blue-800 mt-1">
				{t('health.noteBody')}
        </p>
      </div>
    </div>
  );
}
