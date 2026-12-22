import { useRef, useState } from 'react';
import type { Engine } from '../audio/engine';
import { mediaUrl } from '../lib/catalog';
import { useFrame } from './hooks';

/** Muted picture that follows the mixer clock: what you hear is always the stem mix. */
export function Video({ engine, path, onToggle }: { engine: Engine; path: string; onToggle: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);

  useFrame(() => {
    const v = ref.current;
    if (!v || failed) return;
    const t = engine.position();
    const run = engine.playing && engine.ready && !(v.duration && t >= v.duration);
    if (v.playbackRate !== engine.rate) v.playbackRate = engine.rate;
    if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - t) > (run ? 0.2 : 0.05) && t <= v.duration) v.currentTime = t;
    if (run && v.paused && !pending.current) {
      pending.current = true;
      v.play().catch(() => {}).finally(() => { pending.current = false; });
    } else if (!run && !v.paused) v.pause();
  });

  return (
    <section className="panel video" aria-label="Video">
      {failed ? (
        <p className="muted">The video preview couldn’t be loaded. Audio and lyrics still work.</p>
      ) : (
        <>
          <video ref={ref} src={mediaUrl(path)} preload="metadata" muted playsInline onClick={onToggle} onError={() => setFailed(true)} />
          <div className="row">
            <span className="muted hint">Picture follows the mixer</span>
            <button className="btn" onClick={() => {
              const v = ref.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
              if (v.requestFullscreen) void v.requestFullscreen(); else v.webkitEnterFullscreen?.();
            }}>Fullscreen</button>
          </div>
        </>
      )}
    </section>
  );
}
