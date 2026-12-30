import {writePref} from './prefs';
import {clearUndo} from './ui';
import {resetOrder} from './queue';
import { changeViewer, peek, remember, viewerEpoch } from '../lib/snapshots';
/**
 * Accounts: who is signed in, and keeping this device's library in step with the
 * server copy. Playlists, favourites and history live locally first (as they always
 * have); when signed in, every change is pushed up and a fresh sign-in pulls the
 * server copy down.
 */
import { useSyncExternalStore } from 'react';
import {
  adoptGuestLibrary, currentLibraryOwner, getFavourites, guestLibrary, history, incognito,
  playlists, playlistFingerprint, readPref, setFavourites, setLibraryOwner, subscribeFavourites,
  trash, type Playlist, type TrashedPlaylist,
} from './prefs';
import { authSheet } from './ui';

export interface Me { username: string; name: string; isOfficial: boolean; avatar: number }

let me: Me | null = null;
let applying = false; // true while server data is being written locally, so it does not echo back up
const subs = new Set<() => void>();
const sub = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
function setMe(next: Me | null) {
  if(me?.username && next?.username!==me.username){clearUndo();resetOrder()}
  changeViewer(next?.username ?? '');
  unreadCount=peek<number>('notes','unread')??0;
  unreadSubs.forEach(f=>f());
  me = next; subs.forEach((f) => f()); }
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

/** Re-read the signed-in profile (after an edit, say). */
export async function refreshMe() {
  try {
    const r = await api<{ user: Me | null }>('/api/auth');
    if(!('user' in r))return;
    if(!r.user)useLibraryOf(null);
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
    const ticket=viewerEpoch()
    const r = await api<{ unread: number }>('/api/notifications');
    if(ticket!==viewerEpoch())return
    unreadCount = r.unread ?? 0;
    remember('notes','unread',unreadCount,ticket)
  } catch { /* the dot is a courtesy, never a blocker */ }
  unreadSubs.forEach((f) => f());
}
/** Bump when an artwork file is replaced — avatars are cached as immutable for a year. */
const AVATAR_VERSION = 3;
export const avatarUrl = (u: { username: string; avatar?: number; isOfficial?: boolean }) =>
  `${u.isOfficial ? '/avatars/p29.jpg' : `/avatars/p${String((u.avatar ?? avatarIndexFor(u.username)) + 1).padStart(2, '0')}.jpg`}?v=${AVATAR_VERSION}`;

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('Offline');
  const res = await fetch(path, {
    signal:AbortSignal.timeout(path==='/api/library'?15000:init?.method?8000:3900),
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if(path==='/api/auth'&&!init?.method&&res.status===401)return {user:null} as T;
  const data = await res.json() as { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`),{status:res.status});
  return data as T;
}
const post = <T>(path: string, body: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(body) });

// Only replay background reads. A response to a timed-out write may still
// have committed, so reconcile from a fresh full library before writing again.
async function accountRead<T>(path:'/api/auth'|'/api/library', ticket:number):Promise<T>{
  try {
    return await api<T>(path,{signal:AbortSignal.timeout(path==='/api/auth'?6000:10000),cache:'no-store'});
  } catch(error){
    const status=(error as {status?:number})?.status;
    if(ticket!==generation || !navigator.onLine || (status && status<500))throw error;
    await new Promise(resolve=>setTimeout(resolve,750));
    if(ticket!==generation || !navigator.onLine)throw error;
    return api<T>(path,{signal:AbortSignal.timeout(12000),cache:'no-store'});
  }
}

// ---------- sign-in flows ----------

interface AuthResult { user: Me; code?: string }

async function enter(result: AuthResult) {
  verified=true;useLibraryOf(result.user.username);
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
  generation++;pulledFor=null;verified=false;
  try { await post('/api/auth', { action: 'logout' }); } catch { /* signed out locally either way */ }
  setMe(null);
  unreadCount = 0;
  unreadSubs.forEach((f) => f());
  // the account's playlists stay on the device, under its own name; the page goes back to the
  // device's own library, so the next person does not inherit anyone else's
  useLibraryOf(null);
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
  trash?: TrashedPlaylist[];
}

/** True when this device holds an unsigned-in library worth offering to the account. */
const guestHasData = () => {
  const guest = guestLibrary();
  return (Array.isArray(guest.playlists) && guest.playlists.length > 0)
    || (Array.isArray(guest.favourites) && guest.favourites.length > 0)
    || (Array.isArray(guest.history) && guest.history.length > 0);
};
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
  trashedIds: readonly string[] = [],
): Playlist[] {
  const mine = new Map(local.map((p) => [p.id, p]));
  // A playlist in the trash is deleted everywhere: the account's copy must not come back the
  // next time a page loads. The trash is the deletion record, not an absence to be re-filled.
  const gone = new Set(trashedIds);
  const merged = fromServer.filter((p) => !gone.has(p.id)).map((p) => {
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
  const disk = readPref<unknown>(libraryName('playlists'), null);
  return Array.isArray(disk) ? (disk as Playlist[]) : playlists.get();
}
/** The key this account's library lives under (the store in prefs.ts does the same). */
function libraryName(name: string): string {
  const owner = currentLibraryOwner();
  return owner ? `${name}@${owner}` : name;
}

function applyLibrary(lib: ServerLibrary) {
  applying = true;
  try {
    if (Array.isArray(lib.trash)) {
      const here = trash.get();
      const byId = new Map<string, TrashedPlaylist>();
      for (const t of [...here, ...lib.trash]) if (t && typeof t.id === 'string') byId.set(t.id, t);
      const next = [...byId.values()].sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0)).slice(0, 100);
      // drops the trash entry of anything that is live again on either side
      const live = new Set(sharedLibrary().filter(p=>p.synced!==playlistFingerprint(p)).map(p=>p.id));
      const kept = next.filter((t) => !live.has(t.id));
      if (JSON.stringify(kept) !== JSON.stringify(here)) trash.set(kept);
    }
    const merged = mergeLibraryPlaylists(sharedLibrary(), lib.playlists ?? [], trash.get().map((t) => t.id));
    // Only write when something actually changed: the write is what wakes the other windows.
    if (JSON.stringify(merged) !== JSON.stringify(playlists.get())) playlists.set(merged);

    const previous=readPref<string[]>(libraryName('syncedLikes'),[]);
    const local=getFavourites();
    const favs=[...new Set([...(lib.favourites??[]).filter(s=>!previous.includes(s)||local.has(s)),...[...local].filter(s=>!previous.includes(s))])];
    if (favs.join() !== [...getFavourites()].join()) setFavourites(favs);

    const seen = [...(lib.history ?? [])];
    for (const s of history.get()) if (!seen.includes(s)) seen.push(s);
    const trimmed = seen.slice(0, 60);
    if (trimmed.join() !== history.get().join()) history.set(trimmed);
  } finally { applying = false; }
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
/**
 * The account whose library has been pulled into this device. A push before that has landed
 * would send this device's (possibly empty) list as the truth, and the server deletes whatever
 * it is not sent — which is how a library can vanish.
 */
let pulledFor: string | null = null;

type SyncState = 'connecting' | 'idle' | 'loading' | 'ready' | 'profile' | 'offline';
let state: SyncState = 'idle';
let generation = 0;
let retryTimer:ReturnType<typeof setTimeout>;
let verified=false;
const watchers = new Set<() => void>();
function publish(next: SyncState) {
  state = next;
  clearTimeout(retryTimer);
  if((next==='offline'||next==='profile')&&navigator.onLine)retryTimer=setTimeout(reconnect,10000);
  watchers.forEach(fn => fn());
}
export const useLibraryStatus = () => useSyncExternalStore(
  fn => { watchers.add(fn); return () => { watchers.delete(fn); }; },
  () => state,
);

export function pushLibraryNow() {
  const ticket = generation;
  if (!me || applying) return Promise.resolve();
  if (pulledFor !== me.username || currentLibraryOwner() !== me.username.toLowerCase()) return Promise.resolve();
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
    trash: trash.get().map((t) => ({
      id: t.id, name: t.name, slugs: t.slugs, cover: t.cover,
      visibility: t.visibility ?? 'public', deletedAt: t.deletedAt,
    })),
  };
  const payload = JSON.stringify(body);
  // keepalive: a delete followed by a refresh must still reach the server, and a request that
  // dies with the page is exactly how "I deleted it and it came back" happens. Large libraries
  // go without it — the browser caps a keepalive body at 64 KB and would drop the request.
  return api<ServerLibrary>('/api/library', { method: 'PUT', body: payload, ...(new TextEncoder().encode(payload).byteLength < 60000 ? { keepalive: true } : {}) })
    .then((lib) => {
      if (ticket !== generation) return;
      writePref(libraryName('syncedLikes'),body.favourites);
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
    .catch(() => { if(ticket===generation){pulledFor=null;publish('offline')} });
}
/** Pick a library by the account it belongs to, or the device's own when signed out. Nothing
 *  has been pulled for it yet, so nothing may be pushed from it either. */
function useLibraryOf(owner: string | null): void {
  generation++;
  clearTimeout(pushTimer);
  pushTimer = undefined;
  pulledFor = null;
  publish('idle');
  setLibraryOwner(owner);
}
function schedulePush() {
  if (applying || !me || pulledFor !== me.username) return;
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
  adoptGuestLibrary();
  await pushLibraryNow();
}
export function declineMoveOffer() { setMoveOffer(false); }

// The profile contains playlists but does not include the deletion log or history.
// Only a complete GET /library may unlock the destructive full-library PUT.
export async function syncFromServer() {
  const who = me?.username;
  if(!who || !verified)return reconnect();
  if (state === 'loading' || currentLibraryOwner() !== who.toLowerCase()) return;
  const ticket = generation;
  const current = () => ticket === generation && me?.username === who && currentLibraryOwner() === who.toLowerCase();
  publish('loading');
  try {
    const lib = await accountRead<ServerLibrary>('/api/library',ticket);
    if (!current()) return;
    if (![lib.playlists, lib.history, lib.favourites].every(Array.isArray)) throw Error('Incomplete library');
    applyLibrary(lib);
    writePref(libraryName('syncedLikes'),lib.favourites);
    pulledFor = who;
    publish('ready');
    if (serverIsEmpty(lib) && guestHasData()) setMoveOffer(true);
    if (JSON.stringify(lib.favourites)!==JSON.stringify([...getFavourites()]) || JSON.stringify((lib.trash??[]).map(t=>t.id).sort())!==JSON.stringify(trash.get().map(t=>t.id).sort()) || playlists.get().some((p) => p.synced !== playlistFingerprint(p))) schedulePush();
    return;
  } catch {
    if (!current()) return;
    pulledFor = null;
  }
  try {
    const profile = await api<Pick<ServerLibrary,'playlists'|'favourites'> & {user: Me; isMe: boolean}>(
      '/api/user?username=' + encodeURIComponent(who)
    );
    if (!current()) return;
    if (!profile.isMe || profile.user?.username?.toLowerCase() !== who.toLowerCase() ||
        !Array.isArray(profile.playlists)) throw Error('Profile mismatch');
    const {favourites: _likes, ...profileView} = profile;
    if ('stats' in profileView) remember('self',who,profileView,viewerEpoch());
    applyLibrary({playlists: profile.playlists, favourites: profile.favourites ?? [...getFavourites()], history: []});
    publish('profile');
  } catch {
    if (current()) publish('offline');
  }
}

/** One quiet check at startup, and change-watching while signed in. */
export function bootAccount() {
  playlists.subscribe(schedulePush);
  trash.subscribe(schedulePush);
  history.subscribe(schedulePush);
  subscribeFavourites(schedulePush);
  if(typeof window==='undefined')return;
  window.addEventListener('online',reconnect);
  window.addEventListener('offline',disconnect);
  window.addEventListener('focus',()=>{if(state==='offline'||state==='profile')reconnect()});
  void reconnect();
}
function disconnect(){
  generation++;pulledFor=null;verified=false;publish('offline');setSessionReady();
}
let checking=-1;
async function reconnect(){
  if(navigator.onLine===false){disconnect();return}
  const boot=generation;
  if(checking===boot)return;
  checking=boot;
  try{
    if(state==='offline'||state==='profile')publish('connecting');
    const r=await accountRead<{user:Me|null}>('/api/auth',boot);
    if(boot!==generation)return;
    if(r.user===null){verified=false;setMe(null);useLibraryOf(null);return}
    if(!r.user?.username)throw Error('Missing session response');
    verified=true;
    if(currentLibraryOwner()!==r.user.username.toLowerCase())useLibraryOf(r.user.username);
    setMe(r.user);setSessionReady();
    void refreshUnread();await syncFromServer();
  }catch{if(boot===generation)disconnect()}
  finally{if(checking===boot)checking=-1;setSessionReady()}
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
