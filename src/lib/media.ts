/** Lock-screen, notification and headphone-button controls. */
import { useEffect } from 'react';
import type { Engine } from '../audio/engine';
import type { Song } from './types';

/** Lock screens want a bitmap, not an SVG. */
async function bitmap(svgUrl: string): Promise<string> {
  const img = new Image();
  img.src = svgUrl;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  canvas.getContext('2d')!.drawImage(img, 0, 0, 512, 512);
  return canvas.toDataURL('image/png');
}

export function useMediaSession(engine: Engine, song: Song, artUrl: string, previous: () => void, next: () => void) {
  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms || !window.MediaMetadata) return;
    let alive = true;
    const describe = (artwork: MediaImage[]) => { ms.metadata = new MediaMetadata({ title: song.title, artist: song.artist, album: 'Stem Vault', artwork }); };
    describe([]);
    void bitmap(artUrl).then((src) => { if (alive) describe([{ src, sizes: '512x512', type: 'image/png' }]); }).catch(() => {});
    return () => { alive = false; };
  }, [song, artUrl]);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const update = () => {
      ms.playbackState = engine.playing ? 'playing' : 'paused';
      try {
        if (engine.duration) ms.setPositionState?.({ duration: engine.duration, playbackRate: engine.rate, position: Math.min(engine.position(), engine.duration) });
      } catch { /* a position past the end for a moment is harmless */ }
    };
    update();
    const off = engine.subscribe(update);
    return off;
  }, [engine]);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => engine.play()],
      ['pause', () => engine.pause()],
      ['seekbackward', (d) => engine.seek(engine.position() - (d.seekOffset ?? 10))],
      ['seekforward', (d) => engine.seek(engine.position() + (d.seekOffset ?? 10))],
      ['seekto', (d) => { if (d.seekTime != null) engine.seek(d.seekTime); }],
      ['previoustrack', previous],
      ['nexttrack', next],
    ];
    for (const [action, handler] of handlers) try { ms.setActionHandler(action, handler); } catch { /* not supported here */ }
  });
}
