import { DmcaContent } from '@/components/legal/DmcaContent';
import { buildLegalMetadata } from '@/app/legal/legal-seo';
import type { Metadata } from 'next';

export const metadata: Metadata = buildLegalMetadata(
  '/legal/dmca',
  'Política de Propiedad Intelectual y DMCA',
  'Procedimiento de notificación y retiro (DMCA), contra-notificación y política de infractores reincidentes de Collexionis.',
);

export default function DmcaPage() {
  return <DmcaContent embedded />;
}
