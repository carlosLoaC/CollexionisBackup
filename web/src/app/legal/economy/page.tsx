import { EconomyContent } from '@/components/legal/EconomyContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Política de Economía y Tokens',
  description:
    'Cómo funcionan los planes, los Tokens y la fórmula de costo sensible a la escasez en Collexionis.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/economy',
  },
};

export default function EconomyPage() {
  return <EconomyContent />;
}
