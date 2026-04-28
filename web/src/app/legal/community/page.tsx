import { CommunityContent } from '@/components/legal/CommunityContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Normas de Comunidad',
  description:
    'Reglas de convivencia, contenido prohibido y procedimiento de moderación de la comunidad Collexionis.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/community',
  },
};

export default function CommunityPage() {
  return <CommunityContent embedded />;
}
