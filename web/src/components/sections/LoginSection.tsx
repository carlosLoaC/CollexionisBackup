'use client';

import AuthForm from '@/components/forms/Auth.form';
import { useI18n } from '@/contexts/I18nProvider';
import { brandFont } from '@/components/shell/brand-font';

export function LoginSection() {
	const { t } = useI18n();

  return (
    <section className="relative w-full min-h-[calc(100dvh-4rem)] grid grid-cols-1 md:grid-cols-[70%_30%] bg-transparent">
      {/* Columna izquierda — Hero */}
      <div className="relative z-10 flex flex-col justify-center h-full w-full px-8 py-10">
        <p className="text-xs uppercase tracking-[0.35em] text-muted-foreground">
			{t('loginSection.privateBeta')}
        </p>

        <h2
          className={[
            brandFont.className,
            // Strong phase: same presence as main landing
            'mt-4 max-w-4xl text-5xl sm:text-6xl lg:text-7xl font-semibold tracking-tight leading-[0.98] text-foreground',
            'text-balance',
          ].join(' ')}
        >
			{t('loginSection.title')}
          <span
            className={[
              brandFont.className,
              // Medium phase: gradient effect (main landing style)
              'block mt-4 text-2xl sm:text-3xl font-semibold',
              'bg-clip-text text-transparent',
            ].join(' ')}
            style={{
              backgroundImage:
                'linear-gradient(90deg, hsl(var(--cx-primary)) 0%, hsl(var(--cx-accent)) 55%, hsl(var(--cx-secondary)) 100%)',
            }}
          >
				{t('loginSection.highlight')}
          </span>
        </h2>

        <p className="mt-7 max-w-xl text-base sm:text-lg text-foreground/80 font-normal leading-relaxed">
			{t('loginSection.descriptionLine1')}
          <br />
			{t('loginSection.descriptionLine2')}
        </p>
      </div>

      {/* Columna derecha — Auth Panel */}
      <div
        id="auth-panel"
        className="relative z-20 flex min-h-[calc(100dvh-4rem)] w-full items-center justify-center bg-card/85 backdrop-blur"
      >
        <div className="w-full px-6 py-10 flex items-center justify-center">
          <div className="w-full max-w-[420px]">
            <AuthForm />
          </div>
        </div>
      </div>
    </section>
  );
}
