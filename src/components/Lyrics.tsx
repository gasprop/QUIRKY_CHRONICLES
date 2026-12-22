import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Engine } from '../audio/engine';
import { activeCue, gapCountdown, groupLines, stamp, startsStanza } from '../lib/lyrics';
import type { LyricCue } from '../lib/types';
import { useFrame } from './hooks';

export const TEXT_SIZES = [0.8, 1, 1.2, 1.45];

/** Word-by-word lyrics: the sung word fills up in time, and tapping any word jumps to it. */
export function Lyrics({ engine, cues, practice, size, children }: { engine: Engine; cues: LyricCue[]; practice: boolean; size: number; children?: ReactNode }) {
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

  // Some browsers report an <audio> position only a few times a second: glide between the reports.
  const clock = useRef({ ms: 0, at: 0 });
  const smoothed = () => {
    const real = engine.position() * 1000, now = performance.now(), c = clock.current;
    const guess = c.ms + (now - c.at) * engine.rate;
    const drift = real - guess;
    const ms = !engine.playing || drift > 250 || drift < -90 ? real : guess + drift * 0.1;
    clock.current = { ms, at: now };
    return ms;
  };

  useFrame(() => {
    const ms = smoothed();
    const index = activeCue(cues, ms + 1);
    setActive(index);
    setGap(gapCountdown(cues, ms));
    // the karaoke fill is written straight to the word, without re-rendering the list
    const word = words.current[index];
    if (word) {
      const cue = cues[index];
      // flow on into the next word when there is no real pause between them
      const next = cues[index + 1]?.startMs;
      const end = next != null && next - cue.endMs < 350 ? next : cue.endMs;
      const done = Math.min(1, Math.max(0, (ms - cue.startMs) / Math.max(180, end - cue.startMs)));
      word.style.setProperty('--fill', done.toFixed(4));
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
        {lines.map((line, at) => (
          <p key={line[0].startMs + '-' + line[0].i} data-stanza={startsStanza(lines, at) || undefined}
            className={active >= n && active < n + line.length ? 'live' : ''}>
            {(at === 0 || startsStanza(lines, at)) && line[0].section && <span className="section-name">{line[0].section}</span>}
            {line.map((cue) => {
              const i = n++;
              const current = i === active;
              const jump = () => { engine.seek(cue.startMs / 1000); setFollowing(true); };
              const key = `${cue.i}-${cue.startMs}`;
              const word = (
                <button key={key} ref={(el) => { if (el) words.current[i] = el; }}
                  className={`word ${current ? 'now' : i < active ? 'past' : ''}`} data-current={current || undefined} onClick={jump}>
                  {cue.text}
                </button>
              );
              if (!practice || !cue.isHeld) return word;
              const at = cue.timestamp ?? stamp(cue.startMs);
              return (
                <span className="held" key={key}>
                  {word}
                  <button className="hold" onClick={jump} aria-label={`${cue.text} starts at ${at}, hold ${cue.holdLabel}`}>
                    {cue.holdLabel && <b>[{cue.holdLabel}]</b>} {at}
                  </button>
                </span>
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
