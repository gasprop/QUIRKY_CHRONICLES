import { useEffect, useRef, useState } from 'react';
import { SongCard } from '../components/SongCard';
import { useFavourites } from '../lib/prefs';
import type { Song } from '../lib/types';

const FILTERS = { all: 'All', fav: 'Favourites', video: 'With video', audio: 'Audio only' } as const;
const SORTS = { new: 'Newest', az: 'Title A–Z', artist: 'Artist A–Z', short: 'Shortest' } as const;

export interface LibraryView { query: string; filter: keyof typeof FILTERS; sort: keyof typeof SORTS }

// kept outside the component so "back" returns to the same search
let remembered: LibraryView = { query: '', filter: 'all', sort: 'new' };

export function Library({ songs, onOpen }: { songs: Song[]; onOpen: (slug: string) => void }) {
  const [view, setView] = useState(remembered);
  const favourites = useFavourites();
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
  const update = (patch: Partial<LibraryView>) => { remembered = { ...view, ...patch }; setView(remembered); };

  const words = view.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = songs
    .map((song, index) => ({ song, index }))
    .filter(({ song }) => view.filter === 'all' || (view.filter === 'fav' ? favourites.has(song.slug) : (view.filter === 'video') === song.hasVideo))
    .filter(({ song }) => words.every((w) => `${song.title} ${song.artist}`.toLowerCase().includes(w)))
    .sort((a, b) =>
      view.sort === 'az' ? a.song.title.localeCompare(b.song.title)
        : view.sort === 'artist' ? a.song.artist.localeCompare(b.song.artist)
          : view.sort === 'short' ? a.song.durationMs - b.song.durationMs
            : b.index - a.index);

  return (
    <main className="page library">
      <div className="page-head">
        <h1>Library</h1>
        <input ref={search} type="search" placeholder="Search title or artist" aria-label="Search songs" value={view.query} onChange={(e) => update({ query: e.target.value })} />
      </div>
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
      <p className="muted small" role="status">{shown.length} of {songs.length} songs</p>
      <ul className="songs">
        {shown.map(({ song, index }) => <li key={song.slug}><SongCard song={song} index={index} onOpen={onOpen} /></li>)}
      </ul>
      {!shown.length && (
        <div className="notice">
          <p>{view.filter === 'fav' && !favourites.size ? 'No favourites yet. Tap the heart while a song is open.' : 'Nothing matches that.'}</p>
          <button className="btn" onClick={() => update({ query: '', filter: 'all' })}>Clear search and filters</button>
        </div>
      )}
    </main>
  );
}
