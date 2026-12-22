import { useState } from 'react';
import { SongCard } from '../components/SongCard';
import { CHARACTER_IMAGE } from '../config';
import { inApp } from '../lib/router';
import type { Song } from '../lib/types';

export function Home({ songs, onOpen, goLibrary }: { songs: Song[]; onOpen: (slug: string) => void; goLibrary: () => void }) {
  const [risen, setRisen] = useState(false); // animate only once the image is decoded, so it never pops in
  return (
    <main className="home">
      <section className="hero">
        <img className="emblem" src="/emblem.svg" alt="" />
        <div className="tagline">
          <p className="eyebrow">Stems · Loops · Lyrics</p>
          <p>Pull any song apart and sing along.</p>
        </div>
        <h1 aria-label="Stem Vault"><span>STEM</span><span>VAULT</span></h1>
        <img className={`character ${risen ? 'in' : ''}`} src={CHARACTER_IMAGE} alt="Woman in red headphones holding a vinyl record"
          ref={(el) => { if (el && !risen) el.decode().catch(() => {}).then(() => requestAnimationFrame(() => setRisen(true))); }} />
        <a className="cta" href="/library" onClick={(e) => inApp(e, goLibrary)}>Open library <span aria-hidden="true">↗</span></a>
      </section>
      {songs.length > 0 && (
        <section className="page featured" aria-label="Latest songs">
          <div className="page-head">
            <h2>Latest in the vault</h2>
            <a className="btn" href="/library" onClick={(e) => inApp(e, goLibrary)}>See all {songs.length}</a>
          </div>
          <ul className="songs row-scroll">
            {songs.map((s, i) => ({ s, i })).reverse().slice(0, 6).map(({ s, i }) => (
              <li key={s.slug}><SongCard song={s} index={i} onOpen={onOpen} /></li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
