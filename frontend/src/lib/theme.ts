import { useCallback, useEffect, useState } from 'react';

export type CodeWhyTheme = 'obsidian' | 'paper';

export const STORAGE_KEY = 'codewhy_theme';

export const THEME_META_COLOR: Record<CodeWhyTheme, string> = {
  obsidian: '#07080B',
  paper: '#F4EFE6',
};

function isValidTheme(value: unknown): value is CodeWhyTheme {
  return value === 'obsidian' || value === 'paper';
}

/**
 * Reads the persisted CodeWhy theme from localStorage, defaulting strictly
 * to `'obsidian'` when absent, unavailable, or invalid.
 */
export function getInitialTheme(): CodeWhyTheme {
  if (typeof window === 'undefined') {
    return 'obsidian';
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isValidTheme(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage access errors in private or sandboxed environments.
  }
  return 'obsidian';
}

/**
 * Applies the selected theme to the document root, updates theme-color and
 * color-scheme metadata, and persists the choice to localStorage.
 */
export function applyTheme(theme: CodeWhyTheme): void {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme === 'paper' ? 'light' : 'dark';

    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = THEME_META_COLOR[theme];
    } else if (document.head) {
      const created = document.createElement('meta');
      created.name = 'theme-color';
      created.content = THEME_META_COLOR[theme];
      document.head.appendChild(created);
    }

    const metaScheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (metaScheme) {
      metaScheme.content = theme === 'paper' ? 'light' : 'dark';
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota or access errors.
    }
  }
}

export interface UseThemeResult {
  theme: CodeWhyTheme;
  setTheme: (next: CodeWhyTheme) => void;
  toggleTheme: () => void;
}

/**
 * React hook managing the dual-theme state (`obsidian` | `paper`), keeping
 * DOM attributes, metadata, localStorage, and sibling tabs synchronized.
 */
export function useTheme(): UseThemeResult {
  const [theme, setThemeState] = useState<CodeWhyTheme>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && isValidTheme(event.newValue)) {
        setThemeState(event.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((next: CodeWhyTheme) => {
    applyTheme(next);
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next: CodeWhyTheme = current === 'obsidian' ? 'paper' : 'obsidian';
      applyTheme(next);
      return next;
    });
  }, []);

  return { theme, setTheme, toggleTheme };
}
