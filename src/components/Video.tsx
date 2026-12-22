import { useRef, useState } from 'react';
import type { Engine } from '../audio/engine';
import { freshUrl } from '../lib/catalog';
import { useFrame } from './hooks';
import { Icon } from './Icon';
import { StemLoader } from './StemLoader';

/** Muted picture that follows the mixer clock: what you hear is always the stem mix. */
export function Video({ engine, path, version, loading, ready, onToggle }: {
  engine: Engine; path: string; version: string; loading: number; ready: boolean; onToggle: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);

  useFrame(() => {
    const v = ref.current;
    if (!v || failed) return;
    const t = engine.position();
    // don't stream the picture while its view is hidden
    const run = engine.playing && engine.ready && v.offsetParent !== null && !(v.duration && t >= v.duration);
    if (v.playbackRate !== engine.rate) v.playbackRate = engine.rate;
    if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - t) > (run ? 0.2 : 0.05) && t <= v.duration) v.currentTime = t;
    if (run && v.paused && !pending.current) {
      pending.current = true;
      v.play().catch(() => {}).finally(() => { pending.current = false; });
    } else if (!run && !v.paused) v.pause();
  });

  return (
    <section className="video" aria-label="Video">
      {failed ? (
        <p className="muted">The video preview couldn’t be loaded. Audio and lyrics still work.</p>
      ) : (
        <>
          <video ref={ref} src={freshUrl(path, version)} preload="metadata" muted playsInline onClick={onToggle} onError={() => setFailed(true)} />
          <button className="icon fullscreen" aria-label="Fullscreen video" onClick={() => {
            const v = ref.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
            if (v.requestFullscreen) void v.requestFullscreen(); else v.webkitEnterFullscreen?.();
          }}><Icon name="expand" size={18} /></button>
          <StemLoader progress={loading} ready={ready} deck={engine.output === 'deck'} />
        </>
      )}
    </section>
  );
}
