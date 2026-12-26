import { useRef, useState } from 'react';
import type { Engine } from '../audio/engine';
import { freshUrl } from '../lib/catalog';
import { useFrame } from './hooks';
import { Icon } from './Icon';
import { StemLoader } from './StemLoader';

/**
 * Muted picture that follows the mixer clock: what you hear is always the mix.
 *
 * When the song has stems, they are what everything waits for, so the loader over the picture
 * tracks them. When the stems are still pending there is nothing to fetch but the picture
 * itself — then the same loader tracks the video's own download, and the black first frame
 * stays hidden behind it until a real frame is there.
 */
export function Video({ engine, path, version, stemsReady, stemProgress, stemsPending, onToggle }: {
  engine: Engine; path: string; version: string; stemsReady: boolean; stemProgress: number; stemsPending: boolean; onToggle: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [picture, setPicture] = useState({ ready: false, progress: 0 });
  const pending = useRef(false);

  const measure = () => {
    const v = ref.current;
    if (!v) return;
    const end = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0;
    const progress = v.duration ? Math.min(1, end / v.duration) : 0;
    setPicture((was) => {
      const ready = was.ready || v.readyState >= 2;
      return ready === was.ready && Math.abs(progress - was.progress) < 0.01 ? was : { ready, progress };
    });
  };

  useFrame(() => {
    const v = ref.current;
    if (!v || failed) return;
    const t = engine.position();
    // don't stream the picture while its view is hidden
    // `audible` rather than `ready`: a song whose stems are still pending plays its full mix,
    // and the picture must still follow it
    const run = engine.playing && engine.audible && v.offsetParent !== null && !(v.duration && t >= v.duration);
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
          <video ref={ref} src={freshUrl(path, version)} preload={stemsPending ? 'auto' : 'metadata'} muted playsInline onClick={onToggle}
            onError={() => setFailed(true)}
            onLoadedMetadata={measure} onLoadedData={measure} onProgress={measure} onCanPlay={measure} />
          <button className="icon fullscreen" aria-label="Fullscreen video" onClick={() => {
            const v = ref.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
            if (v.requestFullscreen) void v.requestFullscreen(); else v.webkitEnterFullscreen?.();
          }}><Icon name="expand" size={18} /></button>
          <StemLoader
            progress={stemsPending ? picture.progress : stemProgress}
            ready={stemsPending ? picture.ready : stemsReady}
            deck={engine.output === 'deck'}
            what={stemsPending ? 'video' : 'stems'} />
        </>
      )}
    </section>
  );
}
