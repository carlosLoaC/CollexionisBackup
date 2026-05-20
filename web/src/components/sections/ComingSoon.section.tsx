'use client';

import Link from 'next/link';
import {
  Brain,
  Compass,
  Eye,
  Globe,
  HeartHandshake,
  ScrollText,
  Trophy,
  Users,
} from 'lucide-react';
import { useState } from 'react';

import { useI18n } from '@/contexts/I18nProvider';
import { brandFont, uiFont } from '@/components/shell/brand-font';
import { BrandMark } from '@/components/shell/BrandMark';
import { SectionTitle } from '@/components/sections/SectionTitle';
import { PioneerForm } from '@/components/forms/Pioneer.form';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

/**
 * Coming Soon — 3 panels (Origen / Sentido / Acceso) with snap-y pager.
 * Panel 3 has a CTA button that opens the Pioneer registration form in a
 * compact dialog (registration + WhatsApp opt-in in a single step).
 */
export default function ComingSoonSection() {
  const { t } = useI18n();

  return (
    <div className={[uiFont.className, 'comingsoon-shell relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-visible'].join(' ')}>
      {/* Ambient background layers — rebalanced gradient weight */}
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(180deg,hsl(var(--cx-background))_0%,hsl(var(--cx-surface))_50%,hsl(var(--cx-background))_100%)]" />
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(65%_42%_at_18%_8%,hsl(var(--cx-accent)/0.14),transparent_62%)]" />
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_40%_at_82%_85%,hsl(var(--cx-primary)/0.13),transparent_64%)]" />

      <main className="relative z-10 h-[100dvh] min-h-[100dvh] w-full snap-y snap-proximity md:snap-mandatory [@media(max-height:820px)]:snap-proximity overflow-y-auto [@media(max-height:820px)]:overscroll-y-auto [@media(min-height:821px)]:overscroll-y-contain [scrollbar-gutter:stable] [-webkit-overflow-scrolling:touch] touch-pan-y scroll-smooth">
        <PanelOrigen t={t} />
        <PanelSentido t={t} />
        <PanelAcceso t={t} />
      </main>
    </div>
  );
}

/* ─────────────── Panel 1 — Origen ─────────────── */

function PanelOrigen({ t }: { t: (k: string) => string }) {
  const splitAtTwoWords = (text: string) => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length <= 2) return [text, ''];
    return [words.slice(0, 2).join(' '), words.slice(2).join(' ')];
  };

  const [heroLineTop, heroLineBottom] = splitAtTwoWords(t('landing.heroHighlight'));
  const [valueLineTop, valueLineBottom] = splitAtTwoWords(t('landing.valueLine1'));

  return (
    <section
      className={[
        'relative min-h-[100dvh] w-full snap-start',
        'flex items-center justify-center overflow-visible md:overflow-hidden',
        'pt-[max(env(safe-area-inset-top),0.25rem)] sm:pt-[max(env(safe-area-inset-top),0.4rem)] pb-[max(env(safe-area-inset-bottom),0.7rem)] sm:pb-[max(env(safe-area-inset-bottom),1rem)]',
      ].join(' ')}
    >
      <div className="mx-auto flex w-full max-w-[1320px] flex-col items-center justify-center px-4 py-4 sm:py-5 sm:px-5 lg:px-8 lg:py-10">
        <header className="mb-3 flex w-full items-center justify-center self-center lg:hidden">
          <BrandMark size="md" clickable={false} />
        </header>
        <div className="mx-auto grid w-full max-w-[1240px] grid-cols-1 grid-rows-[auto_auto] gap-6 sm:gap-6 lg:grid-cols-2 lg:grid-rows-1 lg:gap-12 lg:items-center">
          {/* LEFT — Hero */}
          <div className="order-2 flex min-h-0 w-full items-center justify-center lg:order-1">
            <div className="relative flex w-full max-w-[36rem] max-sm:max-w-[25rem] max-sm:min-h-[19.6rem] flex-col items-center justify-center px-2 sm:px-3 text-center overflow-visible">
              <div className="pointer-events-none absolute left-1/2 top-5 hidden h-24 w-24 -translate-x-1/2 rounded-full border border-accent/20 opacity-35 blur-[1px] sm:block" />
              <div className="pointer-events-none absolute left-1/2 top-24 hidden h-28 w-28 -translate-x-1/2 rounded-full bg-accent/10 blur-3xl sm:block" />

              <div className="relative z-10 flex w-full flex-col items-center gap-2.5 px-2 py-1.5 sm:gap-2 sm:py-2.5">
                {/* Slogan — accent compact */}
                <p
                  className={[
                    'w-full max-w-[28rem]',
                    'text-[8.7px] sm:text-[11px]',
                    'font-semibold uppercase tracking-[0.14em] sm:tracking-[0.24em] whitespace-nowrap max-[360px]:whitespace-normal',
                    'text-[hsl(var(--cx-accent))]',
                    '[text-shadow:0_0_8px_hsl(var(--cx-accent)/0.52),0_0_22px_hsl(var(--cx-accent)/0.2)]',
                  ].join(' ')}
                >
                  {t('landing.heroPrefix')}
                </p>

                {/* Título — serif italic, compact leading */}
                <h1
                  className={[
                    brandFont.className,
                    'w-full text-[clamp(2.62rem,13.5vw,4.2rem)] sm:text-[clamp(2.55rem,6vw,4.6rem)]',
                    'font-semibold italic leading-[1.14] tracking-[-0.006em] text-foreground/98',
                    'overflow-visible',
                  ].join(' ')}
                >
                  <span className="block whitespace-nowrap max-[360px]:whitespace-normal">
                    <span className="inline-block bg-gradient-to-r from-[hsl(var(--cx-primary))] via-[hsl(var(--cx-accent))] to-[hsl(var(--cx-accent))] bg-clip-text text-transparent pb-[0.08em]">
                      {heroLineTop}
                    </span>
                  </span>
                  <span className="block whitespace-nowrap max-[360px]:whitespace-normal">
                    <span className="inline-block bg-gradient-to-r from-[hsl(var(--cx-primary))] via-[hsl(var(--cx-accent))] to-[hsl(var(--cx-accent))] bg-clip-text text-transparent pb-[0.08em]">
                      {heroLineBottom}
                    </span>
                  </span>
                  <span className="block whitespace-nowrap max-[360px]:whitespace-normal">
                    <span className="inline-block text-foreground/96 pb-[0.08em]">
                      {valueLineTop}
                    </span>
                  </span>
                  <span className="block whitespace-nowrap max-[360px]:whitespace-normal">
                    <span className="inline-block text-foreground/96 pb-[0.08em]">
                      {valueLineBottom}
                    </span>
                  </span>
                </h1>

                {/* Subtítulo — compact */}
                <p
                  className={[
                    'w-full max-w-[28rem] px-1',
                    'text-[9.2px] sm:text-[clamp(10.5px,1vw,12px)]',
                    'italic leading-[1.36] text-foreground/78',
                    '[text-wrap:balance]',
                  ].join(' ')}
                >
                  {t('landing.valueLine2')}
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT — Brand + Propuesta de valor + 3 small pillars */}
          <div className="order-3 flex min-h-0 w-full flex-col items-center justify-center gap-5 sm:gap-7 lg:order-2 lg:gap-10">
            <header className="hidden items-center justify-center lg:flex">
              <BrandMark size="lg" clickable={false} />
            </header>

            <div className="w-full max-w-[34rem] opacity-95">
              <section className="mx-auto w-full max-w-4xl space-y-4 py-1.5 text-center sm:space-y-4 sm:py-3">
                <SectionTitle
                  eyebrow={t('landing.promiseEyebrow')}
                  description={t('landing.promiseSupport')}
                />

                <div className="grid grid-cols-3 gap-2.25 text-center sm:grid-cols-1 sm:gap-3.5 lg:grid-cols-3">
                  <PromiseCard
                    icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                    title={t('landing.promiseVisualize')}
                    desc={t('landing.promiseVisualizeDesc')}
                  />
                  <PromiseCard
                    icon={<Compass className="h-4 w-4" aria-hidden="true" />}
                    title={t('landing.promiseDiscover')}
                    desc={t('landing.promiseDiscoverDesc')}
                  />
                  <PromiseCard
                    icon={<Users className="h-4 w-4" aria-hidden="true" />}
                    title={t('landing.promiseEssenceLabel')}
                    desc={t('landing.promiseEssenceLine')}
                  />
                </div>

                <p className="text-center text-[9.4px] sm:text-[clamp(10px,0.86vw,11px)] font-semibold uppercase tracking-[0.24em] text-accent/72 [text-shadow:0_0_6px_hsl(var(--cx-accent)/0.38)]">
                  {t('landing.promiseSubtitle')}
                </p>
              </section>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function PromiseCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="flex w-full flex-col items-center gap-1.25 rounded-lg border border-[hsl(var(--cx-accent)/0.34)] bg-[hsl(var(--cx-accent)/0.045)] px-1.5 py-2 transition-all duration-200 hover:border-[hsl(var(--cx-accent)/0.58)] hover:bg-[hsl(var(--cx-accent)/0.075)] hover:shadow-sm sm:gap-2 sm:px-0 sm:py-0 sm:border-0 sm:bg-transparent sm:hover:bg-transparent sm:hover:shadow-none">
      <div className="flex items-center justify-center gap-1.5 sm:gap-2 text-accent transition-colors duration-200">
        {icon && <div className="[&_svg]:h-3.5 [&_svg]:w-3.5 sm:[&_svg]:h-5 sm:[&_svg]:w-5">{icon}</div>}
        <h3
          className={[
            brandFont.className,
            'text-[clamp(1rem,4vw,1.15rem)] sm:text-[clamp(1.24rem,1.7vw,1.52rem)] font-bold italic tracking-[0.005em] text-foreground transition-colors duration-200 group-hover:text-accent',
          ].join(' ')}
        >
          {title}
        </h3>
      </div>
      <p className="max-w-[18ch] sm:max-w-[34ch] text-[8.2px] sm:text-[clamp(11px,0.98vw,12.6px)] leading-[1.24] sm:leading-[1.5] text-foreground/74 [text-wrap:pretty] text-center max-sm:[display:-webkit-box] max-sm:[-webkit-line-clamp:3] max-sm:[-webkit-box-orient:vertical] max-sm:overflow-hidden">
        {desc}
      </p>
    </div>
  );
}

/* ─────────────── Panel 2 — Sentido ─────────────── */

function PanelSentido({ t }: { t: (k: string) => string }) {
  const pillars = [
    { icon: Brain, title: t('landing.pillars.organize'), desc: t('landing.pillars.organizeDesc') },
    { icon: HeartHandshake, title: t('landing.pillars.connect'), desc: t('landing.pillars.connectDesc') },
    { icon: Trophy, title: t('landing.pillars.preserve'), desc: t('landing.pillars.preserveDesc') },
  ];
  // Fixed 4-point structure (recovered from production)
  const points = [
    { title: 'Primero, claridad total', description: 'Ordenas tu colección con contexto real para decidir mejor qué conservar, mover o buscar.' },
    { title: 'Después, match accionable', description: 'Conectamos necesidades y duplicados para activar intercambios viables entre perfiles compatibles.' },
    { title: 'Luego, confianza verificable', description: 'Reputación, historial y trazabilidad reducen fricción antes de cada acuerdo.' },
    { title: 'Finalmente, progreso real', description: 'Cada aporte deja señal de valor y abre mejores oportunidades dentro de la comunidad.' },
  ];

  return (
    <section
      className={[
        'relative min-h-[100dvh] w-full snap-start',
        'flex items-center justify-center overflow-visible',
        'pt-[max(env(safe-area-inset-top),0.35rem)] sm:pt-[max(env(safe-area-inset-top),0.55rem)] pb-[max(env(safe-area-inset-bottom),0.85rem)] sm:pb-[max(env(safe-area-inset-bottom),1.4rem)]',
      ].join(' ')}
    >
      <div className="mx-auto w-full max-w-[1320px] px-4 max-[390px]:px-3.5 sm:px-5 lg:px-8 flex items-center py-3 max-[390px]:py-2.5 sm:py-6 lg:py-8">
        <div className="mx-auto flex w-full max-w-6xl max-[390px]:max-w-[22.5rem] flex-col gap-4 max-[390px]:gap-3 sm:gap-5 lg:gap-7">
          {/* Top — 3 pillars with improved hover states */}
          <div className="grid grid-cols-1 items-stretch gap-3 max-[390px]:gap-2.25 sm:auto-rows-fr sm:grid-cols-3 sm:gap-4 lg:gap-6">
            {pillars.map(({ icon: Icon, title, desc }) => (
              <div key={title}>
                <div className="group relative flex h-full w-full flex-col items-center gap-2 max-[390px]:gap-1.5 border-b border-[hsl(var(--cx-accent)/0.26)] bg-transparent px-0 py-3 max-[390px]:py-2.5 text-center last:border-b-0 sm:overflow-hidden sm:rounded-lg sm:border sm:border-[hsl(var(--cx-accent)/0.34)] sm:bg-[hsl(var(--cx-accent)/0.045)] sm:px-4 sm:py-5 transition-all duration-200 sm:hover:border-[hsl(var(--cx-accent)/0.58)] sm:hover:bg-[hsl(var(--cx-accent)/0.075)] sm:hover:shadow-sm">
                  <div className="flex w-full items-center justify-center gap-2.5">
                    <Icon className="h-5 w-5 text-accent/60 transition-colors duration-200 group-hover:text-accent/95" aria-hidden="true" />
                    <h3
                      className={[
                        brandFont.className,
                        'text-[clamp(1.24rem,1.82vw,1.56rem)] font-bold italic tracking-[0.004em] leading-[1.04] text-foreground transition-colors duration-200 group-hover:text-accent',
                      ].join(' ')}
                    >
                      {title}
                    </h3>
                  </div>
                  <p className="mx-auto max-w-[48ch] max-[390px]:max-w-[34ch] text-[11px] max-[390px]:text-[10.5px] sm:text-[clamp(10.6px,0.98vw,12.6px)] leading-[1.5] text-foreground/72 transition-colors duration-200 group-hover:text-foreground/85 [text-wrap:pretty]">
                    {desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Bottom — Why Collexionis with 4 numbered points */}
          <div className="pt-1.5 max-[390px]:pt-1">
            <div className="mx-auto max-w-3xl max-[390px]:max-w-[22.5rem] space-y-4 max-[390px]:space-y-3 sm:space-y-3.5 lg:space-y-4">
              <SectionTitle
                eyebrow={t('landing.why.title')}
                description={t('landing.why.subtitle')}
              />
              <div className="grid grid-cols-1 items-stretch gap-3 max-[390px]:gap-2.25 sm:auto-rows-fr sm:grid-cols-2 sm:gap-3 lg:gap-4">
                {points.map((p, i) => (
                  <div
                    key={p.title}
                    className="group grid h-full w-full grid-cols-[auto,1fr] grid-rows-[auto,1fr] items-start gap-x-3 rounded-lg border border-[hsl(var(--cx-accent)/0.34)] bg-[hsl(var(--cx-accent)/0.045)] px-3 max-[390px]:px-2.5 py-3 max-[390px]:py-2.5 text-left transition-all duration-200 hover:border-[hsl(var(--cx-accent)/0.58)] hover:bg-[hsl(var(--cx-accent)/0.075)] hover:shadow-sm sm:gap-x-3.5 sm:px-3.5 sm:py-3 md:px-4 md:py-3.5"
                  >
                    <span
                      className={[
                        brandFont.className,
                        'row-span-2 flex min-w-[2.8rem] self-center items-center justify-center',
                        'text-[3.15rem] sm:text-[3.65rem] lg:text-[4.15rem] font-semibold italic leading-[0.68] tracking-[-0.055em]',
                        'text-accent [text-shadow:0_0_10px_hsl(var(--cx-accent)/0.2)] transition-colors duration-200 group-hover:text-accent',
                      ].join(' ')}
                    >
                      {i + 1}
                    </span>
                    <p
                      className={[
                        brandFont.className,
                        'max-w-[24ch] pt-0.5 text-[clamp(1.14rem,4.05vw,1.36rem)] sm:text-[clamp(1.14rem,1.56vw,1.42rem)] font-bold italic tracking-[0.004em] leading-[1.02] text-foreground transition-colors duration-200 group-hover:text-accent [text-wrap:balance] sm:whitespace-nowrap',
                      ].join(' ')}
                    >
                      {p.title}
                    </p>
                    <p className="min-w-0 text-[10px] sm:text-[12px] leading-[1.5] text-foreground/70 transition-colors duration-200 group-hover:text-foreground/82 [text-wrap:balance] max-[390px]:max-w-[34ch]">
                      {p.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─────────────── Panel 3 — Acceso ─────────────── */

function PanelAcceso({ t }: { t: (k: string) => string }) {
  const [isRegisterDialogOpen, setIsRegisterDialogOpen] = useState(false);

  // P.A.C.E. philosophy pillars (recovered from production copy).
  const philosophy = [
    { label: 'Personas primero', desc: 'Diseñamos para decisiones humanas, no para métricas vacías.' },
    { label: 'Acceso democrático', desc: 'La puerta se abre por pasión y aporte, no por tamaño de cartera.' },
    { label: 'Comunidad real', desc: 'Promovemos vínculos verificables que continúan fuera de la pantalla.' },
    { label: 'Ética y confianza', desc: 'Cada interacción exige origen claro, cuidado y responsabilidad compartida.' },
  ];

  return (
    <section
      className={[
        'relative min-h-[100dvh] w-full snap-start',
        'flex flex-col items-center justify-center overflow-visible',
        'pt-[max(env(safe-area-inset-top),0.35rem)] sm:pt-[max(env(safe-area-inset-top),0.55rem)] pb-[max(env(safe-area-inset-bottom),0.75rem)] sm:pb-[max(env(safe-area-inset-bottom),1rem)]',
      ].join(' ')}
    >
      <div className="mx-auto w-full max-w-[1260px] px-4 sm:px-5 lg:px-8 flex flex-col items-center justify-center py-2.5 sm:py-4 lg:py-5">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 sm:gap-3 lg:gap-3.5">
          <SectionTitle eyebrow={t('landing.mission.label')} />
          <blockquote className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
            <p
              className={[
                brandFont.className,
                'relative z-10 mx-auto max-w-[64ch] text-[12.8px] sm:text-[14.6px] lg:text-[15.6px]',
                'italic leading-[1.56] text-foreground/86 [text-wrap:balance]',
                'font-medium tracking-[0.008em]',
              ].join(' ')}
            >
              {t('landing.manifesto')}
            </p>
          </blockquote>

          {/* Middle — P.A.C.E. philosophy (Nuestra filosofía) */}
          <div className="mt-3.5 space-y-[1.125rem] sm:mt-2 sm:space-y-3">
            <SectionTitle eyebrow={t('landing.valuesTitle')} />
            <p
              className={[
                brandFont.className,
                'mx-auto max-w-[62ch] text-center text-[12.2px] sm:text-[13.4px] lg:text-[14.1px]',
                'italic leading-[1.52] text-foreground/84 [text-wrap:balance]',
                'font-medium tracking-[0.008em]',
              ].join(' ')}
            >
              {t('landing.valuesIntro')}
            </p>
            <div className="mt-2.5 sm:mt-1.5 grid grid-cols-2 gap-3.5 sm:gap-3.5 lg:grid-cols-4">
              {philosophy.map((v, i) => (
                <div
                  key={v.label}
                  className="group grid w-full grid-cols-[auto,1fr] grid-rows-[auto,1fr] items-start gap-x-2.5 rounded-lg border border-[hsl(var(--cx-accent)/0.34)] bg-[hsl(var(--cx-accent)/0.045)] px-2.5 py-2.5 text-left transition-all duration-200 hover:border-[hsl(var(--cx-accent)/0.58)] hover:bg-[hsl(var(--cx-accent)/0.075)] hover:shadow-sm sm:gap-x-3 sm:px-3 sm:py-2.5"
                >
                  <span
                    className={[
                      brandFont.className,
                      'row-span-2 flex min-w-[2.2rem] self-center items-center justify-center',
                      'text-[3rem] sm:text-[3.45rem] font-semibold italic leading-[0.68] tracking-[-0.055em]',
                      'text-accent [text-shadow:0_0_8px_hsl(var(--cx-accent)/0.18)] transition-colors duration-200 group-hover:text-accent',
                    ].join(' ')}
                  >
                    {i + 1}
                  </span>
                  <p
                    className={[
                      brandFont.className,
                      'pt-0.5 text-[clamp(1.08rem,1.42vw,1.24rem)] font-bold italic tracking-[0.004em] leading-[1.02] text-foreground transition-colors duration-200 group-hover:text-accent [text-wrap:balance] sm:whitespace-nowrap',
                    ].join(' ')}
                  >
                    {v.label}
                  </p>
                  <p className="text-[10px] sm:text-[11px] leading-[1.45] text-foreground/70 transition-colors duration-200 group-hover:text-foreground/82 [text-wrap:balance]">
                    {v.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom — CTA card centered with improved interactivity */}
          <div className="flex items-start justify-center min-h-0 pt-4 sm:pt-5 lg:pt-6">
            <div className="w-full max-w-xl space-y-3.5 sm:space-y-4 text-center">
              <h2
                className={[
                  brandFont.className,
                  'pt-1 sm:pt-1.5 text-[clamp(1.6rem,3.4vw,2.4rem)] leading-[1.08] tracking-[0.005em]',
                  'bg-clip-text text-transparent bg-gradient-to-r from-[hsl(var(--cx-primary))] via-[hsl(var(--cx-accent))] to-[hsl(var(--cx-accent))]',
                ].join(' ')}
              >
                {t('landing.finalCta.title')}
              </h2>

                <div className="flex flex-col items-center gap-2 pt-2 sm:pt-2.5">
                  <Dialog open={isRegisterDialogOpen} onOpenChange={setIsRegisterDialogOpen}>
                  <DialogTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setIsRegisterDialogOpen(true)}
                      className={[
                        uiFont.className,
                        'group inline-flex items-center justify-center gap-2 rounded-2xl',
                        'bg-accent px-8 py-3.5 text-[13px] sm:text-[14px] font-semibold tracking-wide text-accent-foreground',
                        'shadow-[0_8px_30px_-8px_hsl(var(--cx-accent)/0.55)]',
                        'transition-all duration-200 hover:translate-y-[-2px] hover:scale-[1.02] hover:shadow-[0_12px_38px_-8px_hsl(var(--cx-accent)/0.7)]',
                        'active:scale-[0.98] active:translate-y-[0]',
                        'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                      ].join(' ')}
                    >
                      {t('landing.cta.register')}
                    </button>
                  </DialogTrigger>
                  <DialogContent
                    className={[
                      'w-[min(94vw,560px)] max-w-[560px] max-h-[92svh] overflow-visible sm:overflow-visible',
                      'max-sm:top-[max(env(safe-area-inset-top),0.5rem)] max-sm:translate-y-0 max-sm:max-h-[calc(100dvh-1rem)] max-sm:overflow-y-auto max-sm:overscroll-contain max-sm:[-webkit-overflow-scrolling:touch]',
                      'rounded-2xl border-border/50 bg-card p-0 shadow-[0_20px_60px_-20px_hsl(var(--cx-background)/0.8)]',
                    ].join(' ')}
                  >
                    <div className="px-5 pt-5 pb-2">
                      <DialogTitle className={[brandFont.className, 'text-[1.1rem] sm:text-[1.25rem] font-semibold tracking-[0.005em] text-foreground'].join(' ')}>
                        {t('landing.finalCta.title')}
                      </DialogTitle>
                      <DialogDescription className="mt-1 text-[11.5px] sm:text-[12px] text-foreground/65">
                        {t('landing.finalCta.subtitle')}
                      </DialogDescription>
                    </div>
                    <div className="overflow-visible px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] max-sm:max-h-[calc(100dvh-11.5rem)] max-sm:overflow-y-auto sm:pb-5">
                      <PioneerForm />
                    </div>
                  </DialogContent>
                </Dialog>

                <div className="flex flex-col items-center gap-0.5 pt-0.5 text-[10px] sm:text-[10.5px] text-foreground/62">
                  <p className="flex items-center gap-1.5">
                    <ScrollText className="h-3.5 w-3.5 text-accent/70" aria-hidden="true" />
                    {t('landing.finalCta.cohortLine')}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-accent/70" aria-hidden="true" />
                    {t('landing.finalCta.trustLine')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer with improved contrast and spacing */}
          <footer className="mt-4 sm:mt-5 lg:mt-6 w-full border-t border-border/35 pt-3 pb-2 text-[9.6px] sm:text-[10.5px] text-foreground/64">
            <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-2 sm:flex-row sm:justify-between">
              <p className="font-medium text-foreground/72">{t('landing.footer.copyright')}</p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
                <a href="mailto:support@collexionis.com" className="transition-colors duration-200 hover:text-foreground/88">
                  support@collexionis.com
                </a>
                <Link href="/legal/terms" className="transition-colors duration-200 hover:text-foreground/88">
                  Legal
                </Link>
                <Link href="/legal/privacy" className="transition-colors duration-200 hover:text-foreground/88">
                  {t('landing.footer.privacy')}
                </Link>
                <Link href="/legal/terms" className="transition-colors duration-200 hover:text-foreground/88">
                  {t('landing.footer.terms')}
                </Link>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </section>
  );
}
