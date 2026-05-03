import { CommunityContent } from '@/components/legal/CommunityContent';
import { buildLegalMetadata } from '@/app/legal/legal-seo';
import type { Metadata } from 'next';

export const metadata: Metadata = buildLegalMetadata(
  '/legal/community',
  'Normas de Comunidad',
  'Reglas de convivencia, contenido prohibido y procedimiento de moderación de la comunidad Collexionis.',
);

export default function CommunityPage() {
  return <CommunityContent embedded />;
}
