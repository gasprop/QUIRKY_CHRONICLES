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
export const subscribeFavourites = subscribe;
/** Replace the whole favourite set (used when an account's synced library arrives). */
export function setFavourites(slugs: string[]) {
  favourites = new Set(slugs);
  writePref('fav', [...favourites]);
  listeners.forEach((f) => f());
}
export const getFavourites = () => favourites;

/* The installed app and a browser tab are two windows on one origin, so they share this
   storage but not their React state. Without this, the window that speaks last wins: the tab
   still holding yesterday's list writes it back over the rename the app just made. */
const onStorage = (key: string, adopt: () => void) => {
  if (typeof window === 'undefined') return;
  window.addEventListener('storage', (e) => { if (e.key === `sv:${key}`) adopt(); });
};
onStorage('fav', () => {
  const raw = readPref<unknown>('fav', []);
  favourites = new Set(Array.isArray(raw) ? (raw as string[]) : []);
  listeners.forEach((f) => f());
});

/** A small saved value that React components can watch. */
function store<T>(key: string, initial: T, valid: (v: unknown) => boolean) {
  const read = (): T => {
    const saved = readPref<unknown>(key, initial);
    return valid(saved) ? (saved as T) : initial;
  };
  let value = read();
  const subs = new Set<() => void>();
  const sub = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
  onStorage(key, () => { value = read(); subs.forEach((f) => f()); });
  return {
    get: () => value,
    set(next: T) { value = next; writePref(key, next); subs.forEach((f) => f()); },
    use: () => useSyncExternalStore(sub, () => value),
    subscribe: sub,
  };
}

/** Move on to the next song by itself, or wait to be asked. */
export const autoNext = store<boolean>('autonext', true, (v) => typeof v === 'boolean');

/**
 * `cover` chooses the playlist's picture: `design:<artwork index>` for its own generated
 * artwork, `collage` for the first four songs, `first` for the first song alone.
 * Absent means a design derived from the id, so every playlist has a stable face.
 */
export interface Playlist {
  id: string; name: string; slugs: string[];
  cover?: string; updatedAt?: number;
  /** Pinned playlists lead the Playlists page, most recently pinned first. */
  pinnedAt?: number;
  /** Public by default once accounts exist; private stays on the owner's pages only. */
  visibility?: 'public' | 'private';
  /** Server id of the synced copy, once the account has stored this playlist. */
  pub?: string;
  /** Username this playlist was saved a copy from, when it was. */
  originBy?: string | null;
  /**
   * The account's copy of this playlist as of the last sync, fingerprinted. A copy whose own
   * fingerprint no longer matches has changes this device has not pushed yet. Comparing
   * content rather than `updatedAt` is deliberate: two devices and a server need not agree on
   * the time, and a window that never pushed leaves no timestamp to compare.
   */
  synced?: string;
}

/** The fields the account keeps, in one comparable string. */
export function playlistFingerprint(p: Playlist): string {
  return JSON.stringify([p.name, p.slugs ?? [], p.cover ?? null, p.visibility ?? 'public', p.pinnedAt ?? null]);
}
export const playlists = store<Playlist[]>('playlists', [], Array.isArray);

export function createPlaylist(name: string, slug?: string): string {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  playlists.set([...playlists.get(), { id, name: name.trim() || 'My playlist', slugs: slug ? [slug] : [], updatedAt: Date.now() }]);
  return id;
}
export const updatePlaylist = (id: string, change: (p: Playlist) => Playlist) =>
  playlists.set(playlists.get().map((p) => (p.id === id ? { ...change(p), updatedAt: Date.now() } : p)));
export const deletePlaylist = (id: string) => playlists.set(playlists.get().filter((p) => p.id !== id));

/** Takes a playlist out and hands it back (with its place), so the UI can offer Undo. */
export function removePlaylist(id: string): { playlist: Playlist; index: number } | null {
  const list = playlists.get();
  const index = list.findIndex((p) => p.id === id);
  if (index < 0) return null;
  playlists.set(list.filter((p) => p.id !== id));
  return { playlist: list[index], index };
}
/** Puts a removed playlist back where it was, for Undo. */
export function restorePlaylist(playlist: Playlist, index: number): void {
  const list = playlists.get().filter((p) => p.id !== playlist.id);
  list.splice(Math.min(index, list.length), 0, playlist);
  playlists.set(list);
}
export function duplicatePlaylist(id: string): string | null {
  const src = playlists.get().find((p) => p.id === id);
  if (!src) return null;
  const copy = createPlaylist(`${src.name} copy`);
  updatePlaylist(copy, (p) => ({ ...p, slugs: [...src.slugs], cover: src.cover, visibility: src.visibility, originBy: src.originBy ?? null }));
  return copy;
}
export const setPlaylistSlugs = (id: string, slugs: string[]) => updatePlaylist(id, (p) => ({ ...p, slugs }));
export const setPlaylistPinned = (id: string, pinned: boolean) =>
  updatePlaylist(id, (p) => {
    const next = { ...p };
    if (pinned) next.pinnedAt = Date.now();
    else delete next.pinnedAt;
    return next;
  });

/** Recently heard, most recent first — the “Recently played” list fills itself from this. */
export const history = store<string[]>('history', [], Array.isArray);
export function noteHeard(slug: string): void {
  history.set([slug, ...history.get().filter((s) => s !== slug)].slice(0, 60));
}

/** Private listening: while on, nothing played is recorded — no history, no plays, no feeds. */
export const incognito = store<boolean>('incognito', false, (v) => typeof v === 'boolean');

/** Songs kept on this device: slug → the catalog version they were saved from. */
export const saved = store<Record<string, string>>('saved', {}, (v) => !!v && typeof v === 'object');

/** The last song that was actually heard, kept after the player is closed. */
export const lastHeard = store<string>('heard', '', (v) => typeof v === 'string');

/** The song the player is holding and where it is, so a reload brings it back. */
export const session = {
  get: () => { const s = readPref<{ slug?: unknown; pos?: unknown } | null>('now', null); return typeof s?.slug === 'string' ? { slug: s.slug, pos: Number(s.pos) || 0 } : null; },
  set: (value: { slug: string; pos: number } | null) => writePref('now', value),
};
