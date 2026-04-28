import { BrandMark } from '@/components/shell/BrandMark';
import { brandFont } from '@/components/shell/brand-font';
import Link from 'next/link';

export function LegalPageShell({
  eyebrow,
  title,
  updatedAt,
  embedded = false,
  children,
}: {
  eyebrow: string;
  title: string;
  updatedAt: string;
  embedded?: boolean;
  children: React.ReactNode;
}) {
  const content = (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-10 sm:px-8 lg:px-10">
      {!embedded && (
        <div className="flex items-center justify-between gap-4 border-b border-border/50 pb-6">
          <BrandMark size="sm" />
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <Link href="/" className="transition hover:text-foreground">
              Inicio
            </Link>
            <Link href="/legal/privacy" className="transition hover:text-foreground">
              Privacy
            </Link>
            <Link href="/legal/terms" className="transition hover:text-foreground">
              Términos
            </Link>
          </div>
        </div>
      )}

      <header className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
          {eyebrow}
        </p>
        <h1 className={[brandFont.className, 'text-3xl font-semibold tracking-tight sm:text-4xl'].join(' ')}>
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">Última actualización: {updatedAt}</p>
      </header>

      <div className="space-y-8 text-sm leading-7 text-foreground/85 sm:text-[0.96rem]">{children}</div>
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      {content}
    </main>
  );
}
