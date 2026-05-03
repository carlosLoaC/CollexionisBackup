import { TermsContent } from '@/components/legal/TermsContent';
import { buildLegalMetadata } from '@/app/legal/legal-seo';
import type { Metadata } from 'next';

export const metadata: Metadata = buildLegalMetadata(
  '/legal/terms',
  'Términos y Condiciones',
  'Términos y condiciones públicos de uso de Collexionis.',
);

export default function TermsPage() {
  return <TermsContent embedded />;
}
