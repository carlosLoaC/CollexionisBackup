import { CookiesContent } from '@/components/legal/CookiesContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Política de Cookies',
  description:
    'Cookies y tecnologías similares utilizadas por Collexionis, categorías, bases legales y controles del usuario.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/cookies',
  },
};

export default function CookiesPage() {
  return <CookiesContent embedded />;
}
