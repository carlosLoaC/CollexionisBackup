import AppHomeSection from '@/components/sections/AppHome.section';
import ComingSoonSection from '@/components/sections/ComingSoon.section';

// Cache-friendly for SEO: regenerate every 5 min instead of marking dynamic.
// Coming-soon flag is read at build/regeneration time from env, which is fine
// because we control deploys; if the flag flips we trigger a new deploy.
export const revalidate = 300;

function parseBooleanFlag(value: string | undefined): boolean | null {
	if (value == null) return null;
	const normalized = value.trim().replace(/^['\"]|['\"]$/g, '').toLowerCase();
	if (!normalized) return null;
	if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
	if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
	return null;
}

export default function HomePage() {
	const comingSoonMode = parseBooleanFlag(process.env.COMING_SOON_MODE);
	const nextPublicComingSoon = parseBooleanFlag(process.env.NEXT_PUBLIC_COMING_SOON);

	// Safe default for beta funnel: keep coming-soon active unless explicitly disabled.
	const isComingSoon = comingSoonMode ?? nextPublicComingSoon ?? true;

	if (isComingSoon) {
		return <ComingSoonSection />;
	}

	return <AppHomeSection />;
}
