'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { BrandMark } from '@/components/shell/BrandMark';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/utils';

interface PageHeaderProps {
  activeSection: string;
  loginCollapsed: boolean;
  onScrollToSection: (id: string) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

const navLinks = [
  { key: 'home', href: 'inicio' },
  { key: 'explore', href: 'explorar' },
  { key: 'wiki', href: 'wiki' },
  { key: 'about', href: 'conocenos' },
  { key: 'pqrs', href: 'pqrs' },
  { key: 'data', href: 'datos' },
];

export function MainHeader({
  activeSection,
  loginCollapsed,
  onScrollToSection,
  onOpenAuth,
}: PageHeaderProps) {
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-50 h-16 flex items-center justify-between px-4 bg-background/95 backdrop-blur border-b border-border/40">
        <div className="flex items-center gap-3 min-w-[14rem]">
          <Button
            variant="ghost"
            size="sm"
            className="lg:hidden invisible pointer-events-none"
            tabIndex={-1}
            aria-hidden="true"
          >
            <span className="h-5 w-5" />
          </Button>
          <BrandMark size="sm" clickable={false} />
        </div>

        <nav className="hidden md:flex items-center gap-1 rounded-full bg-card/60 px-3 py-1.5">
          {navLinks.map(link => {
            const isActive = activeSection === link.href;

            return (
              <button
                key={link.href}
                onClick={() => onScrollToSection(link.href)}
                className={cn(
                  'px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all duration-200',
                  isActive
                    ? 'bg-background/95 text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-background/40'
                )}
              >
                {t(`mainHeader.nav.${link.key}`)}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 min-w-[14rem] justify-end">
          {!loginCollapsed && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onOpenAuth('login')}
              className="px-5 text-foreground/90 hover:text-foreground"
            >
                {t('mainHeader.signIn')}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenAuth('register')}
            className="px-6 border-border text-foreground font-bold hover:bg-card/70 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            {t('mainHeader.createAccount')}
          </Button>
        </div>
    </header>
  );
}
