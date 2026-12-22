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

export interface SongPrefs { volume?: Record<string, number>; mute?: string[]; solo?: string[]; rate?: number; pos?: number; version?: string }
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

/** A small saved value that React components can watch. */
function store<T>(key: string, initial: T, valid: (v: unknown) => boolean) {
  const saved = readPref<unknown>(key, initial);
  let value = valid(saved) ? (saved as T) : initial;
  const subs = new Set<() => void>();
  const sub = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
  return {
    get: () => value,
    set(next: T) { value = next; writePref(key, next); subs.forEach((f) => f()); },
    use: () => useSyncExternalStore(sub, () => value),
  };
}

/** Move on to the next song by itself, or wait to be asked. */
export const autoNext = store<boolean>('autonext', true, (v) => typeof v === 'boolean');

export interface Playlist { id: string; name: string; slugs: string[] }
export const playlists = store<Playlist[]>('playlists', [], Array.isArray);

export function createPlaylist(name: string, slug?: string): string {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  playlists.set([...playlists.get(), { id, name: name.trim() || 'My playlist', slugs: slug ? [slug] : [] }]);
  return id;
}
export const updatePlaylist = (id: string, change: (p: Playlist) => Playlist) => playlists.set(playlists.get().map((p) => (p.id === id ? change(p) : p)));
export const deletePlaylist = (id: string) => playlists.set(playlists.get().filter((p) => p.id !== id));

/** Songs kept on this device: slug → the catalog version they were saved from. */
export const saved = store<Record<string, string>>('saved', {}, (v) => !!v && typeof v === 'object');

/** The last song that was actually heard, kept after the player is closed. */
export const lastHeard = store<string>('heard', '', (v) => typeof v === 'string');

/** The song the player is holding and where it is, so a reload brings it back. */
export const session = {
  get: () => { const s = readPref<{ slug?: unknown; pos?: unknown } | null>('now', null); return typeof s?.slug === 'string' ? { slug: s.slug, pos: Number(s.pos) || 0 } : null; },
  set: (value: { slug: string; pos: number } | null) => writePref('now', value),
};
