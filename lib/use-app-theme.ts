import { useEffect, useReducer } from 'react';
import { darkTheme, lightTheme, type Theme } from './theme';

let override: 'light' | 'dark' | null = null;
const listeners = new Set<() => void>();

/** Lets the user force a theme (settings toggle) instead of following the OS. */
export function setThemeOverride(value: 'light' | 'dark' | null): void {
  override = value;
  for (const listener of listeners) listener();
}

/** Re-renders the calling component when the theme override changes. */
function useThemeInvalidation(): void {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const listener = () => force();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}

/** Resolves the active theme. Defaults to light; the user can override via settings. */
export function useAppTheme(): Theme {
  useThemeInvalidation();
  if (override === 'dark') return darkTheme;
  if (override === 'light') return lightTheme;
  // Light mode by default — the user did not want the dark UI.
  return lightTheme;
}
