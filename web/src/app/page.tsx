'use client';

import AppHomeSection from '@/components/sections/AppHome.section';
import ComingSoonSection from '@/components/sections/ComingSoon.section';

export default function HomePage() {
	const isComingSoon = process.env.NEXT_PUBLIC_COMING_SOON === 'true';

	if (isComingSoon) {
		return <ComingSoonSection />;
	}

	return <AppHomeSection />;
}
