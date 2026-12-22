import { useCallback, useEffect, useState } from 'react';
import { CHARACTER_IMAGE, USE_MOCK } from './config';
import { fetchCatalog } from './lib/catalog';
import type { Catalog } from './lib/types';
import { fmt, titleCase } from './lib/format';
import { Player } from './components/Player';

type State =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | { status: 'ok'; catalog: Catalog };

const slugFromUrl = () => new URLSearchParams(location.search).get('song');

export function App() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [slug, setSlug] = useState(slugFromUrl);
  const [query, setQuery] = useState('');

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
    const onPop = () => setSlug(slugFromUrl());
    addEventListener('popstate', onPop);
    return () => { document.removeEventListener('visibilitychange', onVisible); removeEventListener('popstate', onPop); };
  }, [refresh]);

  const songs = state.status === 'ok' ? state.catalog.songs : [];
  const empty = state.status === 'missing' || (state.status === 'ok' && !songs.length);

  // poll while the vault is still uploading
  useEffect(() => {
    if (!empty) return;
    const id = setInterval(() => void refresh(), 30000);
    return () => clearInterval(id);
  }, [empty, refresh]);

  const open = (next: string | null) => {
    const url = new URL(location.href);
    if (next) url.searchParams.set('song', next); else url.searchParams.delete('song');
    history.pushState(null, '', url);
    setSlug(next);
    scrollTo(0, 0);
  };

  const song = songs.find((s) => s.slug === slug);
  const q = query.trim().toLowerCase();
  const shown = songs.filter((s) => `${s.title} ${s.artist}`.toLowerCase().includes(q));

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => open(null)}>
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <span>Stem Vault<small>Quirky Chronicles</small></span>
        </button>
        {USE_MOCK && <span className="badge warn">MOCK DATA</span>}
        {song && <button className="btn" onClick={() => open(null)}>← Library</button>}
      </header>

      {song && state.status === 'ok' ? (
        <Player key={`${song.slug}:${state.catalog.updatedAt}`} song={song} updatedAt={state.catalog.updatedAt} />
      ) : (
        <main className="home">
          <section className="hero">
            <div className="stage">
              <div className="halo" />
              <div className="eq" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 9) * -0.17}s` }} />)}</div>
              <img className="character" src={CHARACTER_IMAGE} alt="Stem Vault mascot" />
            </div>
            <h1>Pull the song apart.</h1>
            <p>Solo the vocals, mute the drums, loop the hard bit and sing along.</p>
          </section>

          {state.status === 'loading' && <p className="notice" role="status">Opening the vault…</p>}
          {state.status === 'error' && (
            <div className="notice" role="alert">
              <p>Couldn’t load the song list. {state.message}</p>
              <button className="btn" onClick={() => { setState({ status: 'loading' }); void refresh(); }}>Try again</button>
            </div>
          )}
          {empty && (
            <div className="notice" role="status">
              <h2>No songs yet</h2>
              <p>The vault is empty or still uploading. This page checks again every 30 seconds.</p>
              <button className="btn" onClick={() => void refresh()}>Check now</button>
            </div>
          )}
          {songs.length > 0 && (
            <section aria-label="Song library" className="library">
              <div className="library-head">
                <h2>Library <span className="muted">{songs.length}</span></h2>
                <input type="search" placeholder="Search title or artist" aria-label="Search songs" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              {slug && !song && <p className="notice">That song isn’t in the vault (yet).</p>}
              <ul className="songs">
                {shown.map((s) => (
                  <li key={s.slug}>
                    <button className="song" onClick={() => open(s.slug)}>
                      <span className="disc" aria-hidden="true">▶</span>
                      <span className="meta">
                        <strong>{s.title}</strong>
                        <span className="muted">{s.artist}</span>
                        <span className="chips">
                          {s.stems.map((n) => <span key={n} className={`chip stem-${n}`}>{titleCase(n)}</span>)}
                          {s.hasVideo && <span className="chip">Video</span>}
                        </span>
                      </span>
                      <span className="muted">{fmt(s.durationMs / 1000)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!shown.length && <p className="notice">Nothing matches “{query}”.</p>}
            </section>
          )}
        </main>
      )}
    </div>
  );
}
