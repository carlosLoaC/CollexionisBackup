'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { governanceApi } from '@collexionis/lib/api';
import { useEffect, useMemo, useState } from 'react';

export default function VotationsPage() {
	const { t, locale } = useI18n();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [form, setForm] = useState({ type: 'COMMUNITY', title: '', description: '' });
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await governanceApi.listSuggestions();
      setSuggestions(Array.isArray(list) ? list : []);
    } catch (e) {
			setError(e instanceof Error ? e.message : t('votations.errorLoad'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [t]);

  const voteRelated = useMemo(
    () => suggestions.filter((entry) => {
      const type = String(entry?.EntityType || '').toUpperCase();
      return type.includes('VOTE') || type.includes('COMMUNITY') || type.includes('CLAN');
    }),
    [suggestions],
  );

  const submit = async () => {
    if (!form.title.trim()) return;
    setSubmitting(true);
    try {
      await governanceApi.createSuggestion({
        EntityType: 'COLLECTION',
        TableName: 'Collection',
        FieldName: 'description',
        EntityId: 'collector-votations',
        OldValue: 'none',
        NewValue: `${form.type}: ${form.title.trim()}${form.description.trim() ? `\n${form.description.trim()}` : ''}`,
      });
      setForm({ type: 'COMMUNITY', title: '', description: '' });
      await load();
    } catch (e) {
			setError(e instanceof Error ? e.message : t('votations.errorCreate'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-6 pb-10">
      <div>
      <h1 className="text-3xl font-bold">{t('votations.title')}</h1>
      <p className="text-muted-foreground mt-2">{t('votations.subtitle')}</p>
      </div>

      {error && <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
			<p className="text-sm text-muted-foreground">{t('votations.totalSuggestions')}</p>
          <p className="text-2xl font-semibold mt-1">{loading ? '…' : suggestions.length}</p>
        </div>
        <div className="rounded-xl border border-border/25 bg-background/10 p-4">
			<p className="text-sm text-muted-foreground">{t('votations.voteRelated')}</p>
          <p className="text-2xl font-semibold mt-1">{loading ? '…' : voteRelated.length}</p>
        </div>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4 space-y-3">
			<h2 className="font-semibold">{t('votations.createProposal')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
			<input value={form.type} onChange={(e) => setForm((prev) => ({ ...prev, type: e.target.value }))} className="rounded-md border border-border/30 bg-background/40 px-3 py-2 text-sm" placeholder={t('votations.placeholderType')} />
			<input value={form.title} onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))} className="rounded-md border border-border/30 bg-background/40 px-3 py-2 text-sm md:col-span-2" placeholder={t('votations.placeholderTitle')} />
			<textarea value={form.description} onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))} className="rounded-md border border-border/30 bg-background/40 px-3 py-2 text-sm md:col-span-3 min-h-[90px]" placeholder={t('votations.placeholderDescription')} />
        </div>
			<button onClick={() => void submit()} disabled={submitting} className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50">{submitting ? t('votations.sending') : t('votations.sendProposal')}</button>
      </div>

      <div className="rounded-xl border border-border/25 bg-background/10 p-4 overflow-x-auto">
			<h2 className="font-semibold mb-3">{t('votations.history')}</h2>
        <table className="w-full text-sm">
			<thead className="text-left"><tr className="border-b border-border/20"><th className="py-2">{t('votations.tableType')}</th><th className="py-2">{t('votations.tableTitle')}</th><th className="py-2">{t('votations.tableDate')}</th></tr></thead>
          <tbody>
            {voteRelated.map((entry) => (
              <tr key={String(entry?.Id)} className="border-b border-border/10 last:border-0">
                <td className="py-2">{entry?.EntityType || '—'}</td>
                <td className="py-2">{entry?.FieldName || entry?.TableName || '—'}</td>
				<td className="py-2">{entry?.CreatedAt ? new Date(entry.CreatedAt).toLocaleString(locale) : '—'}</td>
              </tr>
            ))}
			{!loading && voteRelated.length === 0 && <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">{t('votations.emptyHistory')}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
