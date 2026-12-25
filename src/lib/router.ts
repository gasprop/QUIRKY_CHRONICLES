import { useCallback, useEffect, useState, type MouseEvent } from 'react';

export type Route =
  | { page: 'home' }
  | { page: 'library' }
  | { page: 'song'; slug: string }
  | { page: 'playlists' }
  | { page: 'playlist'; id: string }
  | { page: 'art' }
  | { page: 'login' }
  | { page: 'discover'; tab: 'songs' | 'playlists' | 'users' }
  | { page: 'feed' }
  | { page: 'user'; username: string }
  | { page: 'shared'; id: string }
  | { page: 'notfound' };

export const songPath = (slug: string) => `/song/${encodeURIComponent(slug)}`;

export function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { page: 'home' };
  if (path === '/library') return { page: 'library' };
  if (path === '/playlists') return { page: 'playlists' };
  if (path === '/art') return { page: 'art' };
  if (path === '/login') return { page: 'login' };
  if (path === '/feed') return { page: 'feed' };
  if (path === '/users') return { page: 'discover', tab: 'users' }; // the people moved into Discover
  if (path === '/top') return { page: 'discover', tab: 'songs' }; // Top became Discover
  if (path === '/discover') return { page: 'discover', tab: 'songs' };
  const list = /^\/playlist\/([a-z0-9]+)$/.exec(path);
  if (list) return { page: 'playlist', id: list[1] };
  const shared = /^\/p\/([a-f0-9]{24})$/.exec(path);
  if (shared) return { page: 'shared', id: shared[1] };
  const profile = /^\/u\/([a-z0-9_]{3,24})$/.exec(path);
  if (profile) return { page: 'user', username: profile[1] };
  const song = /^\/song\/([^/]+)$/.exec(path);
  if (!song) return { page: 'notfound' };
  try { return { page: 'song', slug: decodeURIComponent(song[1]) }; } catch { return { page: 'notfound' }; }
}

/** Old shared links looked like /?song=slug. */
function upgradeLegacyUrl() {
  const old = new URLSearchParams(location.search).get('song');
  if (old && location.pathname === '/') history.replaceState(null, '', songPath(old));
}

const depth = (): number => (history.state as { depth?: number } | null)?.depth ?? 0;

export function useRoute() {
  const [route, setRoute] = useState<Route>(() => { upgradeLegacyUrl(); return parseRoute(location.pathname); });
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(location.pathname));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    if (path !== location.pathname) {
      if (replace) history.replaceState({ depth: depth() }, '', path);
      else history.pushState({ depth: depth() + 1 }, '', path);
      scrollTo(0, 0);
    }
    setRoute(parseRoute(path));
  }, []);

  /** Real "back" when we came from inside the site, otherwise the library. */
  const back = useCallback(() => {
    if (depth() > 0) history.back(); else navigate('/library', true);
  }, [navigate]);

  return { route, navigate, back };
}

/** Lets <a href> work normally (new tab, middle click) while plain clicks stay in the app. */
export function inApp(e: MouseEvent, go: () => void) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go();
}
