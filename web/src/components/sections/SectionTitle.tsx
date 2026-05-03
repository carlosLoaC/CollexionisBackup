import { brandFont, uiFont } from '@/components/shell/brand-font';

interface SectionTitleProps {
  eyebrow: string;
  description?: string;
}

export function SectionTitle({ eyebrow, description }: SectionTitleProps) {
  return (
    <div className="space-y-2.5">
      <div className="mx-auto flex w-full max-w-[36rem] items-center justify-center gap-2.5 sm:gap-3.5 lg:gap-4">
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-2.5">
          <span className="h-[2px] w-14 shrink-0 rounded-full bg-gradient-to-r from-accent/10 via-accent/90 to-accent/20 [filter:drop-shadow(0_0_5px_hsl(var(--cx-accent)/0.52))] sm:w-20 lg:w-24" />
          <span className="h-1.5 w-1.5 shrink-0 rotate-45 rounded-[1px] bg-accent/85 [box-shadow:0_0_8px_hsl(var(--cx-accent)/0.45)]" aria-hidden="true" />
        </span>
        <h2
          className={[
            brandFont.className,
            'text-[12px] sm:text-[13.5px] lg:text-[15px]',
            'font-bold uppercase italic tracking-[0.2em] max-[390px]:tracking-[0.14em] max-[360px]:tracking-[0.1em]',
            'text-[hsl(var(--cx-accent))]',
            '[text-shadow:0_0_8px_hsl(var(--cx-accent)/0.52),0_0_22px_hsl(var(--cx-accent)/0.2)]',
            'whitespace-nowrap max-[360px]:whitespace-normal select-none',
          ].join(' ')}
        >
          {eyebrow}
        </h2>
        <span className="flex min-w-0 flex-1 items-center justify-start gap-2 sm:gap-2.5">
          <span className="h-1.5 w-1.5 shrink-0 rotate-45 rounded-[1px] bg-accent/85 [box-shadow:0_0_8px_hsl(var(--cx-accent)/0.45)]" aria-hidden="true" />
          <span className="h-[2px] w-14 shrink-0 rounded-full bg-gradient-to-l from-accent/10 via-accent/90 to-accent/20 [filter:drop-shadow(0_0_5px_hsl(var(--cx-accent)/0.52))] sm:w-20 lg:w-24" />
        </span>
      </div>
      {description && (
        <p className={[uiFont.className, 'mx-auto max-w-[68ch] text-center text-[10.5px] sm:text-[11.5px] lg:text-[12px] leading-[1.6] text-foreground/62 [text-wrap:balance]'].join(' ')}>
          {description}
        </p>
      )}
    </div>
  );
}
