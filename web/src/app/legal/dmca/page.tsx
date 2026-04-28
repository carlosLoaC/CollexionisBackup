import { DmcaContent } from '@/components/legal/DmcaContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Política de Propiedad Intelectual y DMCA',
  description:
    'Procedimiento de notificación y retiro (DMCA), contra-notificación y política de infractores reincidentes de Collexionis.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/dmca',
  },
};

export default function DmcaPage() {
  return <DmcaContent embedded />;
}
