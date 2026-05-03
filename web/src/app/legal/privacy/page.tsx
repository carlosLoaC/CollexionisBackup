import { PrivacyPolicyContent } from '@/components/legal/PrivacyPolicyContent';
import { buildLegalMetadata } from '@/app/legal/legal-seo';
import type { Metadata } from 'next';

export const metadata: Metadata = buildLegalMetadata(
  '/legal/privacy',
  'Política de Privacidad',
  'Política de privacidad pública de Collexionis para la app móvil y la plataforma web.',
);

export default function PrivacyPage() {
  return <PrivacyPolicyContent embedded />;
}
