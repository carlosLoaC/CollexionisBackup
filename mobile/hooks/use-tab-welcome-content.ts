import { usePathname } from 'expo-router';
import { useI18n } from '@/contexts/I18nContext';
import { resolveWelcomeContent } from '@/constants/welcome-content';

export function useTabWelcomeContent(tab?: string) {
  const pathname = usePathname();
  const { t } = useI18n();
  const fromPath = pathname.split('/').filter(Boolean).pop() || 'Home';
  return resolveWelcomeContent(tab || fromPath, t);
}
