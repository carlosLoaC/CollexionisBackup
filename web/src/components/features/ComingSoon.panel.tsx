import { Welcome } from '@/components/welcome/Welcome';
import type { ReactNode } from 'react';

export function ComingSoonPanel(props: {
  title: string;
  description: string;
  icon?: ReactNode;
  bullets?: string[];
  className?: string;
}) {
  const { title, description, icon, bullets = [], className } = props;

  return (
    <Welcome
      className={className}
      title={title}
      description={description}
      icon={icon ?? '👋'}
      eyebrow="En preparación"
      bullets={bullets}
      bulletsTitle="Pronto"
    />
  );
}
