import { useCallback, useEffect, useState, type MouseEvent } from 'react';

export type Route =
  | { page: 'home' }
  | { page: 'library' }
  | { page: 'song'; slug: string }
  | { page: 'playlists' }
  | { page: 'playlist'; id: string }
  | { page: 'art' }
  | { page: 'apps' }
  | { page: 'about' }
  | { page: 'help' }
  | { page: 'faq' }
  | { page: 'app'; id: string }
  | { page: 'login' }
  | { page: 'discover'; tab: DiscoverTab; range: string; artist?: string }
  | { page: 'feed' }
  | { page: 'user'; username: string }
  | { page: 'shared'; id: string }
  | { page: 'notfound' };

export type DiscoverTab = 'songs' | 'playlists' | 'listeners' | 'users' | 'artists';

export const songPath = (slug: string) => `/song/${encodeURIComponent(slug)}`;

/** The one true address for a Discover view — tabs are pages, not local state. */
export const discoverPath = (tab: DiscoverTab, opts: { range?: string; artist?: string } = {}) => {
  const q = new URLSearchParams();
  if (tab === 'listeners' && opts.range) q.set('range', opts.range);
  if (tab === 'artists' && opts.artist) q.set('artist', opts.artist);
  const query = q.toString();
  return `/discover/${tab}${query ? `?${query}` : ''}`;
};

export function parseRoute(pathname: string, search = ''): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { page: 'home' };
  if (path === '/library') return { page: 'library' };
  if (path === '/playlists') return { page: 'playlists' };
  if (path === '/art') return { page: 'art' };
  if (path === '/apps') return { page: 'apps' };
  if (path === '/about') return { page: 'about' };
  if (path === '/help') return { page: 'help' };
  if (path === '/faq') return { page: 'faq' };
  const app = /^\/apps\/(ios|android|mac)$/.exec(path);
  if (app) return { page: 'app', id: app[1] };
  if (path === '/login') return { page: 'login' };
  if (path === '/feed') return { page: 'feed' };
  // old addresses still land in the right place
  if (path === '/users') return { page: 'discover', tab: 'users', range: '7d' };
  if (path === '/top') return { page: 'discover', tab: 'songs', range: '7d' };
  const found = /^\/discover(?:\/(songs|playlists|listeners|users|artists))?$/.exec(path);
  if (found) {
    const params = new URLSearchParams(search);
    const tab = (found[1] as DiscoverTab) || 'songs';
    return {
      page: 'discover',
      tab,
      range: params.get('range') || '7d',
      artist: tab === 'artists' ? params.get('artist') || undefined : undefined,
    };
  }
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
  const [route, setRoute] = useState<Route>(() => { upgradeLegacyUrl(); return parseRoute(location.pathname, location.search); });
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(location.pathname, location.search));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    const here = location.pathname + location.search;
    if (path !== here) {
      // a changed query (the listening period) keeps your place; a new page starts at the top
      const samePage = path.split('?')[0] === location.pathname;
      if (replace) history.replaceState({ depth: depth() }, '', path);
      else history.pushState({ depth: depth() + 1 }, '', path);
      if (!samePage) scrollTo(0, 0);
    }
    const [nextPath, nextQuery = ''] = path.split('?');
    setRoute(parseRoute(nextPath, nextQuery ? `?${nextQuery}` : ''));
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
