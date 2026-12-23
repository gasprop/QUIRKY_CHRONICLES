import { useEffect, useRef } from 'react';
import { paintFinale } from './finaleArt';

/** One line of the poster: a solid block of colour thrown back behind a printed face. */
const Line = ({ text, className }: { text: string; className: string }) => (
  <span className={className}><b aria-hidden="true">{text}</b><b>{text}</b></span>
);

/**
 * The end of the home page: a night poster. Back to front it is the engraving (one canvas, painted once),
 * "PLAY IT", the listener, and "AGAIN", which stands in front of him.
 */
export function Finale() {
  const stage = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let near = false, painted = '';
    const paint = () => {
      const { clientWidth: w, clientHeight: h } = stage.current!;
      if (!near || !w || painted === `${w}x${h}`) return;
      painted = `${w}x${h}`;
      paintFinale(art.current!, w, h);
    };
    // nothing is drawn until the reader is close
    const seen = new IntersectionObserver(([e]) => { near = e.isIntersecting; paint(); }, { rootMargin: '700px' });
    const resized = new ResizeObserver(paint);
    seen.observe(stage.current!);
    resized.observe(stage.current!);
    return () => { seen.disconnect(); resized.disconnect(); };
  }, []);
  return (
    <footer className="finale" aria-label="End of side A">
      <div className="finale-stage" ref={stage}>
        <canvas ref={art} aria-hidden="true" />
        <h2 aria-label="Play it again">
          <Line text="PLAY IT" className="far" />
          <Line text="AGAIN" className="near" />
        </h2>
        <img src="/listener.webp" width={832} height={1200} loading="lazy" decoding="async" alt="Man in red headphones sitting on a speaker with a guitar, eyes closed" />
        <p className="finale-note"><span className="eyebrow">End of side A</span>Flip the record. There is more in the vault.</p>
        <button className="cta" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}>Back to top <span aria-hidden="true">↑</span></button>
      </div>
    </footer>
  );
}
