import { AccountDeletionContent } from '@/components/legal/AccountDeletionContent';
import { buildLegalMetadata } from '@/app/legal/legal-seo';
import type { Metadata } from 'next';

export const metadata: Metadata = buildLegalMetadata(
  '/legal/account-deletion',
  'Eliminación de Cuenta',
  'Instrucciones públicas para solicitar la eliminación de cuenta en Collexionis.',
);

export default function LegalAccountDeletionPage() {
  return <AccountDeletionContent embedded />;
}
