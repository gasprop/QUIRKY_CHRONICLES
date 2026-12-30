import {useState} from 'react';
import { ArtistFace } from '../components/ArtistFace';
import { Cover } from '../components/Cover';
import { Icon } from '../components/Icon';
import { artistSlug, creditNames } from '../lib/artists';
import { discoverPath, inApp } from '../lib/router';
import type { Song } from '../lib/types';

/** Artists are read off the catalog — no separate list to keep in sync. */
export function artistsOf(songs: Song[]): { name: string; slug: string; songs: Song[] }[] {
  const bySlug = new Map<string, { name: string; slug: string; songs: Song[] }>();
  for (const song of songs) {
    for (const name of creditNames(song.artist)) {
      const slug = artistSlug(name);
      if (!slug) continue;
      const row = bySlug.get(slug) ?? { name, slug, songs: [] };
      row.songs.push(song);
      bySlug.set(slug, row);
    }
  }
  return [...bySlug.values()].sort((a, b) => b.songs.length - a.songs.length || a.name.localeCompare(b.name));
}

/**
 * The faces, as a grid. Choosing one narrows the view to that singer's songs;
 * the choice lives in the address, so it can be linked and stepped back through.
 */
export function ArtistsSection({ songs, artist, navigate, onPlay }: {
  songs: Song[]; artist?: string; navigate: (path: string) => void;
  onPlay: (slug: string, context: string[]) => void;
}) {
  const [query,setQuery]=useState(''),[sort,setSort]=useState('count');
  const artists = artistsOf(songs);
  const matches=artists.filter(a=>a.name.toLowerCase().includes(query.trim().toLowerCase()));
  if(sort==='name')matches.sort((a,b)=>a.name.localeCompare(b.name));
  const chosen = artist ? artists.find((a) => a.slug === artist) : undefined;

  if (chosen) {
    const slugs = chosen.songs.map((s) => s.slug);
    return (
      <>
        <div className="artist-hero">
          <ArtistFace name={chosen.name} size={130} />
          <div>
            <h2>{chosen.name}</h2>
            <p className="muted small">{chosen.songs.length} {chosen.songs.length === 1 ? 'song' : 'songs'} in the vault</p>
            <button type="button" className="btn ghost" onClick={() => navigate(discoverPath('artists'))}>
              <Icon name="back" size={15} />All artists
            </button>
          </div>
        </div>
        <ul className="rows">
          {chosen.songs.map((song) => (
            <li key={song.slug}>
              <button type="button" className="track" onClick={() => onPlay(song.slug, slugs)}>
                <Cover slug={song.slug} index={songs.indexOf(song)} stem={song.stem} />
                <span className="who"><strong>{song.title}</strong><small>{song.artist}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <><div className="artist-tools">
      <input type="search" aria-label="Search artists" placeholder="Search artists" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Sort artists" value={sort} onChange={e=>setSort(e.target.value)}><option value="count">Most songs</option><option value="name">Name A–Z</option></select>
    </div>
    {!matches.length&&<p>No matching artists</p>}
    <ul className="artist-grid">
      {matches.map((a) => {
        const path = discoverPath('artists', { artist: a.slug });
        return (
          <li key={a.slug}>
            <a className="artist-card" href={path} onClick={(e) => inApp(e, () => navigate(path))}>
              <ArtistFace name={a.name} size={115} />
              <strong>{a.name}</strong>
              <small className="muted">{a.songs.length} {a.songs.length === 1 ? 'song' : 'songs'}</small>
            </a>
          </li>
        );
      })}
    </ul></>
  );
}
