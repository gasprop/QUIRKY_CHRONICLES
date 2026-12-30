import { useRef, useState, type PointerEvent } from 'react';
import type { Engine } from '../audio/engine';
import { fmt } from '../lib/format';
import type { Checkpoint } from '../lib/types';
import { useDarkMode, useFrame } from './hooks';
import { fraction, TimeTip } from './SeekBar';

const day = {
  played:'#a43d30', remaining:'#a89f86', checkpoint:'#9a6b14', marker:'#2f5a3a',
  cursor:'#1c2b29', loop:'rgba(63,85,64,.22)', selection:'rgba(28,43,41,.08)',
};
const night = {
  played:'#ff9279', remaining:'#818d86', checkpoint:'#f4c46d', marker:'#9ce0b5',
  cursor:'#fff3dc', loop:'rgba(132,215,164,.24)', selection:'rgba(255,243,220,.13)',
};

interface Props {
  minimized?:boolean;
  engine: Engine;
  peaks: number[] | null;
  duration: number;
  checkpoints: Checkpoint[];
  mark: { a: number | null; b: number | null };
  onMarks: (a: number | null, b: number | null) => void;
}

type Drag = { kind: 'seek' | 'a' | 'b' | 'range'; from: number; to: number };

/** Canvas waveform drawn from peaks.json, so it is scrubbable long before audio finishes decoding. */
export function Waveform({ minimized,engine, peaks, duration, checkpoints, mark, onMarks }: Props) {
  const dark = useDarkMode();
  const palette = dark ? night : day;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const last = useRef('');
  const [hover, setHover] = useState<number | null>(null);

  useFrame(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(el.clientWidth * dpr);
    const h = Math.round(el.clientHeight * dpr);
    if (!w || !h) return;
    const pos = drag?.kind === 'seek' ? drag.to : engine.position();
    let a = mark.a, b = mark.b;
    if (drag?.kind === 'range') { a = Math.min(drag.from, drag.to); b = Math.max(drag.from, drag.to); }
    if (drag?.kind === 'a') a = drag.to;
    if (drag?.kind === 'b') b = drag.to;
    const key = [dark, w, h, Math.round(pos*w/duration), a, b, !!engine.loop, peaks?.length, checkpoints.length, duration].join();
    if (key === last.current) return;
    last.current = key;
    el.setAttribute('aria-valuenow', pos.toFixed(1));
    el.setAttribute('aria-valuetext', fmt(pos));
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    const g = el.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    const x = (t: number) => (t / duration) * w;

    if (a != null && b != null) {
      g.fillStyle = engine.loop || drag ? palette.loop : palette.selection;
      g.fillRect(x(a), 0, x(b) - x(a), h);
    }

    const step = 3 * dpr;
    const bars = Math.floor(w / step);
    const played = x(pos);
    for (let i = 0; i < bars; i++) {
      let v = 0.03;
      if (peaks?.length) {
        const from = Math.floor((i / bars) * peaks.length);
        const to = Math.max(from + 1, Math.floor(((i + 1) / bars) * peaks.length));
        for (let j = from; j < to; j++) v = Math.max(v, peaks[j] ?? 0);
      }
      const bh = Math.max(2 * dpr, Math.min(1, v) * (h - 16 * dpr));
      g.fillStyle = i * step < played ? palette.played : palette.remaining;
      g.fillRect(i * step, (h - bh) / 2, 2 * dpr, bh);
    }

    g.fillStyle = palette.checkpoint;
    for (const c of checkpoints) g.fillRect(x(c.timeMs / 1000), 0, dpr, 9 * dpr);
    g.font = `${10 * dpr}px system-ui, sans-serif`;
    g.fillStyle = palette.marker;
    for (const [t, label] of [[a, 'A'], [b, 'B']] as const) {
      if (t == null) continue;
      const px = Math.min(w - 2 * dpr, x(t));
      g.fillRect(px, 0, 2 * dpr, h);
      g.fillText(label, label === 'A' ? px + 4 * dpr : px - 10 * dpr, h - 4 * dpr);
    }
    g.fillStyle = palette.cursor;
    g.fillRect(Math.min(w - 2 * dpr, played), 0, 2 * dpr, h);
  },!minimized&&(engine.playing||!!drag));

  const timeAt = (e: PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * duration;
  };

  const tip = drag ? drag.to / duration : hover;

  return (
    <div className="wave-wrap">
    <canvas
      ref={canvas} title="Shift-drag to loop · Drag A or B to adjust" className="waveform" tabIndex={0} role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(duration)}
      onPointerDown={(e) => {
        e.preventDefault(); // no text selection or browser drag-and-drop while scrubbing
        e.currentTarget.focus({ preventScroll: true });
        const t = timeAt(e);
        const r = canvas.current!.getBoundingClientRect();
        const near = (m: number | null) => m != null && Math.abs(((m - t) / duration) * r.width) < 9;
        const kind = e.shiftKey ? 'range' : near(mark.b) ? 'b' : near(mark.a) ? 'a' : 'seek';
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ kind, from: t, to: t });
      }}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') setHover(fraction(e)); if (drag) setDrag({ ...drag, to: timeAt(e) }); }}
      onPointerLeave={() => setHover(null)}
      onPointerUp={(e) => {
        if (!drag) return;
        const t = timeAt(e);
        setDrag(null);
        if (drag.kind === 'seek') engine.jump(t);
        else if (drag.kind === 'a') onMarks(t, mark.b);
        else if (drag.kind === 'b') onMarks(mark.a, t);
        else if (Math.abs(t - drag.from) > 0.1) {
          onMarks(drag.from, t);
          engine.seek(Math.min(drag.from, t));
        }
      }}
      onPointerCancel={() => setDrag(null)}
    />
    {tip != null && <TimeTip at={tip} duration={duration} />}
    </div>
  );
}
