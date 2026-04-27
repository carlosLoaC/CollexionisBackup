import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ThemeName = 'petrolio' | 'amatista' | 'dark' | 'light';

type ThemeContextValue = {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  isLoaded: boolean;
};

const THEME_KEY = 'collexionis.theme';
const DEFAULT_THEME: ThemeName = 'petrolio';

const isThemeName = (value: string | null): value is ThemeName =>
  value === 'petrolio' || value === 'amatista' || value === 'dark' || value === 'light';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(DEFAULT_THEME);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_KEY)
      .then((stored) => {
        if (!active) return;
        const resolvedTheme: ThemeName = isThemeName(stored) ? stored : DEFAULT_THEME;
        if (!isThemeName(stored)) {
          AsyncStorage.setItem(THEME_KEY, resolvedTheme).catch(() => undefined);
        }
        setThemeState(resolvedTheme);
        setIsLoaded(true);
      })
      .catch(() => {
        if (active) setIsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const setTheme = useCallback((next: ThemeName) => {
    const safeTheme: ThemeName = isThemeName(next) ? next : DEFAULT_THEME;
    setThemeState(safeTheme);
    AsyncStorage.setItem(THEME_KEY, safeTheme).catch(() => undefined);
  }, []);

  const value = useMemo(() => ({ theme, setTheme, isLoaded }), [theme, setTheme, isLoaded]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
