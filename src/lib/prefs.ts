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

/**
 * Whose library is on screen. `null` is the device's own library — what a guest keeps, and what
 * a signed-in listener's library used to be. A username parks a library under that name, so two
 * accounts on one browser never see each other's playlists, favourites or listening, and signing
 * out leaves the account's library on the device instead of throwing it away.
 */
let libraryOwner: string | null = null;
export const libraryKey = (name: string): string => (libraryOwner ? `${name}@${libraryOwner.toLowerCase()}` : name);
export const currentLibraryOwner = (): string | null => libraryOwner;

/* A store reads its key on every access, so switching accounts can simply point the whole
   library somewhere else and tell every listener to re-read. */
/** Everyone who keeps a per-account library: playlists, trash, favourites, history. */
const scopeReaders = new Set<() => void>();
export function setLibraryOwner(owner: string | null): void {
  const next = owner ? owner.toLowerCase() : null;
  if (next === libraryOwner) return;
  libraryOwner = next;
  scopeReaders.forEach((reload) => reload());
}

export interface SongPrefs { volume?: Record<string, number>; mute?: string[]; solo?: string[]; rate?: number; pos?: number; version?: string }
export const readSong = (slug: string) => readPref<SongPrefs>(`song:${slug}`, {}) ?? {};
export const writeSong = (slug: string, patch: SongPrefs) => writePref(`song:${slug}`, { ...readSong(slug), ...patch });

interface Store<T> {
  get(): T;
  set(next: T): void;
  use(): T;
  subscribe(fn: () => void): () => void;
}

/**
 * A small saved value that React components can watch. `account: true` moves it with the
 * signed-in account (see `setLibraryOwner`); everything else is a device preference.
 */
function store<T>(name: string, initial: T, valid: (v: unknown) => boolean, account = false): Store<T> {
  const keyOf = () => (account ? libraryKey(name) : name);
  const read = (): T => {
    const saved = readPref<unknown>(keyOf(), initial);
    return valid(saved) ? (saved as T) : initial;
  };
  let value = read();
  const subs = new Set<() => void>();
  const sub = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
  const adopt = () => { value = read(); subs.forEach((f) => f()); };
  if (account) scopeReaders.add(adopt);
  const watch = () => keyOf();
  storageWatch(watch, adopt);
  return {
    get: () => value,
    set(next: T) { value = next; writePref(keyOf(), next); subs.forEach((f) => f()); },
    use: () => useSyncExternalStore(sub, () => value),
    subscribe: sub,
  };
}

/* The installed app and a browser tab are two windows on one origin, so they share this
   storage but not their React state. Without this, the window that speaks last wins: the tab
   still holding yesterday's list writes it back over the rename the app just made. */
const watchers: { key: () => string; adopt: () => void }[] = [];
function storageWatch(key: () => string, adopt: () => void) {
  watchers.push({ key, adopt });
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    for (const w of watchers) if (e.key === `sv:${w.key()}`) w.adopt();
  });
}

/* ---------- favourites ---------- */

const favRead = (): ReadonlySet<string> => {
  const raw = readPref<unknown>(libraryKey('fav'), []);
  return new Set(Array.isArray(raw) ? (raw as string[]) : []);
};
let favourites = favRead();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
storageWatch(() => libraryKey('fav'), () => { favourites = favRead(); listeners.forEach((f) => f()); });
scopeReaders.add(() => { favourites = favRead(); listeners.forEach((f) => f()); });

export function toggleFavourite(slug: string) {
  const next = new Set(favourites);
  if (!next.delete(slug)) next.add(slug);
  favourites = next;
  writePref(libraryKey('fav'), [...next]);
  listeners.forEach((f) => f());
}
export const useFavourites = () => useSyncExternalStore(subscribe, () => favourites);
export const subscribeFavourites = subscribe;
/** Replace the whole favourite set (used when an account's synced library arrives). */
export function setFavourites(slugs: string[]) {
  favourites = new Set(slugs);
  writePref(libraryKey('fav'), [...favourites]);
  listeners.forEach((f) => f());
}
export const getFavourites = () => favourites;

// The settings sheet and player share the same persistent controls.
export const keepAwake = store<boolean>('fullscreen-awake',false,v=>typeof v==='boolean');
export type ArtStyle = 'both' | 'rings' | 'light';
export const artStyle = store<ArtStyle>('art-style','both',v=>v==='both'||v==='rings'||v==='light');
export const artIntensity = store<number>('art-intensity',75,v=>typeof v==='number'&&v>=0&&v<=100);
export const livingArtwork = store<boolean>('living', false, v=>typeof v==='boolean');
export const lyricSize = store<number>('text', 1, v=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<4);
export const lyricMode = store<import('./lyrics').LyricMode>('mode','pure',v=>v==='pure'||v==='practice'||v==='edit');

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

/** A deleted playlist, kept whole: it is a name and a few song slugs, so a trash costs nothing. */
export interface TrashedPlaylist extends Playlist { deletedAt: number }

/** The fields the account keeps, in one comparable string. */
export function playlistFingerprint(p: Playlist): string {
  return JSON.stringify([p.name, p.slugs ?? [], p.cover ?? null, p.visibility ?? 'public', p.pinnedAt ?? null]);
}
export const playlists = store<Playlist[]>('playlists', [], Array.isArray, true);
/** Deleted playlists wait here — per account, and long enough to be wanted back. */
export const trash = store<TrashedPlaylist[]>('trash', [], Array.isArray, true);
export const TRASH_LIMIT = 100;

export function createPlaylist(name: string, slug?: string): string {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  playlists.set([...playlists.get(), { id, name: name.trim() || 'My playlist', slugs: slug ? [slug] : [], updatedAt: Date.now() }]);
  return id;
}
export const updatePlaylist = (id: string, change: (p: Playlist) => Playlist) =>
  playlists.set(playlists.get().map((p) => (p.id === id ? { ...change(p), updatedAt: Date.now() } : p)));
export const deletePlaylist = (id: string) => removePlaylist(id);

/** Sends a playlist to the trash without losing it, newest first, capped. */
export function trashPlaylist(playlist: Playlist): void {
  const entry: TrashedPlaylist = { ...playlist, deletedAt: Date.now() };
  trash.set([entry, ...trash.get().filter((t) => t.id !== playlist.id)].slice(0, TRASH_LIMIT));
}

/** Takes a playlist out of the list and into the trash — and hands it back, for Undo. */
export function removePlaylist(id: string): { playlist: Playlist; index: number } | null {
  const list = playlists.get();
  const index = list.findIndex((p) => p.id === id);
  if (index < 0) return null;
  const playlist = list[index];
  playlists.set(list.filter((p) => p.id !== id));
  trashPlaylist(playlist);
  return { playlist, index };
}
/** Puts a playlist back where it was (Undo, or a restore from the trash). */
export function restorePlaylist(playlist: Playlist, index = 0): void {
  const list = playlists.get().filter((p) => p.id !== playlist.id);
  list.splice(Math.min(Math.max(0, index), list.length), 0, playlist);
  playlists.set(list);
  trash.set(trash.get().filter((t) => t.id !== playlist.id));
}
/** Restore by id, straight from the trash. */
export function restoreFromTrash(id: string): string | null {
  const entry = trash.get().find((t) => t.id === id);
  if (!entry) return null;
  const { deletedAt, ...playlist } = entry;
  void deletedAt;
  restorePlaylist(playlist, 0);
  return playlist.id;
}
/** Forget one trashed playlist for good. */
export function purgeTrash(id: string): void { trash.set(trash.get().filter((t) => t.id !== id)); }
/** Forget everything in the trash. */
export function emptyTrash(): void { trash.set([]); }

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
export const history = store<string[]>('history', [], Array.isArray, true);
export function noteHeard(slug: string): void {
  history.set([slug, ...history.get().filter((s) => s !== slug)].slice(0, 60));
}

/** Private listening: while on, nothing played is recorded — no history, no plays, no feeds. */
export const incognito = store<boolean>('incognito', false, (v) => typeof v === 'boolean');

/** Songs kept on this device: slug → the catalog version they were saved from. */
export const useDownloads = () => saved.use();
export type OfflineTier = 'lite' | 'video' | 'full';
export const tiers = store<Record<string, OfflineTier>>('offline-tiers', {}, v=>!!v && typeof v==='object');
export const saved = store<Record<string, string>>('saved', {}, (v) => !!v && typeof v === 'object');

/** The last song that was actually heard, kept after the player is closed. */
export const lastHeard = store<string>('heard', '', (v) => typeof v === 'string');

/** The song the player is holding and where it is, so a reload brings it back. */
export const session = {
  get: () => { const s = readPref<{ slug?: unknown; pos?: unknown } | null>('now', null); return typeof s?.slug === 'string' ? { slug: s.slug, pos: Number(s.pos) || 0 } : null; },
  set: (value: { slug: string; pos: number } | null) => writePref('now', value),
};

/** The guest library as it stands on disk (used when moving it into an account). */
export function guestLibrary() {
  return {
    playlists: readPref<Playlist[]>('playlists', []),
    favourites: readPref<string[]>('fav', []),
    history: readPref<string[]>('history', []),
    trash: readPref<TrashedPlaylist[]>('trash', []),
  };
}
/** Hand this device's guest library over to the signed-in account, once the listener agrees. */
export function adoptGuestLibrary(): void {
  const guest = guestLibrary();
  if (!Array.isArray(guest.playlists)) return;
  const known = new Set(playlists.get().map((p) => p.id));
  const moved = guest.playlists.filter((p) => p && typeof p.id === 'string' && !known.has(p.id));
  if (moved.length) playlists.set([...playlists.get(), ...moved]);
  if (Array.isArray(guest.favourites) && guest.favourites.length) {
    setFavourites([...new Set([...getFavourites(), ...guest.favourites])]);
  }
  if (Array.isArray(guest.history) && guest.history.length) {
    history.set([...new Set([...history.get(), ...guest.history])].slice(0, 60));
  }
  const trashed = trash.get();
  if (Array.isArray(guest.trash) && guest.trash.length) {
    const ids = new Set(trashed.map((t) => t.id));
    trash.set([...trashed, ...guest.trash.filter((t) => t && !ids.has(t.id))].slice(0, TRASH_LIMIT));
  }
  // the guest copies are empty now: the same playlists must not be offered twice
  writePref('playlists', []);
  writePref('fav', []);
  writePref('history', []);
  writePref('trash', []);
}

export type Transition = 'standard' | 'gapless' | 'crossfade';
export const transition = store<Transition>('transition','gapless', v=>v==='standard'||v==='gapless'||v==='crossfade');
export const chromatic = store('chromatic',true,v=>typeof v==='boolean');
export type Scene = 'Artwork' | 'Lyrics' | 'Split';
export const scene = store<Scene>('scene','Split',v=>v==='Artwork'||v==='Lyrics'||v==='Split');
