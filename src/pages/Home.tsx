import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { FeatureCards } from '../components/FeatureCards';
import { SongCard } from '../components/SongCard';
import { SoundStage } from '../components/SoundStage';
import { Finale } from '../components/Finale';
import { SpinStage } from '../components/SpinStage';
import { CHARACTER_IMAGE } from '../config';
import { songArt } from '../lib/art';
import { lastHeard } from '../lib/prefs';
import { inApp, songPath } from '../lib/router';
import type { Song } from '../lib/types';

const HERO_SIZES = '(max-width: 560px) 72vw, (max-width: 900px) 42vw, 360px';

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

export function Home({ songs, loaded, onOpen, onLoad, goLibrary, navigate }: { songs: Song[]; loaded: string | null; onOpen: (slug: string) => void; onLoad: (slug: string) => void; goLibrary: () => void; navigate: (path: string) => void }) {
  const heard = lastHeard.use();
  const [risen, setRisen] = useState(false);
  const heroImg = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = heroImg.current;
    if (!el) return;
    let alive = true;
    el.decode().catch(() => {}).then(() => {
      if (alive) requestAnimationFrame(() => requestAnimationFrame(() => { if (alive) setRisen(true); }));
    });
    return () => { alive = false; };
  }, []); // animate only once the image is decoded, so it never pops in
  const latest = songs.map((s, i) => ({ s, i })).reverse();
  // the record shows what is playing, else what was heard last, else the newest song
  const spun = latest.find(({ s }) => s.slug === heard);
  const top = spun ?? latest[0];
  // the record stage needs a band: a song whose stems are still pending would spin an empty deck
  const stage = top && top.s.stems.length ? top : latest.find(({ s }) => s.stems.length > 0) ?? top;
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
        </div>
        <h1 aria-label="Stem Vault"><span>STEM</span><span>VAULT</span></h1>
        <picture style={{ display: 'contents' }}>
          <source type="image/avif" srcSet="/character-420.avif 420w, /character-720.avif 720w, /character-981.avif 981w" sizes={HERO_SIZES} />
          <img ref={heroImg} className={`character ${risen ? 'in' : ''}`} src={CHARACTER_IMAGE} alt="Woman in red headphones holding a vinyl record"
            srcSet="/character-420.webp 420w, /character-720.webp 720w, /character.webp 981w"
            sizes={HERO_SIZES}
            width={981} height={1300} decoding="async" fetchPriority="high" />
        </picture>
        <a className="cta" href="/library" onClick={(e) => inApp(e, goLibrary)}>Open library <span aria-hidden="true">↗</span></a>
      </section>
      {top && (
        <>
          <Tapes songs={latest.slice(0, 24)} onOpen={onOpen} />

          <SpinStage key={stage.s.slug} song={stage.s} onLoad={onLoad} art={{ '--art': songArt(stage.s.slug, stage.i).flat } as CSSProperties}
            eyebrow={<><span className="when-playing">Now spinning</span><span className="when-still">{spun ? 'Last played' : 'Just added'}</span></>}>
            <a className="cta flat" href={songPath(stage.s.slug)} onClick={(e) => inApp(e, () => onOpen(stage.s.slug))}>{loaded === stage.s.slug ? 'Open player' : 'Lyrics & mixer'} <span aria-hidden="true">↗</span></a>
          </SpinStage>

          <FeatureCards slug={top.s.slug} onOpen={onOpen} />

          <section className="page featured reveal" aria-label="Latest songs">
            <div className="page-head">
              <h2>Latest in the vault</h2>
              <a className="btn" href="/library" onClick={(e) => inApp(e, goLibrary)}>See all {songs.length}</a>
            </div>
            <ul className="songs row-scroll">
              {latest.slice(0, 4).map(({ s, i }) => (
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


          <Finale />
        </>
      )}

      <p className="made-by">
        Built by <a href="/about" onClick={(e) => inApp(e, () => navigate('/about'))}>Aryan</a>, who also wrote
        the <a href="/help" onClick={(e) => inApp(e, () => navigate('/help'))}>help pages</a>.
      </p>
    </main>
  );
}
