import { MarketplaceContent } from '@/components/legal/MarketplaceContent';
import { buildLegalMetadata } from '@/app/legal/legal-seo';
import type { Metadata } from 'next';

export const metadata: Metadata = buildLegalMetadata(
  '/legal/marketplace',
  'Términos del Marketplace',
  'Reglas de publicaciones, intercambios, disputas y responsabilidades para operaciones entre usuarios en Collexionis.',
);

export default function MarketplacePage() {
  return <MarketplaceContent embedded />;
}
