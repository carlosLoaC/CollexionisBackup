'use client';

import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';
import { useI18n } from '@/contexts/I18nProvider';

export default function SellerHomeWelcome() {
  const { t } = useI18n();

  return (
    <ComingSoonPanel
      title={t('sellerWelcome.title')}
      description={t('sellerWelcome.description')}
      icon="🏪"
      bullets={[t('sellerWelcome.bullet1'), t('sellerWelcome.bullet2'), t('sellerWelcome.bullet3')]}
    />
  );
}
