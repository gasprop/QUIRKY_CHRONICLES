import { useCallback, useEffect, useRef, useState } from 'react';
import { Player } from './components/Player';
import { TopNav } from './components/TopNav';
import { USE_MOCK } from './config';
import { fetchCatalog } from './lib/catalog';
import { songPath, useRoute } from './lib/router';
import type { Catalog, Song } from './lib/types';
import { Home } from './pages/Home';
import { Library } from './pages/Library';

type State =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | { status: 'ok'; catalog: Catalog };

export function App() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const { route, navigate, back } = useRoute();
  const slug = route.page === 'song' ? route.slug : null;
  const [lastSlug, setLastSlug] = useState(slug); // keeps playing while you browse other pages
  if (slug && slug !== lastSlug) setLastSlug(slug);
  const autoplay = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetchCatalog();
      setState((prev) => {
        if (res.status === 'missing') return { status: 'missing' };
        // keep the same object when nothing changed, so an open song is not reloaded
        if (prev.status === 'ok' && prev.catalog.updatedAt === res.catalog.updatedAt && prev.catalog.songs.length === res.catalog.songs.length) return prev;
        return res;
      });
    } catch (e) {
      // a failed background refresh must not replace a working library
      setState((prev) => (prev.status === 'ok' ? prev : { status: 'error', message: e instanceof Error ? e.message : String(e) }));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const songs = state.status === 'ok' ? state.catalog.songs : [];
  const empty = state.status === 'missing' || (state.status === 'ok' && !songs.length);

  // poll while the vault is still uploading
  useEffect(() => {
    if (!empty) return;
    const id = setInterval(() => void refresh(), 30000);
    return () => clearInterval(id);
  }, [empty, refresh]);

  const now = songs.find((s) => s.slug === (slug ?? lastSlug));
  const onSong = route.page === 'song' && !!now;

  // A new upload changes the catalog's date. The song being listened to must not restart because of that:
  // it keeps the version it was opened with unless its own entry changed.
  const pinned = useRef<{ key: string; song: Song; updatedAt: string } | null>(null);
  if (now && state.status === 'ok') {
    const key = JSON.stringify(now);
    if (pinned.current?.key !== key) pinned.current = { key, song: now, updatedAt: state.catalog.updatedAt };
  }
  const playing = now ? pinned.current : null;

  const title = onSong ? `${now.title} — ${now.artist}` : route.page === 'library' ? 'Library' : null;
  useEffect(() => { document.title = title ? `${title} · Stem Vault` : 'Stem Vault — Quirky Chronicles'; }, [title]);

  /** Opening from a list starts the song; returning to the one already loaded leaves it as it is. */
  const open = (next: string) => {
    if (next !== lastSlug) autoplay.current = true;
    navigate(songPath(next));
  };
  /** Switching songs inside the player replaces the history entry, so Back leaves the player. */
  const select = (next: string, play: boolean) => {
    autoplay.current = play;
    if (route.page === 'song') navigate(songPath(next), true); else setLastSlug(next);
  };

  // status of the catalog, for every page that needs it
  const gate =
    state.status === 'error' ? (
      <div className="notice" role="alert">
        <p>Couldn’t load the song list. {state.message}</p>
        <button className="btn" onClick={() => { setState({ status: 'loading' }); void refresh(); }}>Try again</button>
      </div>
    ) : empty ? (
      <div className="notice" role="status">
        <h2>No songs yet</h2>
        <p>The vault is empty or still uploading. This page checks again every 30 seconds.</p>
        <button className="btn" onClick={() => void refresh()}>Check now</button>
      </div>
    ) : null;

  const lost = (heading: string) => (
    <main className="page notice">
      <h2>{heading}</h2>
      <button className="btn" onClick={() => navigate('/library')}>Go to the library</button>
    </main>
  );

  let page = null;
  if (route.page === 'home') {
    page = <><Home songs={songs} onOpen={open} goLibrary={() => navigate('/library')} />{gate}</>;
  } else if (route.page === 'library') {
    page = gate ? <main className="page">{gate}</main>
      : state.status === 'loading' ? (
        <main className="page library" aria-busy="true">
          <div className="page-head"><h1>Library</h1></div>
          <ul className="songs">{[0, 1, 2, 3].map((i) => <li key={i}><div className="bone square" /></li>)}</ul>
        </main>
      ) : <Library songs={songs} onOpen={open} />;
  } else if (route.page === 'song') {
    // while the catalog loads show the player's outline, never the home page
    page = gate ? <main className="page">{gate}</main>
      : state.status === 'loading' ? (
        <main className="skeleton" aria-busy="true" aria-label="Loading song"><div className="bone line" /><div className="bone stage-bone" /><div className="bone bar-bone" /></main>
      ) : now ? null : lost('That song isn’t in the vault');
  } else {
    page = lost('Page not found');
  }

  return (
    <div className={`app ${!onSong && now ? 'has-mini' : ''}`}>
      {USE_MOCK && <span className="badge warn floating">MOCK DATA</span>}
      <TopNav route={route} nowSlug={now?.slug ?? null} navigate={navigate} />
      {playing && state.status === 'ok' && (
        <Player
          key={playing.key} song={playing.song} songs={songs} updatedAt={playing.updatedAt}
          minimized={!onSong} autoplay={autoplay}
          onSelect={select} onBack={back} onExpand={() => navigate(songPath(playing.song.slug))}
        />
      )}
      {page}
    </div>
  );
}
