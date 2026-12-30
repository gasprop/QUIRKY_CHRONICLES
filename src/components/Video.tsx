import { useRef, useState, useEffect } from 'react';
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
export function Video({ active=true,engine, path, local, version, stemsReady, stemProgress, stemsPending, onToggle }: {
  active?:boolean;engine: Engine; path: string; local?: string; version: string; stemsReady: boolean; stemProgress: number; stemsPending: boolean; onToggle: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [compact,setCompact]=useState(false);
  const [failed, setFailed] = useState(false);
  const [picture, setPicture] = useState({ ready: false, progress: 0 });
  const pending = useRef(false);
  useEffect(()=>{ setFailed(false); setPicture({ready:false, progress:0}); },[local,path,version]);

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
    if (v.offsetParent === null) { if(!v.paused) v.pause(); return; }
    if (v.playbackRate !== engine.rate) v.playbackRate = engine.rate;
    if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - t) > (run ? 0.2 : 0.05) && t <= v.duration) v.currentTime = t;
    if (run && v.paused && !pending.current) {
      pending.current = true;
      v.play().catch(() => {}).finally(() => { pending.current = false; });
    } else if (!run && !v.paused) v.pause();
  },engine.playing&&active);
  useEffect(()=>{
    const pauseHidden=()=>{if(!active||document.hidden||document.documentElement.hasAttribute('data-locked'))ref.current?.pause()};
    pauseHidden();
    window.addEventListener('vault-visibility',pauseHidden);
    document.addEventListener('visibilitychange',pauseHidden);
    return ()=>{window.removeEventListener('vault-visibility',pauseHidden);document.removeEventListener('visibilitychange',pauseHidden)};
  },[active]);
  useEffect(()=>{const retry=()=>setFailed(false);window.addEventListener("online",retry);return()=>window.removeEventListener("online",retry)},[]);

  return (
    <section className={compact?'video compact':'video'} aria-label="Video">
      <button className="compact-toggle" aria-pressed={compact} title="Resize preview" onClick={()=>setCompact(!compact)}>{compact?'Expand':'Compact'}</button>
      {failed ? (
        <p className="muted">The video preview couldn’t be loaded. Audio and lyrics still work. <button className="btn" onClick={()=>setFailed(false)}>Retry video</button></p>
      ) : (
        <>
          <video ref={ref} src={local ?? freshUrl(path, version)} preload={stemsPending ? 'auto' : 'metadata'} muted playsInline onClick={onToggle}
            onError={() => setFailed(true)}
            onLoadedMetadata={measure} onLoadedData={measure} onProgress={measure} onCanPlay={measure} />
          <button className="icon fullscreen" aria-label="Fullscreen video" onClick={() => {
            const v = ref.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
            if (v.requestFullscreen) void v.requestFullscreen(); else v.webkitEnterFullscreen?.();
          }}><Icon name="expand" size={18} /></button>
          <StemLoader
            progress={stemsPending ? picture.progress : stemProgress}
            ready={picture.ready && (!!local || stemsPending || stemsReady)}
            deck={engine.output === 'deck'}
            what={stemsPending ? 'video' : 'stems'} />
        </>
      )}
    </section>
  );
}
