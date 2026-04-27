import { MarketplaceContent } from '@/components/legal/MarketplaceContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Términos del Marketplace',
  description:
    'Reglas de publicación, intercambios y transacciones entre usuarios en el marketplace de Collexionis.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/marketplace',
  },
};

export default function MarketplacePage() {
  return <MarketplaceContent />;
}
