import { PrivacyPolicyContent } from '@/components/legal/PrivacyPolicyContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Política de privacidad pública de Collexionis para la app móvil y la plataforma web.',
  alternates: {
    canonical: 'https://www.collexionis.com/legal/privacy',
  },
};

export default function PrivacyPage() {
  return <PrivacyPolicyContent embedded />;
}
