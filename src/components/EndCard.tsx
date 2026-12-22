import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { autoNext } from '../lib/prefs';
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
  mini: boolean;
  onReplay: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function EndCard({ song, next, carriesOn, mini, onReplay, onNext, onClose }: Props) {
  const counting = autoNext.use() && carriesOn && !!next;
  const [left, setLeft] = useState(COUNTDOWN);
  const go = useRef(onNext);
  go.current = onNext;

  useEffect(() => {
    if (!counting) return;
    setLeft(COUNTDOWN);
    const started = Date.now();
    const id = setInterval(() => {
      const rest = COUNTDOWN - Math.floor((Date.now() - started) / 1000);
      // a locked phone would stretch the wait and may then refuse to start the sound
      if (rest <= 0 || document.visibilityState === 'hidden') { clearInterval(id); go.current(); } else setLeft(rest);
    }, 250);
    return () => clearInterval(id);
  }, [counting]);

  return (
    <aside className={`endcard ${mini ? 'over-mini' : ''}`} aria-label="Song finished">
      <button className="icon end-close" aria-label="Stay on this song" title="Stay on this song" onClick={onClose}>✕</button>
      {next && (
        <div className="end-next">
          <button className="end-art" style={{ '--art': next.art } as CSSProperties} aria-label={`Play ${next.song.title} now`} onClick={onNext}>
            <span className="cover" />
            {counting && (
              <span className="ring">
                <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" /><circle className="run" cx="20" cy="20" r="17" pathLength="100" style={{ animationDuration: `${COUNTDOWN}s` }} /></svg>
                <b>{left}</b>
              </span>
            )}
          </button>
          <div className="who">
            <p className="end-label" role="status">{counting ? `Playing next in ${COUNTDOWN} seconds` : carriesOn ? 'Up next' : 'Start the list again'}</p>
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
