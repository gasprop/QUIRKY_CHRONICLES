import { type CSSProperties, useState } from 'react';
import { SongCard } from '../components/SongCard';
import { SoundStage } from '../components/SoundStage';
import { CHARACTER_IMAGE } from '../config';
import { songArt } from '../lib/art';
import { fmt, titleCase } from '../lib/format';
import { inApp, songPath } from '../lib/router';
import type { Song } from '../lib/types';

/** Three moving pictures of what a song page does. */
const Apart = () => (
  <span className="pic pic-apart" aria-hidden="true">
    {['vocals', 'drums', 'bass', 'other'].map((stem) => (
      <span key={stem} className={`lane stem-${stem}`}>{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--i': i, '--h': `${25 + ((i * 37 + stem.length * 23) % 70)}%` } as CSSProperties} />)}</span>
    ))}
  </span>
);
const Sing = () => (
  <span className="pic pic-sing" aria-hidden="true">
    {['la la laaa', 'na na naaa', 'oh oh ohhh'].map((line, i) => <b key={line} style={{ '--i': i } as CSSProperties}>{line}</b>)}
  </span>
);
const Loop = () => (
  <span className="pic pic-loop" aria-hidden="true">
    <span className="ticks">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ height: `${20 + ((i * 53) % 65)}%` }} />)}</span>
    <span className="range"><em>A</em><em>B</em></span>
    <span className="head" />
  </span>
);

/**
 * Two printed tapes crossing the page in opposite directions: the titles (tap one to play it) over what you can do with them.
 * They are decoration for a screen reader and the keyboard; the same songs are listed properly further down.
 */
function Tapes({ songs, onOpen }: { songs: { s: Song; i: number }[]; onOpen: (slug: string) => void }) {
  const run = Array.from({ length: Math.max(1, Math.ceil(8 / songs.length)) }, () => songs).flat();
  const words = ['Pull it apart', 'Sing along', 'Loop it', 'Slow it down', 'Take the vocals out', 'Keep the drums'];
  return (
    <div className="tapes" aria-hidden="true">
      <div className="tape words">
        <div style={{ animationDuration: '46s' }}>
          {[0, 1].map((half) => <p key={half}>{[...words, ...words].map((w, k) => <span key={k}>{w}</span>)}</p>)}
        </div>
      </div>
      <div className="tape titles">
        <div style={{ animationDuration: `${run.length * 5}s` }}>
          {[0, 1].map((half) => (
            <p key={half}>
              {run.map(({ s, i }, k) => (
                <a key={k} href={songPath(s.slug)} tabIndex={-1} onClick={(e) => inApp(e, () => onOpen(s.slug))}>
                  <i style={{ '--art': songArt(s.slug, i).image } as CSSProperties} />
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

export function Home({ songs, onOpen, goLibrary }: { songs: Song[]; onOpen: (slug: string) => void; goLibrary: () => void }) {
  const [risen, setRisen] = useState(false); // animate only once the image is decoded, so it never pops in
  const latest = songs.map((s, i) => ({ s, i })).reverse();
  const top = latest[0];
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

          <section className="spotlight reveal" aria-label="Newest song" style={{ '--art': songArt(top.s.slug, top.i).image } as CSSProperties}>
            <div className="sleeve">
              <span className="platter"><span className="label" /></span>
              <span className="jacket" />
            </div>
            <div className="about">
              <p className="eyebrow">Now spinning</p>
              <h2>{top.s.title}</h2>
              <p className="by">{top.s.artist} · {fmt(top.s.durationMs / 1000)}</p>
              <p className="stem-chips">{top.s.stems.map((n) => <span key={n} className={`stem-${n}`}>{titleCase(n)}</span>)}</p>
              <a className="cta flat" href={songPath(top.s.slug)} onClick={(e) => inApp(e, () => onOpen(top.s.slug))}>Play it <span aria-hidden="true">▶</span></a>
            </div>
          </section>

          <section className="tiles" aria-label="What you can do">
            {([['Take it apart', Apart], ['Sing along', Sing], ['Loop the hard part', Loop]] as const).map(([name, Pic]) => (
              <a key={name} className="tile reveal" href={songPath(top.s.slug)} onClick={(e) => inApp(e, () => onOpen(top.s.slug))}>
                <Pic />
                <strong>{name}</strong>
              </a>
            ))}
          </section>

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
