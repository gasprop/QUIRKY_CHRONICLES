/** Everything the listener chooses is kept in this browser only. Private mode or a full disk just means it is forgotten. */
import { useSyncExternalStore } from 'react';

export function readPref<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`sv:${key}`);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch { return fallback; }
}

export function writePref(key: string, value: unknown): void {
  try { localStorage.setItem(`sv:${key}`, JSON.stringify(value)); } catch { /* not essential */ }
}

export interface SongPrefs { volume?: Record<string, number>; mute?: string[]; solo?: string[]; rate?: number; pos?: number }
export const readSong = (slug: string) => readPref<SongPrefs>(`song:${slug}`, {}) ?? {};
export const writeSong = (slug: string, patch: SongPrefs) => writePref(`song:${slug}`, { ...readSong(slug), ...patch });

const stored = readPref<unknown>('fav', []);
let favourites: ReadonlySet<string> = new Set(Array.isArray(stored) ? (stored as string[]) : []);
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function toggleFavourite(slug: string) {
  const next = new Set(favourites);
  if (!next.delete(slug)) next.add(slug);
  favourites = next;
  writePref('fav', [...next]);
  listeners.forEach((f) => f());
}
export const useFavourites = () => useSyncExternalStore(subscribe, () => favourites);
