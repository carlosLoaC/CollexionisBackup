'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { cn } from '@/utils/utils';
import { Archive, BarChart3, Boxes, Home, Layers, ListChecks, Settings, Star, Store, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
type SidebarItem = {
  key: string;
  href: string;
  icon?: any;
  active?: boolean;
};

interface SellerSidebarMenuProps {
  open: boolean;
}

export function SellerSidebarMenu({ open: _open }: SellerSidebarMenuProps) {
  void _open;
  const pathname = usePathname();
  const { t } = useI18n();
  const menuElements: SidebarItem[] = useMemo(() => [
    { key: 'Home', href: '/Seller', icon: Home },
    { key: 'Dashboard', href: '/Seller/Dashboard', icon: BarChart3 },
    { key: 'Items', href: '/Seller/Items', icon: Boxes },
    { key: 'MyCollections', href: '/Seller/MyCollections', icon: Layers },
    { key: 'MyShowcase', href: '/Seller/MyShowcase', icon: Store },
    { key: 'PublicShowcase', href: '/Seller/PublicShowcase', icon: Archive },
    { key: 'Reputation', href: '/Seller/Reputation', icon: Star },
    { key: 'Offers', href: '/Seller/Offers', icon: ListChecks },
    { key: 'Trades', href: '/Seller/Trades', icon: ListChecks },
    { key: 'Transactions', href: '/Seller/Transactions', icon: BarChart3 },
    // Shared
    { key: 'Profile', href: '/profile', icon: Users },
    { key: 'Settings', href: '/settings', icon: Settings },
  ].map(element => ({
    ...element,
    active: element.href === '/Seller' ? pathname === '/Seller' : pathname?.startsWith(element.href) || false,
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
