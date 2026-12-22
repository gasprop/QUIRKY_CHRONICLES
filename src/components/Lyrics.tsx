import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Engine } from '../audio/engine';
import { activeCue, activeLine, gapCountdown, groupLines } from '../lib/lyrics';
import { readPref, writePref } from '../lib/prefs';
import type { LyricCue } from '../lib/types';
import { useFrame } from './hooks';
import { Icon } from './Icon';

const SIZES = [0.8, 1, 1.2, 1.45];

interface Props {
  engine: Engine;
  cues: LyricCue[];
  repeating: boolean;
  onRepeatLine: () => void;
  /** extra chips, e.g. "resume from 1:23" */
  children?: ReactNode;
}

export function Lyrics({ engine, cues, repeating, onRepeatLine, children }: Props) {
  const lines = useMemo(() => groupLines(cues), [cues]);
  const [active, setActive] = useState({ index: -1, sung: false });
  const [gap, setGap] = useState<number | null>(null);
  // like other players: scrolling away stops the auto-scroll until "Sync lyrics" (or a word) is tapped
  const [following, setFollowing] = useState(true);
  const [away, setAway] = useState<'up' | 'down' | null>(null);
  const [size, setSize] = useState(() => readPref('text', 1));
  const box = useRef<HTMLDivElement>(null);

  const currentWord = () => box.current?.querySelector<HTMLElement>('[data-current]') ?? box.current?.querySelector<HTMLElement>('.word') ?? null;

  /** Scrolls only the lyrics box (never the page) so the sung word sits about a third of the way down. */
  const center = (always: boolean) => {
    const el = box.current;
    const word = currentWord();
    if (!el || !word || !el.clientHeight) return;
    const offset = word.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (always || offset < el.clientHeight * 0.2 || offset > el.clientHeight * 0.65) {
      el.scrollTo({ top: el.scrollTop + offset - el.clientHeight * 0.35, behavior: 'smooth' });
    }
  };

  useFrame(() => {
    const ms = engine.position() * 1000;
    const index = activeCue(cues, ms + 1);
    const sung = index >= 0 && ms >= cues[index].endMs;
    setActive((p) => (p.index === index && p.sung === sung ? p : { index, sung }));
    setGap(gapCountdown(cues, ms));
    const el = box.current;
    const word = !following && el?.clientHeight ? currentWord() : null;
    if (!el || !word) return setAway(null);
    const offset = word.getBoundingClientRect().top - el.getBoundingClientRect().top;
    setAway(offset < 0 ? 'up' : offset > el.clientHeight - 48 ? 'down' : null);
  });

  useEffect(() => { if (following) center(false); }, [active.index, following, size]);

  // the box changes size or becomes visible again (tab switch, rotation)
  const follow = useRef(following);
  follow.current = following;
  useEffect(() => {
    const el = box.current;
    if (!el || !('ResizeObserver' in window)) return;
    const watch = new ResizeObserver(() => { if (follow.current) center(false); });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const sync = () => { setFollowing(true); setAway(null); center(true); };
  const browse = () => { if (cues.length) setFollowing(false); };
  const resize = () => { const next = (size + 1) % SIZES.length; setSize(next); writePref('text', next); };

  const line = lines[Math.max(0, activeLine(lines, engine.position() * 1000 + 1))];

  let n = 0;
  return (
    <>
      <div
        className="lyrics" ref={box} style={{ '--scale': SIZES[size] ?? 1 } as React.CSSProperties}
        onWheel={browse} onTouchMove={browse}
        onKeyDown={(e) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) browse(); }}
      >
        {!cues.length && <p className="none">No synced lyrics for this song.</p>}
        {lines.map((words) => (
          <p key={words[0].startMs + '-' + words[0].i} className={active.index >= n && active.index < n + words.length ? 'live' : ''}>
            {words.map((cue) => {
              const i = n++;
              const current = i === active.index;
              const cls = current && !active.sung ? 'now' : i <= active.index ? 'past' : '';
              return (
                <button key={`${cue.i}-${cue.startMs}`} className={`word ${cls}`} data-current={current || undefined}
                  onClick={() => { engine.seek(cue.startMs / 1000); setFollowing(true); }}>
                  {cue.text}
                </button>
              );
            })}
          </p>
        ))}
      </div>
      {away && line && (
        <button className="sync" onClick={sync}>
          <span aria-hidden="true">{away === 'up' ? '↑' : '↓'}</span>
          <span className="who">
            <strong>Sync lyrics</strong>
            <small>{gap != null ? 'Instrumental' : `Now: ${line.map((c) => c.text).join(' ')}`}</small>
          </span>
        </button>
      )}
      <div className="chips">
        {gap != null && <span className="chip" role="status">♪ Instrumental · words in {gap}s</span>}
        {children}
      </div>
      {cues.length > 0 && (
        <div className="stage-tools">
          <button onClick={resize} aria-label="Lyrics text size" title="Lyrics text size">Aa</button>
          <button onClick={onRepeatLine} aria-pressed={repeating} aria-label="Repeat this line" title="Repeat this line (R)">
            <Icon name="loop" size={18} />
          </button>
        </div>
      )}
    </>
  );
}
