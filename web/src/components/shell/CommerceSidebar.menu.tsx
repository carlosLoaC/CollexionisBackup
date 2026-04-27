'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { cn } from '@/utils/utils';
import { Archive, BarChart3, Home, Layers, ListChecks, Settings, ShoppingBag, Star, Store, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
type SidebarItem = {
  key: string;
  href: string;
  icon?: any;
  active?: boolean;
};

interface CommerceSidebarMenuProps {
  open: boolean;
}

export function CommerceSidebarMenu({ open: _open }: CommerceSidebarMenuProps) {
  void _open;
  const pathname = usePathname();
  const { t } = useI18n();
  const menuElements: SidebarItem[] = useMemo(() => [
    { key: 'Home', href: '/Commerce', icon: Home },
    { key: 'Dashboard', href: '/Commerce/Dashboard', icon: BarChart3 },
    { key: 'CommerceProfile', href: '/Commerce/CommerceProfile', icon: Users },
    { key: 'Items', href: '/Commerce/Items', icon: Store },
    { key: 'MyCollections', href: '/Commerce/MyCollections', icon: Layers },
    { key: 'MyShowcase', href: '/Commerce/MyShowcase', icon: Store },
    { key: 'Products', href: '/Commerce/Products', icon: Archive },
    { key: 'Trades', href: '/Commerce/Trades', icon: ListChecks },
    { key: 'Orders', href: '/Commerce/Orders', icon: ShoppingBag },
    { key: 'Analytics', href: '/Commerce/Analytics', icon: BarChart3 },
    { key: 'Customers', href: '/Commerce/Customers', icon: Users },
    { key: 'Events', href: '/Commerce/Events', icon: Archive },
    { key: 'Locations', href: '/Commerce/Locations', icon: Archive },
    { key: 'Promotions', href: '/Commerce/Promotions', icon: Star },
    // Shared
    { key: 'Profile', href: '/profile', icon: Users },
    { key: 'Settings', href: '/settings', icon: Settings },
  ].map(element => ({
    ...element,
    active: element.href === '/Commerce' ? pathname === '/Commerce' : pathname?.startsWith(element.href) || false,
  })), [pathname]);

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
                {item.active && (
                  <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-accent" aria-hidden="true" />
                )}
                {item.icon ? (
                  <item.icon
                    size={18}
                    className={cn(
                      'transition-colors',
                      item.active
                        ? 'text-foreground'
                        : 'text-foreground/60 group-hover:text-foreground'
                    )}
                  />
                ) : null}
                <span className="truncate">{t(`menu.items.${item.key}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
