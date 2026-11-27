import { ThemeMode } from '../types';

export function resolveDarkTheme(theme: ThemeMode): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function applyDocumentTheme(theme: ThemeMode): boolean {
  const isDark = resolveDarkTheme(theme);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  }
  return isDark;
}

export function watchSystemTheme(theme: ThemeMode, onChange: (isDark: boolean) => void): () => void {
  const isDark = applyDocumentTheme(theme);
  onChange(isDark);

  if (theme !== 'system' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = () => {
    const nextDark = applyDocumentTheme('system');
    onChange(nextDark);
  };
  mql.addEventListener('change', listener);
  return () => mql.removeEventListener('change', listener);
}
