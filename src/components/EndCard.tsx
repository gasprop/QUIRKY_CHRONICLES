import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useFrame } from './hooks';
import { autoNext,transition } from '../lib/prefs';
import type { Song } from '../lib/types';
import { Icon } from './Icon';

export const COUNTDOWN = 5;

/** The choice between moving on by itself and waiting. Shown when a song ends and in the queue. */
export function AutoNext() {
  const auto = autoNext.use();
  return (
    <div className="autonext" role="group" aria-label="When a song ends">
      <span>When a song ends</span>
      <button className={auto ? 'on' : ''} aria-pressed={auto} onClick={() => autoNext.set(true)}>Auto</button>
      <button className={auto ? '' : 'on'} aria-pressed={!auto} onClick={() => autoNext.set(false)}>Manual</button>
    </div>
  );
}

interface Props {
  song: Song;
  next: { song: Song; art: string } | null;
  /** false at the end of the list: nothing moves by itself, but the first song is still one press away */
  carriesOn: boolean;
  remaining: number | null;
  secondsToEnd: () => number;
  mini: boolean;
  onReplay: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function EndCard({ song, next, carriesOn, remaining, secondsToEnd, mini, onReplay, onNext, onClose }: Props) {
  const counting = autoNext.use() && carriesOn && !!next;
  const wait=transition.use()==='standard'?2:0;
  const [after, setAfter] = useState(2);
  const left = remaining === null ? after : remaining + wait;
  const finished = remaining === null;
  const go = useRef(onNext);
  go.current = onNext;

  // The label changes once per second. Paint the arc independently so a seek
  // or speed change stays in sync without rendering the player every frame.
  const circle = useRef<SVGCircleElement>(null);
  const deadline = useRef(0);
  useEffect(() => {
    if (!counting || !finished) return;
    if (!wait) {go.current();return;}
    deadline.current = performance.now() + 2000;
    setAfter(2);
    const label = setTimeout(() => setAfter(1), 1000);
    // Auto-advance must keep working even when the window is hidden.
    const advance = setTimeout(() => go.current(), 2000);
    return () => { clearTimeout(label); clearTimeout(advance); };
  }, [counting, finished,wait]);
  useFrame(() => {
    if (!circle.current) return;
    const seconds = finished ? (deadline.current - performance.now()) / 1000
                             : wait + Math.max(0, secondsToEnd());
    const progress = 1 - Math.min(1, Math.max(0, seconds / (wait ? COUNTDOWN : 3)));
    circle.current.style.strokeDashoffset = (100 * progress).toFixed(3);
  }, counting);

  return (
    <aside className={`endcard ${mini ? 'over-mini' : ''}`} aria-label={finished ? 'Song finished' : 'Up next'}>
      <button className="icon end-close" aria-label="Stay on this song" title="Stay on this song" onClick={onClose}>✕</button>
      {next && (
        <div className="end-next">
          <button className="end-art" style={{ '--art': next.art } as CSSProperties} aria-label={`Play ${next.song.title} now`} onClick={onNext}>
            <span className="cover" />
            {counting && (
              <span className="ring">
                <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" /><circle className="run" cx="20" cy="20" r="17" pathLength="100" ref={circle} /></svg>
                <b>{left}</b>
              </span>
            )}
          </button>
          <div className="who">
            <p className="end-label" role="status">{counting ? `Playing next in ${left} second${left === 1 ? '' : 's'}` : carriesOn ? 'Up next' : 'Start the list again'}</p>
            <strong>{next.song.title}</strong><small>{next.song.artist}</small>
          </div>
        </div>
      )}
      {!next && <p className="end-label">{song.title} has finished</p>}
      <div className="end-actions">
        <button className="btn" onClick={onReplay}><Icon name="replay" size={18} /> Replay</button>
        {next && <button className="btn primary" onClick={onNext}><Icon name="next" size={18} /> {counting ? 'Play now' : 'Play next'}</button>}
      </div>
      <AutoNext />
    </aside>
  );
}
