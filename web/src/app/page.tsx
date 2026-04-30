import AppHomeSection from '@/components/sections/AppHome.section';
import ComingSoonSection from '@/components/sections/ComingSoon.section';
import { unstable_noStore as noStore } from 'next/cache';

export const dynamic = 'force-dynamic';

function parseBooleanFlag(value: string | undefined): boolean | null {
	if (value == null) return null;
	const normalized = value.trim().replace(/^['\"]|['\"]$/g, '').toLowerCase();
	if (!normalized) return null;
	if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
	if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
	return null;
}

export default function HomePage() {
	noStore();

	const comingSoonMode = parseBooleanFlag(process.env.COMING_SOON_MODE);
	const nextPublicComingSoon = parseBooleanFlag(process.env.NEXT_PUBLIC_COMING_SOON);

	// Safe default for beta funnel: keep coming-soon active unless explicitly disabled.
	const isComingSoon = comingSoonMode ?? nextPublicComingSoon ?? true;

	if (isComingSoon) {
		return <ComingSoonSection />;
	}

	return <AppHomeSection />;
}
