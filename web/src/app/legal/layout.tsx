'use client';

import { BrandMark } from '@/components/shell/BrandMark';
import { uiFont } from '@/components/shell/brand-font';
import { LEGAL_VERSIONS } from '@/lib/legal-versions';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

const selectors = [
  { href: '/legal/terms', label: LEGAL_VERSIONS.TERMS.title.es },
  { href: '/legal/privacy', label: LEGAL_VERSIONS.PRIVACY.title.es },
  { href: '/legal/cookies', label: LEGAL_VERSIONS.COOKIES.title.es },
  { href: '/legal/community', label: LEGAL_VERSIONS.COMMUNITY.title.es },
  { href: '/legal/dmca', label: 'DMCA' },
  { href: '/legal/marketplace', label: LEGAL_VERSIONS.MARKETPLACE.title.es },
  { href: '/legal/economy', label: LEGAL_VERSIONS.ECONOMY.title.es },
  { href: '/legal/account-deletion', label: LEGAL_VERSIONS.ACCOUNT_DELETION.title.es },
] as const;

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);
  const selectorLoop = [...selectors, ...selectors, ...selectors];

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    // Start in the middle copy so the user can scroll both directions immediately.
    el.scrollLeft = el.scrollWidth / 3;
  }, []);

  const handleSelectorScroll = () => {
    const el = scrollRef.current;
    if (!el) return;

    const segmentWidth = el.scrollWidth / 3;
    const min = segmentWidth * 0.5;
    const max = segmentWidth * 1.5;

    // Reposition to the middle segment to simulate infinite manual scrolling.
    if (el.scrollLeft < min) {
      el.scrollLeft += segmentWidth;
    } else if (el.scrollLeft > max) {
      el.scrollLeft -= segmentWidth;
    }
  };

  return (
    <div className={[uiFont.className, 'relative min-h-screen overflow-hidden text-foreground'].join(' ')}>
      {/* Ambient gradient background — matches the rest of the experience */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,hsl(var(--cx-background))_0%,hsl(var(--cx-surface))_50%,hsl(var(--cx-background))_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(65%_42%_at_18%_8%,hsl(var(--cx-accent)/0.14),transparent_62%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_40%_at_82%_85%,hsl(var(--cx-primary)/0.13),transparent_64%)]" />

      <div className="relative z-10 mx-auto max-w-4xl px-6 sm:px-8 lg:px-10">
        {/* Top bar: logo + nav links */}
        <div className="flex items-center justify-between gap-4 border-b border-border/50 py-6">
          <BrandMark size="sm" />
          <div className="flex items-center text-sm text-muted-foreground">
            <Link href="/" className="transition hover:text-foreground">
              Inicio
            </Link>
          </div>
        </div>

        {/* Selector strip in one infinite horizontal line */}
        <div className="relative overflow-hidden py-4">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-[linear-gradient(90deg,hsl(var(--cx-background))_0%,transparent_100%)]" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-[linear-gradient(270deg,hsl(var(--cx-background))_0%,transparent_100%)]" />

          <div
            ref={scrollRef}
            onScroll={handleSelectorScroll}
            className="legal-selector-scroll overflow-x-auto overflow-y-hidden"
            aria-label="Selector de documentos legales"
          >
            <div className="flex w-max items-center gap-2 whitespace-nowrap py-1">
              {selectorLoop.map(({ href, label }, index) => {
                const active =
                  pathname === href ||
                  (href === '/legal/terms' && pathname === '/legal/terminos') ||
                  (href === '/legal/account-deletion' && pathname === '/account-deletion');

                return (
                  <Link
                    key={`${href}-${index}`}
                    href={href}
                    className={[
                      'whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition-all sm:text-[11px]',
                      active
                        ? 'border-accent/70 bg-accent/18 text-foreground shadow-[0_0_0_1px_hsl(var(--cx-accent)/0.25)]'
                        : 'border-border/55 bg-background/35 text-foreground/68 hover:border-accent/40 hover:text-foreground',
                    ].join(' ')}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Document content */}
        {children}
      </div>

      <style jsx>{`
        .legal-selector-scroll {
          scrollbar-width: none;
          -ms-overflow-style: none;
          scroll-behavior: auto;
        }

        .legal-selector-scroll::-webkit-scrollbar {
          display: none;
        }
      `}</style>
    </div>
  );
}
