import type {Engine} from './audio/engine';
import {useListening} from './components/Listening';
import { usePageMotion } from './components/motion';
import {SiteTools} from './components/SiteTools';
import { useMemo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Player } from './components/Player';
import { SongMenu } from './components/SongMenu';
import { Footer } from './components/Footer';
import { TopNav } from './components/TopNav';
import { unlockAudio } from './audio/context';
import { stopDownloads } from './audio/downloads';
import { USE_MOCK } from './config';
import { loadAllStyles, STYLES } from './lib/art';
import { cachedCatalog, fetchCatalog } from './lib/catalog';
import { useMe } from './lib/account';
import {seoFor,useSeo} from './lib/seo';
import { session } from './lib/prefs';
import { arrived, setContext, type PeekSelection } from './lib/queue';
import { songPath, useRoute } from './lib/router';

import { toastText } from './lib/ui';
import type { Catalog, Song } from './lib/types';
import { Home } from './pages/Home';
import { Apps, AppSheet } from './pages/Apps';
import { AboutPage } from './pages/About';
import { FaqPage, HelpPage } from './pages/Help';
import { ArtPage } from './pages/ArtPage';
import { Library } from './pages/Library';
import { Playlists, PlaylistPage } from './pages/Playlists';
import { DiscoverPage, UserPage } from './pages/Users';
import { FeedPage } from './pages/Feed';
import { LoginPage, SharedPlaylistPage } from './pages/Shared';
import { AuthSheetHost, MoveOfferHost } from './components/AccountSheets';
import { Lost } from './components/Lost';

type State =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | { status: 'ok'; catalog: Catalog };

export function App() {
  const viewer = useMe()?.username ?? '';

  const [state, setState] = useState<State>({ status: 'loading' });
  const { route, navigate, back } = useRoute();
  usePageMotion(route.page);
  const slug = route.page === 'song' ? route.slug : null;
  const [lastSlug, setLastSlug] = useState(() => slug ?? session.get()?.slug ?? null);
  if (slug && slug !== lastSlug) setLastSlug(slug);
  const autoplay = useRef(false);
  const handover=useRef<{slug:string;engine:Engine}|null>(null);
  const [jump, setJump] = useState<{ slug: string; at: number } | null>(null);
  const onJumped = useCallback(() => setJump(null), []);
  const toastView = toastText.use();

  const refresh = useCallback(async () => {
    try {
      const res = await fetchCatalog();
      // covers past the first set of designs need the rest before they are drawn
      if (res.status === 'ok' && res.catalog.songs.length > STYLES.length) await loadAllStyles().catch(() => {});
      setState((prev) => {
        if (res.status === 'missing') return { status: 'missing' };
        // keep the same object when nothing changed, so an open song is not reloaded
        if (prev.status === 'ok' && prev.catalog.updatedAt === res.catalog.updatedAt && JSON.stringify(prev.catalog.songs) === JSON.stringify(res.catalog.songs)) return prev;
        return res;
      });
    } catch (e) {
      // a failed background refresh must not replace a working library
      setState((prev) => (prev.status === 'ok' ? prev : { status: 'error', message: e instanceof Error ? e.message : String(e) }));
    }
  }, []);

  useEffect(() => {
    const cached = cachedCatalog();
    if (cached) {
      const show = () => setState(prev => prev.status === 'loading' ? { status: 'ok', catalog: cached } : prev);
      if (cached.songs.length > STYLES.length) void loadAllStyles().then(show).catch(() => {});
      else show();
    }

    void refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('online',onVisible);document.addEventListener('visibilitychange', onVisible);
    return () => { window.removeEventListener('online',onVisible);document.removeEventListener('visibilitychange', onVisible); };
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

  const listening = useListening(onSong);

  // A new upload changes the catalog's date. The song being listened to must not restart because of that:
  // it keeps the version it was opened with unless its own entry changed.
  const pinned = useRef<{ key: string; song: Song } | null>(null);
  if (now && state.status === 'ok') {
    const key = JSON.stringify([now.slug,now.paths.mp3,now.paths.wav,now.paths.video,Object.entries(now.paths.stems).sort()]);
    if (pinned.current?.key !== key) pinned.current = { key, song: now };
  }
  const playing = now ? pinned.current : null;

  const pendingPreview = useRef<PeekSelection|null>(null);
  const playingSlug = playing?.song.slug;
  useEffect(() => {
    if (!playingSlug) return;
    const preview=pendingPreview.current;
    pendingPreview.current=null;
    arrived(playingSlug,preview??undefined);
    if (session.get()?.slug !== playingSlug) session.set({ slug: playingSlug, pos: 0 });
  }, [playingSlug]);

  /** Put the player away. */
  const close = () => {
    pendingPreview.current=null;
    stopDownloads();
    session.set(null);
    setLastSlug(null);
    if (navigator.mediaSession) navigator.mediaSession.metadata = null;
  };

  /** Opening from a list starts the song; returning to the one already loaded leaves it as it is. */
  const open = (next: string, context?: string[],source?:string,id?:string) => {
    pendingPreview.current=null;
    unlockAudio();
    setContext(context ?? songs.map(s=>s.slug),next,source,id);
    if (next !== lastSlug) autoplay.current = true;
    navigate(songPath(next));
  };
  const seo = useMemo(() => seoFor(route, songs), [route, songs]);
  useSeo(seo);
  /** From a lyric search result: open the song at that line. */
  const openAt = (next: string, at: number, context: string[]) => { setJump({ slug: next, at }); open(next, context); };
  /** Switching songs inside the player replaces the history entry, so Back leaves the player. */
  const select = useCallback((next: string, play: boolean, preview?:PeekSelection) => {
    pendingPreview.current=preview??null;
    autoplay.current = play;
    if (route.page === 'song') navigate(songPath(next), true); else setLastSlug(next);
  }, [route.page, navigate]);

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

  const lost = (note?: string) => <Lost note={note} navigate={navigate} />;

  const listed = (content: ReactNode) => (gate ? <main className="page">{gate}</main>
    : state.status === 'loading' ? (
      <main className="page library" aria-busy="true">
        <ul className="songs">{[0, 1, 2, 3].map((i) => <li key={i}><div className="bone square" /></li>)}</ul>
      </main>
    ) : content);

  let page = null;
  if (route.page === 'home') {
    page = <><Home songs={songs} loaded={now?.slug ?? null} onOpen={open} onLoad={(next) => { pendingPreview.current=null; setContext(songs.map(s=>s.slug),next); autoplay.current = true; setLastSlug(next); }} goLibrary={() => navigate('/library')} navigate={navigate} />{gate}</>;
  } else if (route.page === 'library') {
    page = listed(<Library songs={songs} onOpen={open} onOpenAt={openAt} />);
  } else if (route.page === 'playlists') {
    page = listed(<Playlists songs={songs} navigate={navigate} />);
  } else if (route.page === 'playlist') {
    page = listed(<PlaylistPage id={route.id} songs={songs} onPlay={open} current={now?.slug ?? null} navigate={navigate} />);
  } else if (route.page === 'art') {
    page = listed(<ArtPage songs={songs} />);
  } else if (route.page === 'apps') {
    // the apps page needs no catalogue: it must stand up even if the vault is unreachable
    page = <Apps navigate={navigate} />;
  } else if (route.page === 'app') {
    page = <AppSheet id={route.id} navigate={navigate} />;
  } else if (route.page === 'about') {
    page = <AboutPage navigate={navigate} />;
  } else if (route.page === 'help') {
    page = <HelpPage navigate={navigate} />;
  } else if (route.page === 'faq') {
    page = <FaqPage navigate={navigate} />;
  } else if (route.page === 'login') {
    page = <LoginPage navigate={navigate} />;
  } else if (route.page === 'discover') {
    page = listed(<DiscoverPage key={viewer} tab={route.tab} range={route.range} artist={route.artist} songs={songs} navigate={navigate} onPlay={open} />);
  } else if (route.page === 'feed') {
    page = listed(<FeedPage key={viewer} songs={songs} navigate={navigate} onPlay={open} />);
  } else if (route.page === 'user') {
    page = listed(<UserPage key={viewer+'/'+route.username} username={route.username} songs={songs} navigate={navigate} onPlay={open} />);
  } else if (route.page === 'shared') {
    page = listed(<SharedPlaylistPage id={route.id} songs={songs} onPlay={open} current={now?.slug ?? null} navigate={navigate} />);
  } else if (route.page === 'song') {
    // while the catalog loads show the player's outline, never the home page
    page = gate ? <main className="page">{gate}</main>
      : state.status === 'loading' ? (
        <main className="skeleton" aria-busy="true" aria-label="Loading song"><div className="bone line" /><div className="bone stage-bone" /><div className="bone bar-bone" /></main>
      ) : now ? null : lost('That song isn’t in the vault.');
  } else {
    page = lost();
  }

  return (
    <div className={`app ${!onSong && now ? 'has-mini' : ''}`}>
      {USE_MOCK && <span className="badge warn floating">MOCK DATA</span>}
      <TopNav route={route} nowSlug={now?.slug ?? null} navigate={navigate} />
      {playing && state.status === 'ok' && (
        <Player
          trackKey={playing.key} handover={handover} {...listening} song={playing.song} songs={songs}
          minimized={!onSong} autoplay={autoplay} jump={jump} onJumped={onJumped}
          onSelect={select} onClose={close} onBack={back} onExpand={() => navigate(songPath(playing.song.slug))}
          navigate={navigate}
        />
      )}
      {page}
      {!onSong && <Footer navigate={navigate} />}
      <SiteTools songs={songs} open={open}/>
      <AuthSheetHost />
      <MoveOfferHost />
      {state.status === 'ok' && <SongMenu songs={songs} />}
      {toastView && (
        <div className="toast global" role="status">
          <span>{toastView.text}</span>
          {toastView.onAction && (
            <button className="toast-action" onClick={() => { toastView.onAction?.(); toastText.set(null); }}>{toastView.actionLabel}</button>
          )}
        </div>
      )}
    </div>
  );
}
