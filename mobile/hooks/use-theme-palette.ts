import { Colors } from '@/constants/globals';
import { useTheme } from '@/contexts/ThemeContext';

export function useThemePalette() {
  const { theme } = useTheme();
  return Colors[theme] || Colors.petrolio;
}
