"use client";

import { useI18n } from '@/contexts/I18nProvider';
import { brandFont } from '@/components/shell/brand-font';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import type { WebLocale } from '@/locales/i18n';
import { cn } from '@/utils/utils';
import { Check, Gem, Languages, Moon, Scroll, SlidersHorizontal } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useCallback, useEffect, useMemo, useState } from 'react';

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();

  const email = useMemo(() => user?.email || '', [user?.email]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [context, setContext] = useState<any | null>(null);

  const languageOptions = useMemo(
    () => [
      { key: 'es', label: t('settings.languageOption.es') },
      { key: 'en', label: t('settings.languageOption.en') },
      { key: 'pt', label: t('settings.languageOption.pt') },
    ],
    [t]
  );

  const themeOptions = useMemo(
    () => [
      { key: 'petrolio', label: t('settings.themeOption.petrolio'), icon: Gem },
      { key: 'amatista', label: t('settings.themeOption.amatista'), icon: Scroll },
      { key: 'dark', label: t('settings.themeOption.dark'), icon: Moon },
    ],
    [t]
  );

  const activeTheme = theme === 'amatista' || theme === 'dark' ? theme : 'petrolio';

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/auth/individual/auth/context', { method: 'GET', cache: 'no-store', credentials: 'include' });
      const json = res.ok ? await res.json().catch(() => null) : null;
      setContext(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.loadError'));
      setContext(null);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const personal = context?.personal;
  const isInitialLoading = loading && !context;

  return (
    <section className="space-y-6 pb-10">
      <div className="px-4 md:px-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">{t('settings.panel')}</p>
          <h2 className={cn(brandFont.className, 'mt-1 text-2xl font-semibold text-foreground truncate')}>{t('settings.title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('settings.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={signOut}>
            {t('settings.signOut')}
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {isInitialLoading && (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      )}

      {!isInitialLoading && (
        <div className="px-4 md:px-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="bg-background/10 border border-border/25 shadow-none">
          <div className="p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground/90">
              <SlidersHorizontal className="h-4 w-4 text-accent" />
              {t('settings.appearance')}
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-[12px] font-medium text-foreground/90">{t('settings.theme')}</div>
                  <div className="text-[11px] text-muted-foreground">{t('settings.themeDescription')}</div>
                </div>

                <div className="rounded-2xl border border-border/40 bg-card/85 p-1.5 shadow-[0_12px_30px_hsla(var(--cx-background),0.16)] backdrop-blur-md supports-[backdrop-filter]:bg-card/78">
                  <div className="flex flex-wrap items-center gap-2">
                    {themeOptions.map((option) => {
                      const Icon = option.icon;
                      const isActive = option.key === activeTheme;

                      return (
                        <Button
                          key={option.key}
                          variant={isActive ? 'default' : 'ghost'}
                          size="sm"
                          onClick={() => setTheme(option.key)}
                          className={cn(
                            'relative gap-2 rounded-xl border px-3',
                            isActive
                              ? 'border-accent/60 bg-accent text-accent-foreground shadow-sm hover:bg-accent'
                              : 'border-transparent bg-transparent text-foreground/80 hover:border-border/60 hover:bg-background/45'
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{option.label}</span>
                          {isActive ? <Check className="h-3.5 w-3.5" /> : null}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-2">
                  <Languages className="h-4 w-4 mt-0.5 text-accent" />
                  <div>
                    <div className="text-[12px] font-medium text-foreground/90">{t('settings.language')}</div>
                    <div className="text-[11px] text-muted-foreground">{t('settings.languageDescription')}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {languageOptions.map((option) => (
                    <Button
                      key={option.key}
                      variant={locale === option.key ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setLocale(option.key as WebLocale)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card className="bg-background/10 border border-border/25 shadow-none">
          <div className="p-5">
            <div className="text-sm font-semibold text-foreground/90">{t('settings.diagnostics')}</div>

            <div className="mt-4 space-y-2 text-[12px]">
              <div className="flex items-start justify-between gap-4">
                <span className="text-muted-foreground">{t('settings.actor')}</span>
                <span className="text-foreground/90 text-right break-words max-w-[60%]">{personal?.actorId || user?.id || '—'}</span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-muted-foreground">{t('settings.role')}</span>
                <span className="text-foreground/90 text-right break-words max-w-[60%]">{personal?.role || user?.role || '—'}</span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-muted-foreground">{t('settings.email')}</span>
                <span className="text-foreground/90 text-right break-words max-w-[60%]">{email || '—'}</span>
              </div>
            </div>
          </div>
        </Card>
      </div>
      )}
    </section>
  );
}
