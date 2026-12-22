import { useState } from 'react';
import { Cover } from '../components/Cover';
import { Icon } from '../components/Icon';
import { createPlaylist, deletePlaylist, playlists, updatePlaylist, useFavourites, type Playlist } from '../lib/prefs';
import { shuffled } from '../lib/queue';
import { inApp } from '../lib/router';
import type { Song } from '../lib/types';
import { openMenu } from '../lib/ui';

/** Favourites behave like a playlist that fills itself. */
const FAVOURITES = 'favourites';

function useLists(songs: Song[]): Playlist[] {
  const own = playlists.use();
  const liked = useFavourites();
  return [{ id: FAVOURITES, name: 'Favourites', slugs: songs.map((s) => s.slug).filter((s) => liked.has(s)) }, ...own];
}

const tracks = (list: Playlist, songs: Song[]) =>
  list.slugs.flatMap((slug) => { const index = songs.findIndex((s) => s.slug === slug); return index < 0 ? [] : [{ song: songs[index], index }]; });

export function Playlists({ songs, navigate }: { songs: Song[]; navigate: (path: string) => void }) {
  const lists = useLists(songs);
  const [name, setName] = useState('');
  return (
    <main className="page">
      <div className="page-head">
        <h1>Playlists</h1>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; const id = createPlaylist(name); setName(''); navigate(`/playlist/${id}`); }}>
          <input type="text" placeholder="New playlist name" aria-label="New playlist name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          <button className="btn" disabled={!name.trim()}>Create</button>
        </form>
      </div>
      <ul className="songs">
        {lists.map((l) => {
          const items = tracks(l, songs);
          const path = `/playlist/${l.id}`;
          return (
            <li key={l.id}>
              <a className="song" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
                <span className="art">
                  {items.length ? <Cover slug={items[0].song.slug} index={items[0].index} /> : <span className="cover empty"><Icon name="playlist" size={48} /></span>}
                </span>
                <strong>{l.name}</strong>
                <span className="muted small">{items.length} {items.length === 1 ? 'song' : 'songs'}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="muted small">Playlists are kept on this device. Add songs with the ⋯ button on any song.</p>
    </main>
  );
}

export function PlaylistPage({ id, songs, onPlay, navigate }: { id: string; songs: Song[]; onPlay: (slug: string, context: string[]) => void; navigate: (path: string) => void }) {
  const list = useLists(songs).find((l) => l.id === id);
  if (!list) {
    return (
      <main className="page notice">
        <h2>That playlist isn’t on this device</h2>
        <button className="btn" onClick={() => navigate('/playlists')}>Go to playlists</button>
      </main>
    );
  }
  const own = id !== FAVOURITES;
  const items = tracks(list, songs);
  const context = items.map((t) => t.song.slug);
  const move = (slug: string, by: -1 | 1) => updatePlaylist(id, (p) => {
    const next = [...p.slugs];
    const from = next.indexOf(slug), to = next.indexOf(context[context.indexOf(slug) + by]);
    if (from < 0 || to < 0) return p;
    [next[from], next[to]] = [next[to], next[from]];
    return { ...p, slugs: next };
  });
  return (
    <main className="page">
      <div className="page-head">
        <h1>{list.name}</h1>
        <div className="row">
          <button className="btn on" disabled={!items.length} onClick={() => onPlay(context[0], context)}><Icon name="play" size={16} />Play</button>
          <button className="btn" disabled={items.length < 2} onClick={() => { const mixed = shuffled(context); onPlay(mixed[0], mixed); }}><Icon name="shuffle" size={16} />Shuffled</button>
          {own && <button className="btn" onClick={() => { const name = prompt('Playlist name', list.name)?.trim(); if (name) updatePlaylist(id, (p) => ({ ...p, name: name.slice(0, 60) })); }}>Rename</button>}
          {own && <button className="btn" onClick={() => { if (confirm(`Delete “${list.name}”? The songs stay in the library.`)) { deletePlaylist(id); navigate('/playlists'); } }}>Delete</button>}
        </div>
      </div>
      {!items.length && <p className="muted">{own ? 'Empty so far. Open the library and use ⋯ on a song to add it here.' : 'No favourites yet. Tap the heart while a song is open.'}</p>}
      <ul className="rows tracks">
        {items.map(({ song, index }, i) => (
          <li key={song.slug}>
            <button className="track" onClick={() => onPlay(song.slug, context)}>
              <Cover slug={song.slug} index={index} />
              <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
            </button>
            {own && (
              <>
                <button className="icon" aria-label={`Move ${song.title} up`} disabled={!i} onClick={() => move(song.slug, -1)}>↑</button>
                <button className="icon" aria-label={`Move ${song.title} down`} disabled={i === items.length - 1} onClick={() => move(song.slug, 1)}>↓</button>
              </>
            )}
            <button className="icon" aria-label={`More for ${song.title}`} onClick={() => openMenu(song.slug)}><Icon name="more" /></button>
          </li>
        ))}
      </ul>
    </main>
  );
}
