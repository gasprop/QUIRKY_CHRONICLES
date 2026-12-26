/**
 * Accounts: who is signed in, and keeping this device's library in step with the
 * server copy. Playlists, favourites and history live locally first (as they always
 * have); when signed in, every change is pushed up and a fresh sign-in pulls the
 * server copy down.
 */
import { useSyncExternalStore } from 'react';
import {
  getFavourites, history, incognito, playlists, playlistFingerprint, readPref, setFavourites,
  subscribeFavourites, type Playlist,
} from './prefs';
import { authSheet } from './ui';

export interface Me { username: string; name: string; isOfficial: boolean; avatar: number }

let me: Me | null = null;
let applying = false; // true while server data is being written locally, so it does not echo back up
const subs = new Set<() => void>();
const sub = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
function setMe(next: Me | null) { me = next; subs.forEach((f) => f()); }
export const useMe = () => useSyncExternalStore(sub, () => me);
export const signedIn = () => me;

/** False until the startup session check has answered, so pages do not guess "guest". */
let sessionReady = false;
const readySubs = new Set<() => void>();
export const useSessionReady = () => useSyncExternalStore(
  (fn) => { readySubs.add(fn); return () => { readySubs.delete(fn); }; },
  () => sessionReady,
);
function setSessionReady() {
  if (sessionReady) return;
  sessionReady = true;
  readySubs.forEach((f) => f());
}

/** Shown once after a first sign-in that finds this device already holding playlists: move them? */
let moveOfferValue = false;
const moveSubs = new Set<() => void>();
export const useMoveOffer = () => useSyncExternalStore(
  (fn) => { moveSubs.add(fn); return () => { moveSubs.delete(fn); }; },
  () => moveOfferValue,
);
function setMoveOffer(v: boolean) { moveOfferValue = v; moveSubs.forEach((f) => f()); }

/**
 * Must match avatarIndexFor in api/_db.js. Non-official names never land on the
 * rhinoceros (index 28) — that artwork belongs to the official account alone.
 */
export function avatarIndexFor(username: string): number {
  let h = 0;
  for (const ch of username.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 28;
}

/** Quietly warm a public read so navigating to it feels instant. */
export function prefetch(path: string) {
  try { void fetch(path, { credentials: 'same-origin' }).catch(() => {}); } catch { /* warming is best-effort */ }
}

/** Re-read the signed-in profile (after an edit, say). */
export async function refreshMe() {
  try {
    const r = await api<{ user: Me | null }>('/api/auth');
    setMe(r.user);
    if (r.user) void refreshUnread();
  } catch { /* keep what we have */ }
}

// ---------- unread notes (a dot by your name; the list lives in Account) ----------

let unreadCount = 0;
const unreadSubs = new Set<() => void>();
export const useUnread = () => useSyncExternalStore(
  (fn) => { unreadSubs.add(fn); return () => { unreadSubs.delete(fn); }; },
  () => unreadCount,
);
export async function refreshUnread() {
  if (!me) { unreadCount = 0; unreadSubs.forEach((f) => f()); return; }
  try {
    const r = await api<{ unread: number }>('/api/notifications');
    unreadCount = r.unread ?? 0;
  } catch { /* the dot is a courtesy, never a blocker */ }
  unreadSubs.forEach((f) => f());
}
/** Bump when an artwork file is replaced — avatars are cached as immutable for a year. */
const AVATAR_VERSION = 3;
export const avatarUrl = (u: { username: string; avatar?: number; isOfficial?: boolean }) =>
  `${u.isOfficial ? '/avatars/p29.jpg' : `/avatars/p${String((u.avatar ?? avatarIndexFor(u.username)) + 1).padStart(2, '0')}.jpg`}?v=${AVATAR_VERSION}`;

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}
const post = <T>(path: string, body: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(body) });

// ---------- sign-in flows ----------

interface AuthResult { user: Me; code?: string }

async function enter(result: AuthResult) {
  setMe(result.user);
  authSheet.set(false);
  void refreshUnread();
  await syncFromServer();
  return result;
}

export async function signUp(name: string, username: string, password: string) {
  return enter(await post<AuthResult>('/api/auth', { action: 'signup', name, username, password }));
}
export async function logIn(username: string, password: string) {
  return enter(await post<AuthResult>('/api/auth', { action: 'login', username, password }));
}
export async function logInByCode(code: string) {
  return enter(await post<AuthResult>('/api/auth', { action: 'code', code }));
}
export async function regenerateCode(): Promise<string> {
  const r = await post<{ code: string }>('/api/auth', { action: 'regenerate' });
  return r.code;
}
export async function logOut() {
  try { await post('/api/auth', { action: 'logout' }); } catch { /* signed out locally either way */ }
  setMe(null);
  unreadCount = 0;
  unreadSubs.forEach((f) => f());
}

/** True when signed in; otherwise opens the sign-in sheet and returns false. */
export function requireAccount(): boolean {
  if (me) return true;
  authSheet.set(true);
  return false;
}

// ---------- library sync ----------

interface ServerLibrary {
  playlists: (Playlist & { serverId?: string; likes?: number; views?: number; copies?: number })[];
  favourites: string[];
  history: string[];
}

const localHasData = () => sharedLibrary().length > 0 || getFavourites().size > 0 || history.get().length > 0;
const serverIsEmpty = (lib: ServerLibrary) => !lib.playlists?.length && !lib.favourites?.length && !lib.history?.length;

/**
 * Folds the account's copy of the library into this device's. The server keeps names, songs,
 * covers, visibility and the pin; per playlist, the copy with changes still to push wins,
 * otherwise the account's does. Playlists the account has never heard of are simply kept, and
 * go up with the next push.
 */
export function mergeLibraryPlaylists(
  local: Playlist[],
  fromServer: (Playlist & { serverId?: string })[],
): Playlist[] {
  const mine = new Map(local.map((p) => [p.id, p]));
  const merged = fromServer.map((p) => {
    // Which copy wins is not a question of whose clock is ahead: two devices and a server need
    // not agree on the time, and a window that was never allowed to push leaves no timestamp at
    // all. Content answers it — a copy that no longer matches the version this device last
    // agreed with the account has a rename (or a pin, or a song) still to send, and the account
    // must not be allowed to erase it.
    const here = mine.get(p.id);
    const pending = !!here && here.synced !== playlistFingerprint(here);
    if (pending) {
      return { ...here!, pub: p.serverId ?? here!.pub, originBy: p.originBy ?? here!.originBy ?? null };
    }
    return {
      id: p.id,
      name: p.name,
      slugs: p.slugs ?? [],
      cover: p.cover,
      visibility: p.visibility,
      pub: p.serverId, originBy: p.originBy ?? here?.originBy ?? null,
      updatedAt: p.updatedAt,
      pinnedAt: p.pinnedAt,
      synced: playlistFingerprint(p as Playlist),
    };
  });
  const known = new Set(merged.map((p) => p.id));
  return [...merged, ...local.filter((p) => !known.has(p.id))];
}

/**
 * The library as it stands on disk, which is the library every window of this origin shares.
 * A pull is merged against this rather than against this window's memory, so a tab that has
 * been open for hours cannot answer with the list it loaded and overwrite the other window.
 */
function sharedLibrary(): Playlist[] {
  const disk = readPref<unknown>('playlists', null);
  return Array.isArray(disk) ? (disk as Playlist[]) : playlists.get();
}

function applyLibrary(lib: ServerLibrary) {
  applying = true;
  try {
    const merged = mergeLibraryPlaylists(sharedLibrary(), lib.playlists ?? []);
    // Only write when something actually changed: the write is what wakes the other windows.
    if (JSON.stringify(merged) !== JSON.stringify(playlists.get())) playlists.set(merged);

    const favs = [...new Set([...(lib.favourites ?? []), ...getFavourites()])];
    if (favs.join() !== [...getFavourites()].join()) setFavourites(favs);

    const seen = [...(lib.history ?? [])];
    for (const s of history.get()) if (!seen.includes(s)) seen.push(s);
    const trimmed = seen.slice(0, 60);
    if (trimmed.join() !== history.get().join()) history.set(trimmed);
  } finally { applying = false; }
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
export function pushLibraryNow() {
  if (!me || applying) return Promise.resolve();
  const sending = sharedLibrary();
  // What each copy looked like as it left, so the answer can tell which ones are now in step.
  const sent = new Map(sending.map((p) => [p.id, playlistFingerprint(p)]));
  const body = {
    playlists: sending.map((p) => ({
      id: p.id, name: p.name, slugs: p.slugs, cover: p.cover, visibility: p.visibility ?? 'public',
      pinnedAt: p.pinnedAt,
    })),
    favourites: [...getFavourites()],
    history: history.get(),
  };
  return api<ServerLibrary>('/api/library', { method: 'PUT', body: JSON.stringify(body) })
    .then((lib) => {
      // adopt server ids and any fields the server settled, without echoing a push back
      applying = true;
      try {
        const byId = new Map((lib.playlists ?? []).map((p) => [p.id, p]));
        // the library as it stands on disk, not this window's memory: a rename made in the
        // other window while the request was out is not something this answer may undo
        playlists.set(sharedLibrary().map((p) => {
          const s = byId.get(p.id);
          if (!s) return p;
          // The account now holds what this device sent, so the copy is in step again — unless
          // it changed while the request was out, in which case what was sent is not what is
          // here and the next push carries the difference.
          return {
            ...p, pub: s.serverId ?? p.pub, originBy: s.originBy ?? p.originBy ?? null,
            visibility: s.visibility ?? p.visibility, synced: sent.get(p.id),
          };
        }));
      } finally { applying = false; }
    })
    .catch(() => { /* offline or server hiccup: the next change pushes again */ });
}
function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushTimer = undefined; void pushLibraryNow(); }, 700);
}
/* A window going to the background (or closing) must not take a rename with it: the debounce is
   a courtesy to typing, not a reason to sit on the only copy of a change. */
function flushPush() {
  if (pushTimer === undefined) return;
  clearTimeout(pushTimer);
  pushTimer = undefined;
  void pushLibraryNow();
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPush(); });
  window.addEventListener('pagehide', flushPush);
}

/** Accept the offer: this device's playlists and favourites become the account's. */
export async function acceptMoveOffer() {
  setMoveOffer(false);
  await pushLibraryNow();
}
export function declineMoveOffer() { setMoveOffer(false); }

async function syncFromServer() {
  try {
    const lib = await api<ServerLibrary>('/api/library');
    if (serverIsEmpty(lib) && localHasData()) { setMoveOffer(true); return; }
    applyLibrary(lib);
  } catch { /* not reachable in mock/dev: stay a local library */ }
}

/** One quiet check at startup, and change-watching while signed in. */
export function bootAccount() {
  playlists.subscribe(schedulePush);
  history.subscribe(schedulePush);
  subscribeFavourites(schedulePush);
  void api<{ user: Me | null }>('/api/auth')
    .then(async (r) => {
      if (!r.user) { setSessionReady(); return; }
      setMe(r.user);
      setSessionReady();
      await syncFromServer();
    })
    .catch(() => { setSessionReady(); /* local-only mode stays exactly as before */ });
}

/* After the first frame, not before it: the session check is a courtesy, never a gate on
 * the page appearing, and it should not share the first paint's bandwidth. */
const soon = (fn: () => void) => (typeof requestAnimationFrame === 'function'
  ? requestAnimationFrame(() => { setTimeout(fn, 0); })
  : setTimeout(fn, 120));
soon(bootAccount);

// ---------- quiet listening records & song like counts ----------

export function recordPlay(slug: string, seconds: number) {
  if (seconds < 3 || incognito.get()) return;
  try {
    fetch('/api/play', {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, seconds: Math.round(seconds) }),
    }).catch(() => {});
  } catch { /* listening never depends on the server */ }
}

/** Likes and views for a song, shared by every row that shows them. */
export interface SongStats { likes: number; views: number }

const statsCache = new Map<string, SongStats>();
let statsTick = 0;
const statsSubs = new Set<() => void>();
const subStats = (fn: () => void) => { statsSubs.add(fn); return () => { statsSubs.delete(fn); }; };
/** Ticks whenever a count changes, so rows re-render without refetching. */
export const useStatsVersion = () => useSyncExternalStore(subStats, () => statsTick);
export const songStatsOf = (slug: string): SongStats | undefined => statsCache.get(slug);
function noteStats() { statsTick += 1; statsSubs.forEach((f) => f()); }

/** Fetch counts for songs not seen yet — one request for a whole row list. */
export async function loadSongStats(slugs: readonly string[]): Promise<void> {
  const missing = [...new Set(slugs)].filter((s) => s && !statsCache.has(s)).slice(0, 50);
  if (!missing.length) return;
  try {
    const r = await api<{ counts?: Record<string, number>; views?: Record<string, number> }>(
      `/api/play?slugs=${encodeURIComponent(missing.join(','))}`,
    );
    for (const s of missing) statsCache.set(s, { likes: r.counts?.[s] ?? 0, views: r.views?.[s] ?? 0 });
    noteStats();
  } catch { /* counts are a courtesy, never a blocker */ }
}

export async function songLikeCount(slug: string): Promise<number> {
  if (!statsCache.has(slug)) await loadSongStats([slug]);
  return statsCache.get(slug)?.likes ?? 0;
}
/** Keep the shared counts honest after liking or unliking. */
export function bumpLikeCache(slug: string, delta: number) {
  const s = statsCache.get(slug);
  if (!s) return;
  s.likes = Math.max(0, s.likes + delta);
  noteStats();
}
export function clearLikeCache() { statsCache.clear(); noteStats(); }
