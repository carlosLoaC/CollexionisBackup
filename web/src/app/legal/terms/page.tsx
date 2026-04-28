import { TermsContent } from '@/components/legal/TermsContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Términos y Condiciones',
  description: 'Términos y condiciones públicos de uso de Collexionis.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/terms',
  },
};

export default function TermsPage() {
  return <TermsContent embedded />;
}
