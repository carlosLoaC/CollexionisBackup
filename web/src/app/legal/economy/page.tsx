import { EconomyContent } from '@/components/legal/EconomyContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Politica de Economia y Tokens',
  description:
    'Detalle de planes, tokens, pricing y condiciones economicas de Collexionis durante beta y lanzamiento.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/economy',
  },
};

export default function EconomyPage() {
  return <EconomyContent embedded />;
}
