import { brandFont } from '@/components/shell/brand-font';
import { cn } from '@/utils/utils';
import type { ReactNode } from 'react';

export function Welcome(props: {
  title: string;
  description: string;
  icon?: ReactNode;
  eyebrow?: string;
  bullets?: string[];
  bulletsTitle?: string;
  className?: string;
}) {
  const {
    title,
    description,
    icon,
    eyebrow = 'En preparación',
    bullets = [],
    bulletsTitle = 'Pronto',
    className,
  } = props;

  return (
    <section className={cn('px-4 py-10 md:px-6', className)}>
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-start gap-4">
          {icon ? (
            <div className="text-3xl leading-none" aria-hidden="true">
              {icon}
            </div>
          ) : null}

          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.35em] text-muted-foreground">{eyebrow}</p>
            <h1
              className={cn(
                brandFont.className,
                'mt-2 text-2xl font-semibold text-foreground sm:text-3xl'
              )}
            >
              {title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">{description}</p>
          </div>
        </div>

        {bullets.length > 0 ? (
          <div className="mt-8 border-t border-border/40 pt-6">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-foreground/85">
              {bulletsTitle}
            </p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {bullets.map((bullet) => (
                <li key={bullet} className="flex items-start gap-3">
                  <span
                    className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-foreground/30"
                    aria-hidden="true"
                  />
                  <span className="min-w-0">{bullet}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
