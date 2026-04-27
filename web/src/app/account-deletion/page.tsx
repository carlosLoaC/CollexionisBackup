import { AccountDeletionContent } from '@/components/legal/AccountDeletionContent';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Account Deletion',
  description: 'Instrucciones públicas para solicitar la eliminación de cuenta en Collexionis.',
  alternates: {
    canonical: 'https://www.collexionis.com/account-deletion',
  },
};

export default function AccountDeletionPage() {
  return <AccountDeletionContent />;
}
