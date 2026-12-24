import { useCallback, useSyncExternalStore } from 'react';

/**
 * Мини-хранилище на localStorage + подписка для React.
 * Используется для закладок, истории просмотра и настроек приложения.
 */

type Listener = () => void;

function createStore<T>(key: string, initial: T) {
  const listeners = new Set<Listener>();
  let cache: T | undefined;
  let raw: string | null = null;

  const read = (): T => {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== raw || cache === undefined) {
        raw = stored;
        cache = stored ? (JSON.parse(stored) as T) : initial;
      }
      return cache as T;
    } catch {
      return initial;
    }
  };

  const write = (value: T) => {
    cache = value;
    raw = JSON.stringify(value);
    try {
      window.localStorage.setItem(key, raw);
    } catch {
      /* приватный режим — просто живём в памяти */
    }
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: Listener) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  };

  return { read, write, subscribe };
}

const favoritesStore = createStore<string[]>('aniheart:favorites', []);
const historyStore = createStore<HistoryEntry[]>('aniheart:history', []);
const settingsStore = createStore<Settings>('aniheart:settings', {
  reduceMotion: false,
  haptics: true,
  openPlayerInApp: true,
  catalogView: 'auto',
});

export interface HistoryEntry {
  slug: string;
  episode: number;
  /** Unix ms */
  at: number;
}

export type CatalogView = 'auto' | '2' | '3' | '4' | 'list';

export interface Settings {
  reduceMotion: boolean;
  haptics: boolean;
  openPlayerInApp: boolean;
  /** Как показывать каталог: авто (по ширине экрана), 2/3/4 в ряд или списком */
  catalogView: CatalogView;
}

const FAVORITES_LIMIT = 300;
const HISTORY_LIMIT = 40;

export function useFavorites() {
  const favorites = useSyncExternalStore(
    favoritesStore.subscribe,
    favoritesStore.read,
    () => [] as string[],
  );

  const toggle = useCallback((slug: string) => {
    const current = favoritesStore.read();
    const exists = current.includes(slug);
    const next = exists ? current.filter((item) => item !== slug) : [slug, ...current];
    favoritesStore.write(next.slice(0, FAVORITES_LIMIT));
    return !exists;
  }, []);

  const isFavorite = useCallback((slug: string) => favorites.includes(slug), [favorites]);

  return { favorites, toggle, isFavorite };
}

export function useHistory() {
  const history = useSyncExternalStore(
    historyStore.subscribe,
    historyStore.read,
    () => [] as HistoryEntry[],
  );

  const track = useCallback((slug: string, episode: number) => {
    const current = historyStore.read().filter((entry) => entry.slug !== slug);
    historyStore.write(
      [{ slug, episode, at: Date.now() }, ...current].slice(0, HISTORY_LIMIT),
    );
  }, []);

  const remove = useCallback((slug: string) => {
    historyStore.write(historyStore.read().filter((entry) => entry.slug !== slug));
  }, []);

  const clear = useCallback(() => historyStore.write([]), []);

  return { history, track, remove, clear };
}

export function useSettings() {
  const settings = useSyncExternalStore(
    settingsStore.subscribe,
    settingsStore.read,
    () => settingsStore.read(),
  );

  const update = useCallback((patch: Partial<Settings>) => {
    settingsStore.write({ ...settingsStore.read(), ...patch });
  }, []);

  return { settings, update };
}

/** Лёгкая вибрация для нативных ощущений (Android). Учитывает настройку. */
export function haptic(pattern: number | number[] = 8) {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  if (!settingsStore.read().haptics) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* игнорируем */
  }
}
