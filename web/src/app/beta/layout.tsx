import type { Metadata } from 'next';
import '../globals.css';

export const metadata: Metadata = {
  title: 'Collexionis',
  description: 'La plataforma definitiva para coleccionistas.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <>{children}</>;
}
