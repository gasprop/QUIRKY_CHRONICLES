/**
 * Accounts: who is signed in, and keeping this device's library in step with the
 * server copy. Playlists, favourites and history live locally first (as they always
 * have); when signed in, every change is pushed up and a fresh sign-in pulls the
 * server copy down.
 */
import { useSyncExternalStore } from 'react';
import { getFavourites, history, incognito, playlists, setFavourites, subscribeFavourites, type Playlist } from './prefs';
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

const localHasData = () => playlists.get().length > 0 || getFavourites().size > 0 || history.get().length > 0;
const serverIsEmpty = (lib: ServerLibrary) => !lib.playlists?.length && !lib.favourites?.length && !lib.history?.length;

/**
 * Folds the account's copy of the library into this device's. The server keeps names, songs,
 * covers and visibility; it knows nothing about which playlists this device has pinned, so the
 * pin is carried across from the local list — otherwise every sync silently unpins them.
 */
export function mergeLibraryPlaylists(
  local: Playlist[],
  fromServer: (Playlist & { serverId?: string })[],
): Playlist[] {
  const mine = new Map(local.map((p) => [p.id, p]));
  const merged = fromServer.map((p) => {
    // Whichever copy was touched last wins, per playlist: that is what carries a pin (or an
    // un-pin, or a rename) from the phone to the laptop and back. A change made offline on this
    // device has not been pushed yet, so its timestamp is still the newer one.
    const here = mine.get(p.id);
    const localIsNewer = !!here && (here.updatedAt ?? 0) > (p.updatedAt ?? 0);
    return {
      id: p.id,
      name: localIsNewer ? here!.name : p.name,
      slugs: localIsNewer ? here!.slugs : (p.slugs ?? []),
      cover: localIsNewer ? here!.cover : p.cover,
      visibility: localIsNewer ? here!.visibility : p.visibility,
      pub: p.serverId, originBy: p.originBy ?? here?.originBy ?? null,
      updatedAt: localIsNewer ? here!.updatedAt : p.updatedAt,
      pinnedAt: localIsNewer ? here!.pinnedAt : p.pinnedAt,
    };
  });
  const known = new Set(merged.map((p) => p.id));
  return [...merged, ...local.filter((p) => !known.has(p.id))];
}

function applyLibrary(lib: ServerLibrary) {
  applying = true;
  try {
    playlists.set(mergeLibraryPlaylists(playlists.get(), lib.playlists ?? []));

    const favs = [...new Set([...(lib.favourites ?? []), ...getFavourites()])];
    if (favs.join() !== [...getFavourites()].join()) setFavourites(favs);

    const seen = [...(lib.history ?? [])];
    for (const s of history.get()) if (!seen.includes(s)) seen.push(s);
    history.set(seen.slice(0, 60));
  } finally { applying = false; }
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
export function pushLibraryNow() {
  if (!me || applying) return Promise.resolve();
  const body = {
    playlists: playlists.get().map((p) => ({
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
        playlists.set(playlists.get().map((p) => {
          const s = byId.get(p.id);
          return s ? { ...p, pub: s.serverId, originBy: s.originBy ?? p.originBy ?? null, visibility: s.visibility ?? p.visibility } : p;
        }));
      } finally { applying = false; }
    })
    .catch(() => { /* offline or server hiccup: the next change pushes again */ });
}
function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { void pushLibraryNow(); }, 700);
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
