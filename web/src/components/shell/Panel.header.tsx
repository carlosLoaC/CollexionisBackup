'use client';

import { SearchAutocomplete } from '@/components/forms/Search.autocomplete';
import { useI18n } from '@/contexts/I18nProvider';
import { BrandMark } from '@/components/shell/BrandMark';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { resolvePanelHomePath } from '@/utils/panel-home-path';
import { Bell, LogOut, Menu, Search, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

interface PanelHeaderProps {
	user?: {
		email?: string;
		avatar?: string;
		username?: string;
		role?: string;
		type?: string;
	};
	sidebarOpen: boolean;
	onToggleSidebar: (open: boolean) => void;
	onLogout?: () => void;
}

export function PanelHeader({
	user,
	sidebarOpen,
	onToggleSidebar,
	onLogout,
}: PanelHeaderProps) {
	const router = useRouter();
	const pathname = usePathname();
	const { t } = useI18n();
	const [greeting, setGreeting] = useState('');

	useEffect(() => {
		const hour = new Date().getHours();
		if (hour < 12) setGreeting(t('panel.greetingMorning'));
		else if (hour < 19) setGreeting(t('panel.greetingAfternoon'));
		else setGreeting(t('panel.greetingNight'));
	}, [t]);

	const displayName = useMemo(() => {
		if (!user) return '';

		if (user.username) return user.username;
		if (user.email) return user.email.split('@')[0];
		return t('panel.userFallback');
	}, [t, user]);

	const roleLabel = useMemo(() => {
		if (!user) return t('panel.roleFallback');
		return user.role || user.type || t('panel.roleFallback');
	}, [t, user]);

	const panelHomePath = useMemo(() => {
		return resolvePanelHomePath({
			pathname,
			role: user?.role,
			type: user?.type,
		});
	}, [pathname, user]);

	const handleLogout = () => {
		if (onLogout) onLogout();
		else router.replace('/');
	};

	return (
		<header
			className="
				sticky top-0 z-50 h-16 flex items-center justify-between px-4
				bg-card/55 supports-[backdrop-filter]:bg-card/45
				backdrop-blur-md
				border-b border-border/25
				text-foreground
			"
		>
			{/* LEFT */}
			<div className="flex items-center gap-2 min-w-0 flex-1">
				<Button
					variant="ghost"
					size="sm"
					onClick={() => onToggleSidebar(!sidebarOpen)}
					className="lg:hidden text-muted-foreground hover:text-foreground"
				>
					{sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
				</Button>

				<BrandMark href={panelHomePath} size="sm" className="min-w-0 [&>span:last-child]:truncate" />
			</div>

{/* CENTER - Search Bar (responsive) */}
		<div className="hidden md:flex flex-1 max-w-lg px-2 lg:px-3">
			<SearchAutocomplete />
		</div>

		{/* CENTER - Search Icon (mobile only) */}
		<div className="md:hidden flex-1 px-2">
			<button
				onClick={() => router.push('/search')}
				className="w-full flex items-center gap-2 px-4 py-2 rounded-lg border border-border/30 bg-background/30 text-muted-foreground hover:text-foreground hover:bg-background/50 transition"
				aria-label={t('panel.searchAria')}
			>
				<Search className="h-4 w-4" />
				<span className="text-sm hidden sm:inline">{t('panel.searchPlaceholder')}</span>
			</button>
			</div>

			{/* RIGHT */}
			<div className="flex items-center gap-2 min-w-0 justify-end flex-1">
				{user && (
					<div className="hidden lg:flex items-center gap-2 text-xs text-muted-foreground whitespace-nowrap">
						<span>{greeting}</span>
						<span className="font-semibold uppercase tracking-[0.18em] text-foreground/90">
							{roleLabel}
						</span>
					</div>
				)}

				<Button
					asChild
					variant="ghost"
					size="sm"
					className="text-muted-foreground hover:text-foreground"
				>
					<Link href="/notifications" aria-label={t('panel.notificationsAria')}>
						<Bell className="h-5 w-5" />
					</Link>
				</Button>

				{user && (
					<div
						className="
							hidden md:flex items-center gap-2 px-3 py-1.5
							rounded-full
							bg-background/20
							border border-border/30
						"
					>
						<Avatar className="h-8 w-8">
							{user.avatar ? (
								<AvatarImage src={user.avatar} alt={displayName} />
							) : (
								<AvatarFallback>
									{displayName.slice(0, 1).toUpperCase()}
								</AvatarFallback>
							)}
						</Avatar>
						<span className="text-sm font-semibold">
							{displayName}
						</span>
					</div>
				)}

				<Button
					variant="ghost"
					size="sm"
					onClick={handleLogout}
					className="text-muted-foreground hover:text-foreground"
				>
					<LogOut className="h-5 w-5" />
				</Button>
			</div>
		</header>
	);
}
