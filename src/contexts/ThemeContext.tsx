import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('lool_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const previousThemeRef = useRef<Theme>(theme);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const isThemeSwitch = previousThemeRef.current !== theme;
    previousThemeRef.current = theme;

    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (isThemeSwitch && !prefersReducedMotion) {
      root.classList.add('theme-transition');
      transitionTimerRef.current = setTimeout(() => {
        root.classList.remove('theme-transition');
        transitionTimerRef.current = null;
      }, 260);
    } else {
      root.classList.remove('theme-transition');
    }

    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('lool_theme', theme);
    } catch {
      // Ignore storage quota or restricted iframe errors
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      document.documentElement.classList.remove('theme-transition');
    };
  }, []);

  const setTheme = (nextTheme: Theme) => {
    setThemeState((prev) => (prev === nextTheme ? prev : nextTheme));
  };
  const toggleTheme = () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
