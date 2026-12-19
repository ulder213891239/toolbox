const FAVORITES_KEY = 'toolbox.favorites.v1';
const RECENTS_KEY = 'toolbox.recents.v1';
const THEME_KEY = 'toolbox.theme.v1';

export type ThemeMode = 'dark' | 'light';

function readStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function loadFavorites(): string[] {
  return readStringArray(FAVORITES_KEY);
}

export function saveFavorites(ids: string[]): void {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
}

export function loadRecents(): string[] {
  return readStringArray(RECENTS_KEY);
}

export function pushRecent(toolId: string, maxItems = 8): string[] {
  const next = [toolId, ...loadRecents().filter((id) => id !== toolId)].slice(0, maxItems);
  localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  return next;
}

export function loadTheme(): ThemeMode {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === 'light' ? 'light' : 'dark';
}

export function saveTheme(theme: ThemeMode): void {
  localStorage.setItem(THEME_KEY, theme);
}
