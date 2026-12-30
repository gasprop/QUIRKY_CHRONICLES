import { useRef, useState, type PointerEvent } from 'react';
import type { Engine } from '../audio/engine';
import { fmt } from '../lib/format';
import { useFrame } from './hooks';

/** The moment under the pointer, floating above a timeline. `at` is 0 to 1. */
export function TimeTip({ at, duration }: { at: number; duration: number }) {
  return (
    <>
      <span className="tip-line" style={{ left: `${at * 100}%` }} />
      <span className="tip" style={{ left: `clamp(24px, ${at * 100}%, 100% - 24px)` }}>{fmt(at * duration, true)}</span>
    </>
  );
}

export const fraction = (e: PointerEvent) => {
  const r = e.currentTarget.getBoundingClientRect();
  return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
};

/** A slim timeline with played and total time. Hover to read the exact moment, press or drag to go there. */
export function SeekBar({ engine, duration }: { engine: Engine; duration: number }) {
  const bar = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);

  useFrame(() => {
    const el = bar.current;
    if (!el || !duration) return;
    const pos = drag != null ? drag * duration : engine.position();
    el.style.setProperty('--at', `${Math.min(100, (pos / duration) * 100)}%`);
    if (el.ariaValueNow !== pos.toFixed(1)) el.ariaValueNow = pos.toFixed(1);
    const label = fmt(pos);
    if (time.current && time.current.textContent !== label) time.current.textContent = label;
    const description = label + ' of ' + fmt(duration);
    if (el.ariaValueText !== description) el.ariaValueText = description;
  },engine.playing||drag!=null);

  const tip = drag ?? hover;
  return (
    <div className="seek">
      <span className="seek-time" ref={time}>0:00</span>
      <div
        ref={bar} className={`seek-track ${drag != null ? 'dragging' : ''}`} role="slider" tabIndex={0} aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(duration)}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); setDrag(fraction(e)); }}
        onPointerMove={(e) => { const at = fraction(e); if (e.pointerType === 'mouse') setHover(at); if (drag != null) setDrag(at); }}
        onPointerUp={(e) => { if (drag == null) return; engine.seek(fraction(e) * duration); setDrag(null); }}
        onPointerLeave={() => setHover(null)}
        onPointerCancel={() => { setDrag(null); setHover(null); }}
        onKeyDown={(e) => {
          const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); engine.seek(e.key === 'Home' ? 0 : duration); return; }
          if (!by) return;
          e.preventDefault();
          e.stopPropagation();
          engine.seek(engine.position() + by * (e.shiftKey ? 0.1 : 5));
        }}
      >
        <span className="seek-rail"><span /></span>
        <span className="seek-knob" />
        {tip != null && <TimeTip at={tip} duration={duration} />}
      </div>
      <span className="seek-time">{fmt(duration)}</span>
    </div>
  );
}
