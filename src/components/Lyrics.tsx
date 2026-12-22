import { useEffect, useMemo, useRef, useState } from 'react';
import type { Engine } from '../audio/engine';
import { activeCue, groupLines } from '../lib/lyrics';
import type { LyricCue } from '../lib/types';
import { useFrame } from './hooks';

export function Lyrics({ engine, cues }: { engine: Engine; cues: LyricCue[] }) {
  const lines = useMemo(() => groupLines(cues), [cues]);
  const [active, setActive] = useState({ index: -1, sung: false });
  const box = useRef<HTMLDivElement>(null);
  const userScrolledAt = useRef(0);

  useFrame(() => {
    const ms = engine.position() * 1000;
    const index = activeCue(cues, ms + 1);
    const sung = index >= 0 && ms >= cues[index].endMs;
    setActive((p) => (p.index === index && p.sung === sung ? p : { index, sung }));
  });

  // scroll only the lyrics box (never the page), and not right after the reader scrolled it
  useEffect(() => {
    const el = box.current;
    const word = el?.querySelector<HTMLElement>('[data-current]');
    if (!el || !word || Date.now() - userScrolledAt.current < 3000) return;
    const offset = word.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (offset < el.clientHeight * 0.2 || offset > el.clientHeight * 0.65) {
      el.scrollTo({ top: el.scrollTop + offset - el.clientHeight * 0.35, behavior: 'smooth' });
    }
  }, [active.index]);

  let n = 0;
  const touched = () => { userScrolledAt.current = Date.now(); };
  return (
    <section className="panel" aria-label="Lyrics">
      <h2>Lyrics</h2>
      <div className="lyrics" ref={box} onWheel={touched} onTouchMove={touched}>
        {!cues.length && <p className="muted">No synced lyrics for this song.</p>}
        {lines.map((line) => (
          <p key={line[0].startMs + '-' + line[0].i}>
            {line.map((cue) => {
              const i = n++;
              const current = i === active.index;
              const cls = current && !active.sung ? 'now' : i <= active.index ? 'past' : '';
              return (
                <button key={`${cue.i}-${cue.startMs}`} className={`word ${cls}`} data-current={current || undefined}
                  onClick={() => { userScrolledAt.current = 0; engine.seek(cue.startMs / 1000); }}>
                  {cue.text}
                </button>
              );
            })}
          </p>
        ))}
      </div>
    </section>
  );
}
