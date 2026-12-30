import { useEffect, useRef } from 'react';
import { nowPlaying } from '../lib/nowPlaying';
import { loudness } from './band';
import type { Sound } from './finaleArt';
import type { PosterFrame } from './finale.worker';

/** One line of the poster: a solid block of colour thrown back behind a printed face. */
const Line = ({ text, className }: { text: string; className: string }) => (
  <span className={className}><b aria-hidden="true">{text}</b><b>{text}</b></span>
);

/** The level of each part of the song at this instant; slow breathing when nothing plays. */
function listen(time: number): Sound {
  const playing = nowPlaying.current;
  if (!playing?.engine.playing) {
    const breath = (speed: number, at: number) => 0.14 + 0.1 * Math.sin(time / speed + at);
    return { drums: breath(900, 0), bass: breath(1300, 1), vocals: breath(1700, 2), other: breath(1100, 3), playing: false };
  }
  const { engine, peaks } = playing;
  const at = engine.position();
  const tracks = engine.tracks();
  if (!tracks.length) { // the stems are still on their way: follow the waveform of the whole song
    const loud = peaks?.length && engine.duration ? Math.min(1, peaks[Math.floor((at / engine.duration) * peaks.length)] ?? 0) : 0.5;
    const pulse = Math.pow(1 - ((at * 2) % 1), 3);
    return { drums: loud * pulse, bass: loud * 0.8, vocals: loud * 0.6, other: loud * 0.7, playing: true };
  }
  const level = (...names: string[]) => Math.max(0, ...tracks.filter((t) => names.includes(t.name)).map((t) => loudness(t.buffer, at) * Math.min(1, t.gain)));
  return { drums: level('drums'), bass: level('bass'), vocals: level('vocals'), other: level('other', 'guitar', 'piano'), playing: true };
}

/**
 * The end of the home page: a night poster that plays along with the song. Back to front it is the engraving
 * (one canvas), "PLAY IT", the listener, and "AGAIN", which stands in front of him. While it fills the screen
 * the navigation bar steps out of the way.
 */
export function Finale() {
  const stage = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = stage.current!, root = document.documentElement;
    const canPaint = typeof art.current?.transferControlToOffscreen === 'function' && typeof Worker !== 'undefined';
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const far = el.querySelector<HTMLElement>('.far')!;
    const nearText = el.querySelector<HTMLElement>('.near')!;
    const listener = el.querySelector('img')!;
    let worker: Worker | undefined;
    let frame = 0, near = false, busy = false;
    let width = 0, height = 0, density = 0;
    let pending: PosterFrame | undefined;
    // Never queue a backlog while the worker draws its first set of sprites.
    function paint(data: PosterFrame) {
      if (busy) { pending = data; return; }
      if (!worker) {
        worker = new Worker(new URL('./finale.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data: { beat, bass } }) => {
          busy = false;
          // Avoid invalidating inherited styles on all the textured poster layers.
          far.style.scale = (1 + bass * .025).toFixed(4);
          nearText.style.scale = (1 + beat * .045).toFixed(4);
          listener.style.scale = (1 + bass * .012).toFixed(4);
          listener.style.translate = '-50% ' + (-7 * beat).toFixed(2) + 'px';
          if (pending) { const next = pending; pending = undefined; paint(next); }
        };
        data.canvas = art.current!.transferControlToOffscreen();
      }
      busy = true;
      worker.postMessage(data, data.canvas ? [data.canvas] : []);
    }
    const size = () => {
      if (!near || !canPaint) return;
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h || (width === w && height === h && density === devicePixelRatio)) return;
      width = w; height = h; density = devicePixelRatio;
      paint({ width, height, density, time: performance.now(), sound: listen(0) });
    };
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (width && height) paint({ width, height, density, time, sound: listen(time) });
    };
    // nothing is drawn until the reader is close, and nothing moves unless it is on screen
    const close = new IntersectionObserver(([e]) => { near = e.isIntersecting; size(); }, { rootMargin: '700px' });
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      if (canPaint && e.isIntersecting && !still) { near = true; size(); frame = requestAnimationFrame(tick); }
    });
    const filling = new IntersectionObserver(([e]) => root.toggleAttribute('data-finale', e.isIntersecting), { rootMargin: '0px 0px -75% 0px' });
    const resized = new ResizeObserver(size);
    close.observe(el);
    seen.observe(el);
    filling.observe(el);
    resized.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      worker?.terminate();
      close.disconnect(); seen.disconnect(); filling.disconnect(); resized.disconnect();
      root.removeAttribute('data-finale');
    };
  }, []);
  return (
    <footer className="finale" aria-label="End of side A">
      <div className="finale-tear" aria-hidden="true" />
      <div className="finale-stage" ref={stage}>
        <canvas ref={art} aria-hidden="true" />
        <h2 aria-label="Play it again">
          <Line text="PLAY IT" className="far" />
          <Line text="AGAIN" className="near" />
        </h2>
        <picture style={{ display: 'contents' }}>
          <source type="image/avif" srcSet="/listener-640.avif 640w" sizes="(max-width: 700px) 82vw, 480px" />
          <img src="/listener-640.webp" srcSet="/listener-640.webp 640w, /listener.webp 832w" sizes="(max-width: 700px) 82vw, 480px"
            width={832} height={1200} loading="lazy" decoding="async" alt="Man in red headphones sitting on a speaker with a guitar, eyes closed" />
        </picture>
        <p className="finale-note"><span className="eyebrow">End of side A</span>Flip the record. There is more in the vault.</p>
        <button className="cta" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}>Back to top <span aria-hidden="true">↑</span></button>
      </div>
    </footer>
  );
}
