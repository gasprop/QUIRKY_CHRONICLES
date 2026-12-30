import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Cover } from '../components/Cover';
import { SongCard } from '../components/SongCard';
import { loadLyrics } from '../lib/catalog';
import { credit, fmt } from '../lib/format';
import { useDownloads, useFavourites } from '../lib/prefs';
import { plain, searchLyrics, type Hit } from '../lib/search';
import type { Song } from '../lib/types';

const FILTERS = { all: 'All', fav: 'Favourites', video: 'With video', audio: 'Audio only', saved: 'Downloaded' } as const;
const SORTS = { new: 'Newest', az: 'Title A–Z', artist: 'Artist A–Z', short: 'Shortest' } as const;

export interface LibraryView { by: 'songs' | 'lyrics'; query: string; filter: keyof typeof FILTERS; sort: keyof typeof SORTS }

// kept outside the component so "back" returns to the same search
let remembered: LibraryView = { by: 'songs', query: '', filter: 'all', sort: 'new' };

interface Props {
  songs: Song[];
  /** the catalogue's date is no longer needed: each song carries its own version */
  onOpen: (slug: string, context: string[]) => void;
  onOpenAt: (slug: string, at: number, context: string[]) => void;
}

/** Lines sung in any song that contain the words typed. */
function LyricResults({ songs, query, onOpenAt }: Omit<Props, 'onOpen'> & { query: string }) {
  const [found, setFound] = useState<{ query: string; done: number; hits: { song: Song; index: number; lines: Hit[] }[] }>({ query: '', done: 0, hits: [] });
  useEffect(() => {
    if (plain(query).length < 2) return;
    let alive = true;
    const hits: { song: Song; index: number; lines: Hit[] }[] = [];
    let done = 0, next = 0;
    const timer = setTimeout(() => {
      const worker = async () => {
        while (alive && next < songs.length) {
          const index = next++;
          const lines = searchLyrics(await loadLyrics(songs[index]), query);
          if (lines.length) hits.push({ song: songs[index], index, lines });
          done++;
          if (alive) setFound({ query, done, hits: [...hits].sort((a, b) => b.index - a.index) });
        }
      };
      for (let i = 0; i < 4; i++) void worker();
    }, 200);
    return () => { alive = false; clearTimeout(timer); };
  }, [songs, query]);

  if (plain(query).length < 2) return <p className="muted">Type a few words you remember from a song. Tap a result to hear it from that line.</p>;
  const current = found.query === query;
  const searching = !current || found.done < songs.length;
  const context = found.hits.map((h) => h.song.slug);
  return (
    <>
      <p className="muted small" role="status">{searching ? 'Searching the words…' : `Found in ${found.hits.length} of ${songs.length} songs`}</p>
      <ul className="hits">
        {current && found.hits.map(({ song, index, lines }) => (
          <li key={song.slug} data-slug={song.slug}>
            <Cover slug={song.slug} index={index} stem={song.stem} />
            <div>
              <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
              {lines.map((l) => (
                <button key={l.startMs} onClick={() => onOpenAt(song.slug, l.startMs / 1000, context)}>
                  <span>{l.text}</span><small>{fmt(l.startMs / 1000)}</small>
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

const PAGE = 72;
type Place = {slug:string; top:number; visible:number; offset?:number};
let returnTo:Place|undefined;

export function Library({ songs, onOpen, onOpenAt }: Props) {
  const [view, setView] = useState(remembered);
  const [place] = useState(returnTo);
  const [visible, setVisible] = useState(place?.visible ?? PAGE);
  const root = useRef<HTMLElement>(null);
  function remember(slug:string) {
    const row=root.current?.querySelector('[data-slug="'+CSS.escape(slug)+'"]');
    returnTo={slug,top:window.scrollY,visible,offset:row?.getBoundingClientRect().top};
  }
  useLayoutEffect(()=>{
    if(!place)return;
    returnTo=undefined;
    let timer:number|undefined;
    let observer:MutationObserver|undefined;
    const restore=()=>{
      const row=root.current?.querySelector('[data-slug="'+CSS.escape(place.slug)+'"]');
      if(!row)return false;
      window.scrollTo(0,place.top);
      if(place.offset!=null)window.scrollBy(0,row.getBoundingClientRect().top-place.offset);
      row.classList.add('return-song');
      timer=window.setTimeout(()=>row.classList.remove('return-song'),1800);
      return true;
    };
    if(!restore() && root.current && remembered.by==='lyrics'){
      // Lyric hits arrive asynchronously. Stop waiting if the user moves on.
      observer=new MutationObserver(()=>{if(restore())observer?.disconnect()});
      observer.observe(root.current,{childList:true,subtree:true});
    }
    const cancel=()=>observer?.disconnect();
    window.addEventListener('wheel',cancel,{once:true});
    window.addEventListener('input',cancel,{once:true});
    return ()=>{
      clearTimeout(timer);
      cancel();
      window.removeEventListener('wheel',cancel);
      window.removeEventListener('input',cancel);
    };
  },[place]);
  const sentinel = useRef<HTMLDivElement>(null);
  const favourites = useFavourites();
  const downloaded = useDownloads();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const slash = (e: KeyboardEvent) => {
      if (e.key !== '/' || (e.target as HTMLElement).closest('input, select, textarea')) return;
      e.preventDefault();
      search.current?.focus();
    };
    addEventListener('keydown', slash);
    return () => removeEventListener('keydown', slash);
  }, []);
  const update = (patch: Partial<LibraryView>) => { setVisible(PAGE); remembered = { ...view, ...patch }; setView(remembered); };

  const words = view.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = songs
    .map((song, index) => ({ song, index }))
    .filter(({ song }) => view.filter === 'all' || (view.filter === 'fav' ? favourites.has(song.slug) : view.filter === 'saved' ? !!downloaded[song.slug] : (view.filter === 'video') === song.hasVideo))
    .filter(({ song }) => words.every((w) => `${song.title} ${credit(song)}`.toLowerCase().includes(w)))
    .sort((a, b) =>
      view.sort === 'az' ? a.song.title.localeCompare(b.song.title)
        : view.sort === 'artist' ? a.song.artist.localeCompare(b.song.artist)
          : view.sort === 'short' ? a.song.durationMs - b.song.durationMs
            : b.index - a.index);

  // more songs join the page only as the reader scrolls towards them, so a library of
  // thousands never builds thousands of cards (and covers) up front
  useEffect(() => {
    const el = sentinel.current;
    if (!el || visible >= shown.length) return;
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVisible((v) => v + PAGE); }, { rootMargin: '900px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [visible, shown.length]);

  return (
    <main className="page library" ref={root}>
      <div className="page-head">
        <h1>Library</h1>
        <div className="search">
          <div role="group" aria-label="Search in">
            {(['songs', 'lyrics'] as const).map((by) => (
              <button key={by} className={view.by === by ? 'on' : ''} aria-pressed={view.by === by} onClick={() => { update({ by }); search.current?.focus(); }}>{by === 'songs' ? 'Songs' : 'Lyrics'}</button>
            ))}
          </div>
          <input ref={search} type="search" onKeyDown={e=>{if(e.key==='Escape')update({query:''})}} placeholder={view.by === 'songs' ? 'Search title or artist' : 'Search the words of songs'}
            aria-label={view.by === 'songs' ? 'Search songs' : 'Search lyrics'} value={view.query} onChange={(e) => update({ query: e.target.value })} />
        </div>
      </div>
      {view.by === 'lyrics' ? <LyricResults songs={songs} query={view.query} onOpenAt={(slug,at,context)=>{remember(slug);onOpenAt(slug,at,context)}} /> : (
        <>
          <div className="filters">
            <div role="group" aria-label="Filter">
              {(Object.keys(FILTERS) as LibraryView['filter'][]).map((f) => (
                <button key={f} className={`btn ${view.filter === f ? 'on' : ''}`} aria-pressed={view.filter === f} onClick={() => update({ filter: f })}>{FILTERS[f]}</button>
              ))}
            </div>
            <label>
              <span className="sr">Sort by</span>
              <select value={view.sort} onChange={(e) => update({ sort: e.target.value as LibraryView['sort'] })}>
                {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <p className="muted small" role="status">{shown.length} of {songs.length} songs{visible < shown.length ? ` · showing ${visible}` : ''}</p>
          <ul className="songs">
            {shown.slice(0, visible).map(({ song, index }) => <li key={song.slug} data-slug={song.slug}><SongCard song={song} index={index} onOpen={slug => {remember(slug); onOpen(slug, shown.map(x=>x.song.slug))}} /></li>)}
          </ul>
          {visible < shown.length && <div ref={sentinel} aria-hidden="true" />}
          {!shown.length && (
            <div className="notice">
              <p>{view.filter === 'fav' && !favourites.size ? 'No favourites yet. Tap the heart while a song is open.'
                : view.filter === 'saved' && !Object.keys(downloaded).length ? 'Nothing downloaded yet. Use ⋯ on a song, then “Save for offline”.' : 'Nothing matches that.'}</p>
              <button className="btn" onClick={() => update({ query: '', filter: 'all' })}>Clear filters</button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
