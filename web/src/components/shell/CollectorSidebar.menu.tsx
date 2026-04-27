'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { cn } from '@/utils/utils';
import {
    BarChart3,
    BookOpen,
    Home,
    Layers,
    ListChecks,
    Settings,
    ShoppingBag,
    Star,
    Store,
    Users
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';

type SidebarItem = {
  key: string;
  href: string;
  icon?: any;
  active?: boolean;
};

interface CollectorSidebarMenuProps {
  open: boolean;
}

export function CollectorMenu({ open: _open }: CollectorSidebarMenuProps) {
  void _open;
  const pathname = usePathname();
  const { t } = useI18n();

  const menuElements: SidebarItem[] = useMemo(
    () =>
      [
        { key: 'Home', href: '/Collector', icon: Home },

    { key: 'MyCollections', href: '/Collector/MyCollections', icon: Layers },
    { key: 'PublicShowcase', href: '/Collector/PublicShowcase', icon: Store },
    { key: 'MyShowcase', href: '/Collector/MyShowcase', icon: Store },
    { key: 'Wishlist', href: '/Collector/Wishlist', icon: Star },
    { key: 'Transactions', href: '/Collector/Transactions', icon: ShoppingBag },
    { key: 'Offers', href: '/Collector/Offers', icon: ListChecks },
    { key: 'Wiki', href: '/Collector/Wiki', icon: BookOpen },
    { key: 'Votations', href: '/Collector/Votations', icon: ListChecks },
    { key: 'Clans', href: '/Collector/Clans', icon: Users },
    { key: 'Dashboard', href: '/Collector/Dashboard', icon: BarChart3 },
    { key: 'Profile', href: '/profile', icon: Users },
    { key: 'Settings', href: '/settings', icon: Settings },
      ].map((item) => ({
        ...item,
        active:
          item.href === '/Collector'
            ? pathname === '/Collector'
            : pathname?.startsWith(item.href),
      })),
    [pathname]
  );

  return (
    <div className="flex h-full flex-col">
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {menuElements.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
				'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
				item.active
				  ? 'bg-gradient-to-r from-accent/15 via-accent/5 to-transparent text-foreground'
				  : 'text-foreground/70 hover:bg-card/60 hover:text-foreground'
                )}
				aria-current={item.active ? 'page' : undefined}
              >
                {/* ACTIVE INDICATOR */}
                {item.active && (
				  <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-accent" />
                )}

                {item.icon && (
                  <item.icon
                    size={18}
                    className={cn(
                      'transition-colors',
                      item.active
                        ? 'text-foreground'
                        : 'text-foreground/60 group-hover:text-foreground'
                    )}
                  />
                )}

                <span className="truncate">{t(`menu.items.${item.key}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
