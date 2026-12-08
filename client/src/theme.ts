export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'battleship:theme';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

/** A stored choice wins; otherwise the player's OS decides. */
export function initialTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Storage can be unavailable (private mode); fall through to the OS.
  }
  return media().matches ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#080a0f' : '#f4eee2');
}

export function rememberTheme(theme: Theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Not being able to remember the choice is not worth an error.
  }
}
