import { MarketplaceContent } from '@/components/legal/MarketplaceContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terminos del Marketplace',
  description:
    'Reglas de publicaciones, intercambios, disputas y responsabilidades para operaciones entre usuarios en Collexionis.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/marketplace',
  },
};

export default function MarketplacePage() {
  return <MarketplaceContent embedded />;
}
