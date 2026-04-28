'use client';

import { AccountDeletionContent } from '@/components/legal/AccountDeletionContent';
import { CommunityContent } from '@/components/legal/CommunityContent';
import { CookiesContent } from '@/components/legal/CookiesContent';
import { DmcaContent } from '@/components/legal/DmcaContent';
import { EconomyContent } from '@/components/legal/EconomyContent';
import { MarketplaceContent } from '@/components/legal/MarketplaceContent';
import { PrivacyPolicyContent } from '@/components/legal/PrivacyPolicyContent';
import { TermsContent } from '@/components/legal/TermsContent';
import { BrandMark } from '@/components/shell/BrandMark';
import { brandFont, uiFont } from '@/components/shell/brand-font';
import { LEGAL_VERSIONS, type LegalDocumentId } from '@/lib/legal-versions';
import { useMemo, useState } from 'react';

type LegalEntry = {
  id: LegalDocumentId;
  label: string;
  eyebrow: string;
  render: () => React.ReactNode;
};

const legalEntries: LegalEntry[] = [
  {
    id: 'TERMS',
    label: LEGAL_VERSIONS.TERMS.title.es,
    eyebrow: 'Base contractual',
    render: () => <TermsContent embedded />,
  },
  {
    id: 'PRIVACY',
    label: LEGAL_VERSIONS.PRIVACY.title.es,
    eyebrow: 'Datos personales',
    render: () => <PrivacyPolicyContent embedded />,
  },
  {
    id: 'COOKIES',
    label: LEGAL_VERSIONS.COOKIES.title.es,
    eyebrow: 'Tecnologias de rastreo',
    render: () => <CookiesContent embedded />,
  },
  {
    id: 'COMMUNITY',
    label: LEGAL_VERSIONS.COMMUNITY.title.es,
    eyebrow: 'Comunidad',
    render: () => <CommunityContent embedded />,
  },
  {
    id: 'DMCA',
    label: LEGAL_VERSIONS.DMCA.title.es,
    eyebrow: 'Propiedad intelectual',
    render: () => <DmcaContent embedded />,
  },
  {
    id: 'MARKETPLACE',
    label: LEGAL_VERSIONS.MARKETPLACE.title.es,
    eyebrow: 'Marketplace',
    render: () => <MarketplaceContent embedded />,
  },
  {
    id: 'ECONOMY',
    label: LEGAL_VERSIONS.ECONOMY.title.es,
    eyebrow: 'Economia',
    render: () => <EconomyContent embedded />,
  },
  {
    id: 'ACCOUNT_DELETION',
    label: LEGAL_VERSIONS.ACCOUNT_DELETION.title.es,
    eyebrow: 'Derechos del usuario',
    render: () => <AccountDeletionContent embedded />,
  },
];

export function LegalCenter() {
  const [activeEntryId, setActiveEntryId] = useState<LegalDocumentId>(legalEntries[0].id);
  const activeEntry = useMemo(
    () => legalEntries.find((entry) => entry.id === activeEntryId) ?? legalEntries[0],
    [activeEntryId],
  );

  return (
    <div className={[uiFont.className, 'relative min-h-screen overflow-hidden text-foreground'].join(' ')}>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,hsl(var(--cx-background))_0%,hsl(var(--cx-surface))_50%,hsl(var(--cx-background))_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(65%_42%_at_18%_8%,hsl(var(--cx-accent)/0.14),transparent_62%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_40%_at_82%_85%,hsl(var(--cx-primary)/0.13),transparent_64%)]" />

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <header className="rounded-[2rem] border border-border/55 bg-card/35 px-5 py-6 shadow-[0_24px_90px_rgba(0,0,0,0.24)] backdrop-blur-md sm:px-7 sm:py-7">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-accent/88">
                  Collexionis Legal
                </p>
                <h1 className={[brandFont.className, 'text-3xl font-semibold leading-none tracking-tight sm:text-[3.2rem]'].join(' ')}>
                  Centro Legal
                </h1>
                <p className="max-w-3xl text-sm leading-6 text-foreground/74 sm:text-[15px]">
                  Elige exactamente que documento quieres ver desde los selectores bajo el header. Todo el contenido legal vive aqui con el mismo fondo degradado del resto de la experiencia.
                </p>
              </div>
              <BrandMark size="sm" clickable={false} className="shrink-0 self-start" />
            </div>

            <div className="overflow-x-auto border-t border-border/45 pt-4">
              <div className="flex min-w-max flex-wrap gap-2.5 sm:flex-nowrap">
                {legalEntries.map((entry) => {
                  const active = entry.id === activeEntry.id;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setActiveEntryId(entry.id)}
                      className={[
                        'rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-all sm:text-[12px]',
                        active
                          ? 'border-accent/70 bg-accent/18 text-foreground shadow-[0_0_0_1px_hsl(var(--cx-accent)/0.25)]'
                          : 'border-border/55 bg-background/35 text-foreground/68 hover:border-accent/40 hover:text-foreground',
                      ].join(' ')}
                    >
                      {entry.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </header>

        <section className="relative z-10">
          {activeEntry.render()}
        </section>
      </main>
    </div>
  );
}
