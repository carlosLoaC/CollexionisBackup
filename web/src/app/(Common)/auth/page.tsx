'use client';

import AuthForm from '@/components/forms/Auth.form';
import { useI18n } from '@/contexts/I18nProvider';
import { Suspense } from 'react';

export default function AuthPage() {
	const { t } = useI18n();

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Suspense
        fallback={
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-primary mx-auto mb-6"></div>
			<p className="text-foreground">{t('auth.loading')}</p>
          </div>
        }
      >
        <AuthForm />
      </Suspense>
    </div>
  );
}
