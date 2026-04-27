'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { ConocenosSection } from '@/components/sections/ConocenosSection';
import { DatosSection } from '@/components/sections/DatosSection';
import ExploraSeccion from '@/components/sections/ExploraSection';
import { LoginSection } from '@/components/sections/LoginSection';
import { PqrsSection } from '@/components/sections/PqrsSection';
import { WikiSection } from '@/components/sections/WikiSection';
import { brandFont } from '@/components/shell/brand-font';
import { MainHeader } from '@/components/shell/Main.header';
import { useEffect, useRef, useState } from 'react';

export default function AppHomeSection() {
	const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [loginCollapsed, setLoginCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState('inicio');

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const handleScroll = () => {
      const scrollTop = el.scrollTop;
      const shouldCollapse = scrollTop > 160;
      setLoginCollapsed(shouldCollapse);

      const anchors = ['inicio', 'explorar', 'wiki', 'conocenos', 'pqrs', 'datos'];
      let current = 'inicio';

      anchors.forEach((id) => {
        const section = el.querySelector<HTMLElement>(`#${id}`);
        if (!section) return;
        if (scrollTop + 180 >= section.offsetTop) {
          current = id;
        }
      });

      setActiveSection(current);
    };

    handleScroll();
    el.addEventListener('scroll', handleScroll);
    return () => el.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (id: string) => {
    const el = scrollRef.current?.querySelector(`#${id}`);
    if (el && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: (el as HTMLElement).offsetTop,
        behavior: 'smooth',
      });
    }
  };

  const openAuthPanel = (mode: 'login' | 'register' = 'register') => {
    try {
      window.dispatchEvent(new CustomEvent('auth:switch', { detail: { mode } }));
    } catch {
      // noop
    }

    const authEl = scrollRef.current?.querySelector<HTMLElement>('#auth-panel');
    if (authEl && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: authEl.offsetTop - 24,
        behavior: 'smooth',
      });
      return;
    }

    scrollToSection('inicio');
  };

  return (
    <main className="relative w-screen text-foreground font-sans bg-transparent">
      <MainHeader
        activeSection={activeSection}
        loginCollapsed={loginCollapsed}
        onScrollToSection={scrollToSection}
        onOpenAuth={openAuthPanel}
      />

      <div
        ref={scrollRef}
        className="relative h-[calc(100dvh-4rem)] w-full snap-y snap-proximity overflow-y-auto bg-transparent"
      >
        <section id="inicio" className="relative min-h-[calc(100dvh-4rem)] snap-start bg-transparent">
          <div className="absolute inset-0 bg-gradient-to-b from-background/90 via-background/80 to-background" />
          <LoginSection />
        </section>

        <ExploraSeccion onOpenAuth={() => openAuthPanel('register')} />

        <WikiSection onOpenAuth={() => openAuthPanel('register')} onScrollTo={scrollToSection} />

        <ConocenosSection onScrollTo={scrollToSection} />

        <DatosSection />

        <PqrsSection onOpenAuth={() => openAuthPanel('register')} />

        <footer className="snap-start border-t border-border/60 bg-card/80 backdrop-blur-sm px-4 py-10">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p
                className={[
                  brandFont.className,
                  'text-lg sm:text-xl uppercase tracking-[0.4em] text-foreground/80 font-semibold',
                ].join(' ')}
              >
                Collexionis
              </p>
              <p className="text-sm text-muted-foreground">
				{t('beta.footerRights', { year: new Date().getFullYear() })}
              </p>
            </div>
          </div>
        </footer>
      </div>
    </main>
  );
}
