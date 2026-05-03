import { EconomyContent } from '@/components/legal/EconomyContent';
import { buildLegalMetadata } from '@/app/legal/legal-seo';
import type { Metadata } from 'next';

export const metadata: Metadata = buildLegalMetadata(
  '/legal/economy',
  'Política de Economía y Tokens',
  'Detalle de planes, tokens, pricing y condiciones económicas de Collexionis durante beta y lanzamiento.',
);

export default function EconomyPage() {
  return <EconomyContent embedded />;
}
