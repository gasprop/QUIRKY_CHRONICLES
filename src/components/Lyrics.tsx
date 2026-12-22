import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Engine } from '../audio/engine';
import { activeCue, gapCountdown, groupLines } from '../lib/lyrics';
import type { LyricCue } from '../lib/types';
import { useFrame } from './hooks';

export const TEXT_SIZES = [0.8, 1, 1.2, 1.45];

/** Word-by-word lyrics: the sung word fills up in time, and tapping any word jumps to it. */
export function Lyrics({ engine, cues, size, children }: { engine: Engine; cues: LyricCue[]; size: number; children?: ReactNode }) {
  const lines = useMemo(() => groupLines(cues), [cues]);
  const [active, setActive] = useState(-1);
  const [gap, setGap] = useState<number | null>(null);
  // scrolling away stops the auto-scroll until "Sync" (or a word) is tapped
  const [following, setFollowing] = useState(true);
  const [away, setAway] = useState<'up' | 'down' | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLButtonElement[]>([]);

  const currentWord = () => words.current[Math.max(0, activeCue(cues, engine.position() * 1000 + 1))] ?? null;

  /** Scrolls only the lyrics box (never the page) so the sung line sits about a third of the way down. */
  const center = (always: boolean) => {
    const el = box.current;
    const word = currentWord();
    if (!el || !word || !el.clientHeight) return;
    const offset = word.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (always || offset < el.clientHeight * 0.2 || offset > el.clientHeight * 0.55) {
      el.scrollTo({ top: el.scrollTop + offset - el.clientHeight * 0.32, behavior: 'smooth' });
    }
  };

  useFrame(() => {
    const ms = engine.position() * 1000;
    const index = activeCue(cues, ms + 1);
    setActive(index);
    setGap(gapCountdown(cues, ms));
    // the karaoke fill is written straight to the word, without re-rendering the list
    const word = words.current[index];
    if (word) {
      const cue = cues[index];
      const done = Math.min(1, Math.max(0, (ms - cue.startMs) / Math.max(1, cue.endMs - cue.startMs)));
      word.style.setProperty('--fill', `${(done * 100).toFixed(1)}%`);
    }
    const el = box.current;
    const at = !following && el?.clientHeight ? currentWord() : null;
    if (!el || !at) return setAway(null);
    const offset = at.getBoundingClientRect().top - el.getBoundingClientRect().top;
    setAway(offset < 0 ? 'up' : offset > el.clientHeight - 48 ? 'down' : null);
  });

  useEffect(() => { if (following) center(false); }, [active, following, size]);

  // the box changes size or becomes visible again (tab switch, rotation, full screen)
  const follow = useRef(following);
  follow.current = following;
  useEffect(() => {
    const el = box.current;
    if (!el || !('ResizeObserver' in window)) return;
    const watch = new ResizeObserver(() => { if (follow.current) center(false); });
    watch.observe(el);
    return () => watch.disconnect();
  }, [cues]);

  const sync = () => { setFollowing(true); setAway(null); center(true); };
  const browse = () => { if (cues.length) setFollowing(false); };

  let n = 0;
  return (
    <>
      <div
        className="lyrics" ref={box} style={{ '--scale': TEXT_SIZES[size] ?? 1 } as CSSProperties}
        onWheel={browse} onTouchMove={browse}
        onKeyDown={(e) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) browse(); }}
      >
        {!cues.length && <p className="none">No synced lyrics for this song.</p>}
        {lines.map((line) => (
          <p key={line[0].startMs + '-' + line[0].i} className={active >= n && active < n + line.length ? 'live' : ''}>
            {line.map((cue) => {
              const i = n++;
              const current = i === active;
              return (
                <button key={`${cue.i}-${cue.startMs}`} ref={(el) => { if (el) words.current[i] = el; }}
                  className={`word ${current ? 'now' : i < active ? 'past' : ''}`} data-current={current || undefined}
                  onClick={() => { engine.seek(cue.startMs / 1000); setFollowing(true); }}>
                  {cue.text}
                </button>
              );
            })}
          </p>
        ))}
      </div>
      {away && (
        <button className="sync" onClick={sync} aria-label="Sync lyrics">
          <span aria-hidden="true">{away === 'up' ? '↑' : '↓'}</span> Sync
        </button>
      )}
      <div className="chips">
        {gap != null && <span className="chip" role="status">♪ Instrumental · words in {gap}s</span>}
        {children}
      </div>
    </>
  );
}
