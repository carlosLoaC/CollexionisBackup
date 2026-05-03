import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useWiki } from '@/contexts/WikiContext';

/**
 * Suggest legacy route — Suggest is now a panel inside Wiki.
 * Activates the suggest panel and redirects so deep-links keep working.
 */
export default function SuggestScreen() {
const router = useRouter();
const { setActivePanel } = useWiki();

useEffect(() => {
setActivePanel('suggest');
router.replace('/(tabs)/Wiki');
}, [router, setActivePanel]);

return <ApiDataTab title="menu.items.Wiki" loading />;
}
