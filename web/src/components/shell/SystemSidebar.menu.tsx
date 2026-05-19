'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { cn } from '@/utils/utils';
import { Archive, BarChart3, Boxes, Home, Layers, ListChecks, Settings, ShoppingBag, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
type SidebarItem = {
  key: string;
  href: string;
  icon?: any;
  active?: boolean;
};

interface SystemSidebarMenuProps {
  open: boolean;
}

export function SystemSidebarMenu({ open: _open }: SystemSidebarMenuProps) {
  void _open;
  const pathname = usePathname();
  const { t } = useI18n();
  const menuElements: SidebarItem[] = useMemo(() => [
    { key: 'Home', href: '/System', icon: Home },
    { key: 'Overview', href: '/System/Overview', icon: BarChart3 },
    { key: 'Users', href: '/System/Users', icon: Users },
    { key: 'Collections', href: '/System/Collections', icon: Layers },
    { key: 'WikiModeration', href: '/System/Items', icon: Boxes },
    { key: 'Decisions', href: '/System/Decisions', icon: ListChecks },
    { key: 'Merge', href: '/System/Merge', icon: Layers },
    { key: 'Similarity', href: '/System/Similarity', icon: BarChart3 },
    { key: 'Transactions', href: '/System/Transactions', icon: ShoppingBag },
    { key: 'Votations', href: '/System/Votations', icon: ListChecks },
    { key: 'Achievements', href: '/System/Achievements', icon: BarChart3 },
    { key: 'Metrics', href: '/System/Metrics', icon: BarChart3 },
    { key: 'Audit', href: '/System/Audit', icon: Archive },
    // Common
    { key: 'Roles', href: '/System/Roles', icon: Users },
    { key: 'Permissions', href: '/System/Permissions', icon: Users },
    { key: 'Reports', href: '/System/Reports', icon: Archive },
    { key: 'Health', href: '/System/Health', icon: BarChart3 },
    { key: 'SystemSettings', href: '/System/Settings', icon: Settings },
    { key: 'Settings', href: '/settings', icon: Settings },
  ].map(element => ({
    ...element,
    active: element.href === '/System' ? pathname === '/System' : pathname?.startsWith(element.href) || false,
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
