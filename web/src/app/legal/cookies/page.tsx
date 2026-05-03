import { CookiesContent } from '@/components/legal/CookiesContent';
import { buildLegalMetadata } from '@/app/legal/legal-seo';
import type { Metadata } from 'next';

export const metadata: Metadata = buildLegalMetadata(
  '/legal/cookies',
  'Política de Cookies',
  'Cookies y tecnologías similares utilizadas por Collexionis, categorías, bases legales y controles del usuario.',
);

export default function CookiesPage() {
  return <CookiesContent embedded />;
}
