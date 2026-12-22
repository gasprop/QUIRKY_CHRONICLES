import { useRef, useState, type PointerEvent } from 'react';
import type { Engine } from '../audio/engine';
import { fmt } from '../lib/format';
import type { Checkpoint } from '../lib/types';
import { useFrame } from './hooks';

interface Props {
  engine: Engine;
  peaks: number[] | null;
  duration: number;
  checkpoints: Checkpoint[];
  mark: { a: number | null; b: number | null };
  onMarks: (a: number | null, b: number | null) => void;
}

type Drag = { kind: 'seek' | 'a' | 'b' | 'range'; from: number; to: number };

/** Canvas waveform drawn from peaks.json, so it is scrubbable long before audio finishes decoding. */
export function Waveform({ engine, peaks, duration, checkpoints, mark, onMarks }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const last = useRef('');

  useFrame(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(el.clientWidth * dpr);
    const h = Math.round(el.clientHeight * dpr);
    const pos = drag?.kind === 'seek' ? drag.to : engine.position();
    let a = mark.a, b = mark.b;
    if (drag?.kind === 'range') { a = Math.min(drag.from, drag.to); b = Math.max(drag.from, drag.to); }
    if (drag?.kind === 'a') a = drag.to;
    if (drag?.kind === 'b') b = drag.to;
    const key = [w, h, pos.toFixed(3), a, b, !!engine.loop, peaks?.length, checkpoints.length, duration].join();
    if (key === last.current) return;
    last.current = key;
    el.setAttribute('aria-valuenow', pos.toFixed(1));
    el.setAttribute('aria-valuetext', fmt(pos));
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    const g = el.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    const x = (t: number) => (t / duration) * w;

    if (a != null && b != null) {
      g.fillStyle = engine.loop || drag ? 'rgba(77,225,193,.18)' : 'rgba(255,255,255,.07)';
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
      g.fillStyle = i * step < played ? '#ff6ec7' : '#55508a';
      g.fillRect(i * step, (h - bh) / 2, 2 * dpr, bh);
    }

    g.fillStyle = '#ffd166';
    for (const c of checkpoints) g.fillRect(x(c.timeMs / 1000), 0, dpr, 9 * dpr);
    g.font = `${10 * dpr}px system-ui, sans-serif`;
    g.fillStyle = '#4de1c1';
    for (const [t, label] of [[a, 'A'], [b, 'B']] as const) {
      if (t == null) continue;
      const px = Math.min(w - 2 * dpr, x(t));
      g.fillRect(px, 0, 2 * dpr, h);
      g.fillText(label, label === 'A' ? px + 4 * dpr : px - 10 * dpr, h - 4 * dpr);
    }
    g.fillStyle = '#fff';
    g.fillRect(Math.min(w - 2 * dpr, played), 0, 2 * dpr, h);
  });

  const timeAt = (e: PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * duration;
  };

  return (
    <canvas
      ref={canvas} className="waveform" tabIndex={0} role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(duration)}
      onPointerDown={(e) => {
        const t = timeAt(e);
        const r = canvas.current!.getBoundingClientRect();
        const near = (m: number | null) => m != null && Math.abs(((m - t) / duration) * r.width) < 9;
        const kind = e.shiftKey ? 'range' : near(mark.b) ? 'b' : near(mark.a) ? 'a' : 'seek';
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ kind, from: t, to: t });
      }}
      onPointerMove={(e) => { if (drag) setDrag({ ...drag, to: timeAt(e) }); }}
      onPointerUp={(e) => {
        if (!drag) return;
        const t = timeAt(e);
        setDrag(null);
        if (drag.kind === 'seek') engine.seek(t);
        else if (drag.kind === 'a') onMarks(t, mark.b);
        else if (drag.kind === 'b') onMarks(mark.a, t);
        else if (Math.abs(t - drag.from) > 0.1) {
          onMarks(drag.from, t);
          engine.seek(Math.min(drag.from, t));
        }
      }}
      onPointerCancel={() => setDrag(null)}
    />
  );
}
