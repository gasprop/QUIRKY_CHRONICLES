import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { FeatureCards } from '../components/FeatureCards';
import { SongCard } from '../components/SongCard';
import { SoundStage } from '../components/SoundStage';
import { CHARACTER_IMAGE } from '../config';
import { songArt } from '../lib/art';
import { fmt, titleCase } from '../lib/format';
import { lastHeard } from '../lib/prefs';
import { inApp, songPath } from '../lib/router';
import type { Song } from '../lib/types';

/**
 * A printed tape of titles crossing the page (tap one to play it).
 * It is decoration for a screen reader and the keyboard; the same songs are listed properly further down.
 */
function Tapes({ songs, onOpen }: { songs: { s: Song; i: number }[]; onOpen: (slug: string) => void }) {
  const run = Array.from({ length: Math.max(1, Math.ceil(8 / songs.length)) }, () => songs).flat();
  const still = useRef<HTMLDivElement>(null);
  useEffect(() => { // no work while it is out of sight
    const seen = new IntersectionObserver(([e]) => { e.target.toggleAttribute('data-off', !e.isIntersecting); });
    seen.observe(still.current!);
    return () => seen.disconnect();
  }, []);
  return (
    <div className="tapes" ref={still} aria-hidden="true">
      <div className="tape titles">
        <div style={{ animationDuration: `${run.length * 5}s` }}>
          {[0, 1].map((half) => (
            <p key={half}>
              {run.map(({ s, i }, k) => (
                <a key={k} href={songPath(s.slug)} tabIndex={-1} onClick={(e) => inApp(e, () => onOpen(s.slug))}>
                  <i style={{ '--art': songArt(s.slug, i).flat } as CSSProperties} />
                  <b>{s.title}</b>
                  <small>{s.artist}</small>
                </a>
              ))}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Home({ songs, loaded, onOpen, goLibrary }: { songs: Song[]; loaded: string | null; onOpen: (slug: string) => void; goLibrary: () => void }) {
  const heard = lastHeard.use();
  const [risen, setRisen] = useState(false); // animate only once the image is decoded, so it never pops in
  const latest = songs.map((s, i) => ({ s, i })).reverse();
  // the record shows what is playing, else what was heard last, else the newest song
  const spun = latest.find(({ s }) => s.slug === heard);
  const top = spun ?? latest[0];
  const minutes = Math.round(songs.reduce((sum, s) => sum + s.durationMs, 0) / 60000);
  const numbers: [number, string][] = [
    [songs.length, 'songs'],
    [minutes, 'minutes of music'],
    [songs.reduce((sum, s) => sum + s.stems.length, 0), 'stem tracks'],
    [songs.filter((s) => s.hasVideo).length, 'videos'],
  ];
  return (
    <main className="home">
      <section className="hero">
        <SoundStage />
        <div className="tagline">
          <p className="eyebrow">Stems · Loops · Lyrics</p>
          <p>Pull any song apart and sing along.</p>
        </div>
        <h1 aria-label="Stem Vault"><span>STEM</span><span>VAULT</span></h1>
        <img className={`character ${risen ? 'in' : ''}`} src={CHARACTER_IMAGE} alt="Woman in red headphones holding a vinyl record"
          ref={(el) => { if (el && !risen) el.decode().catch(() => {}).then(() => requestAnimationFrame(() => setRisen(true))); }} />
        <a className="cta" href="/library" onClick={(e) => inApp(e, goLibrary)}>Open library <span aria-hidden="true">↗</span></a>
      </section>
      {top && (
        <>
          <Tapes songs={latest} onOpen={onOpen} />

          <section className="spotlight reveal" aria-label="On the turntable" style={{ '--art': songArt(top.s.slug, top.i).image } as CSSProperties}>
            <div className="sleeve">
              <span className="platter"><span className="label" /></span>
              <span className="jacket" />
            </div>
            <div className="about">
              <p className="eyebrow"><span className="when-playing">Now spinning</span><span className="when-still">{spun ? 'Last played' : 'Just added'}</span></p>
              <h2>{top.s.title}</h2>
              <p className="by">{top.s.artist} · {fmt(top.s.durationMs / 1000)}</p>
              <p className="stem-chips">{top.s.stems.map((n) => <span key={n} className={`stem-${n}`}>{titleCase(n)}</span>)}</p>
              <a className="cta flat" href={songPath(top.s.slug)} onClick={(e) => inApp(e, () => onOpen(top.s.slug))}>{loaded === top.s.slug ? 'Open player' : 'Play it'} <span aria-hidden="true">▶</span></a>
            </div>
          </section>

          <FeatureCards slug={top.s.slug} onOpen={onOpen} />

          <section className="page featured reveal" aria-label="Latest songs">
            <div className="page-head">
              <h2>Latest in the vault</h2>
              <a className="btn" href="/library" onClick={(e) => inApp(e, goLibrary)}>See all {songs.length}</a>
            </div>
            <ul className="songs row-scroll">
              {latest.slice(0, 6).map(({ s, i }) => (
                <li key={s.slug}><SongCard song={s} index={i} onOpen={onOpen} /></li>
              ))}
            </ul>
          </section>

          <section className="numbers reveal" aria-label="In the vault">
            <dl>
              {numbers.filter(([n]) => n > 0).map(([n, label]) => (
                <div key={label}><dt>{label}</dt><dd>{n}</dd></div>
              ))}
            </dl>
            <a className="cta flat" href="/library" onClick={(e) => inApp(e, goLibrary)}>Open library <span aria-hidden="true">↗</span></a>
          </section>
        </>
      )}
    </main>
  );
}
