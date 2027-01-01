import { useCallback, useState } from 'react';

/** Light or dark. The choice stays in this browser; without one, the device's own setting is used (see index.html). */
const THEME_KEY = 'sis_theme';

const currentTheme = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

export function useTheme() {
  const [theme, setTheme] = useState(currentTheme);
  const choose = useCallback((next) => {
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // The choice then lasts until the page is closed.
    }
    setTheme(next);
  }, []);
  return [theme, choose];
}
