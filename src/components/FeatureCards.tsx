import { type PointerEvent, useEffect, useRef } from 'react';
import { inApp, songPath } from '../lib/router';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void;

const RED = '#e0624f', GOLD = '#eab85a', TEAL = '#4f9ca0', SAGE = '#8fab84', CREAM = '#f6edd7';
const TAU = Math.PI * 2;
const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
const rgba = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;

/** One song as four sheets of glass that lift apart, each carrying its own stem, then settle back into one. */
const apart: Draw = (g, w, h, t) => {
  const open = 0.18 + 0.82 * ease(0.5 - 0.62 * Math.cos(t * 0.85));
  const hw = Math.min(w * 0.4, 150), hh = hw * 0.34, gap = Math.min(h * 0.15, 42) * open;
  const cx = w * 0.5, cy = h * 0.52;
  [SAGE, TEAL, GOLD, RED].forEach((color, i) => {
    const y = cy + (1.5 - i) * gap + Math.sin(t * 1.4 + i) * 2 * open;
    const sheet = () => {
      g.beginPath();
      g.moveTo(cx - hw, y); g.quadraticCurveTo(cx - hw * 0.5, y - hh * 0.55, cx, y - hh);
      g.quadraticCurveTo(cx + hw * 0.5, y - hh * 0.55, cx + hw, y); g.quadraticCurveTo(cx + hw * 0.5, y + hh * 0.55, cx, y + hh);
      g.quadraticCurveTo(cx - hw * 0.5, y + hh * 0.55, cx - hw, y);
    };
    sheet();
    const fill = g.createLinearGradient(cx - hw, y - hh, cx + hw, y + hh);
    fill.addColorStop(0, rgba(color, 0.34)); fill.addColorStop(1, rgba(color, 0.08));
    g.fillStyle = fill; g.fill();
    g.strokeStyle = rgba(color, 0.9); g.lineWidth = 1.2; g.stroke();
    g.save(); sheet(); g.clip();
    g.strokeStyle = color; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath();
    for (let k = -30; k <= 30; k++) {
      const x = cx + (k / 30) * hw * 0.8;
      const a = Math.abs(Math.sin(k * (0.33 + i * 0.11) - t * (2.4 + i * 0.5)) * Math.cos(k * 0.09 + i * 2 + t)) * hh * 0.6 * (1 - Math.abs(k) / 34);
      g.moveTo(x, y - a - 0.5); g.lineTo(x, y + a + 0.5);
    }
    g.stroke(); g.restore();
  });
};

/** A lyric being sung: each word fills as its moment comes, with a ball hopping from one to the next. */
const sing: Draw = (g, w, h, t) => {
  const lines = [['every', 'word', 'lights'], ['right', 'on', 'the', 'beat']];
  const size = Math.min(w * 0.11, 36);
  g.font = `400 ${size}px Anton, Impact, sans-serif`;
  g.textBaseline = 'alphabetic';
  const gap = size * 0.34, each = 0.55;
  const spots: { x: number; y: number; wide: number; word: string }[] = [];
  lines.forEach((line, row) => {
    const widths = line.map((word) => g.measureText(word.toUpperCase()).width);
    let x = (w - widths.reduce((a, b) => a + b, gap * (line.length - 1))) / 2;
    line.forEach((word, i) => { spots.push({ x, y: h * 0.5 + row * size * 1.55, wide: widths[i], word: word.toUpperCase() }); x += widths[i] + gap; });
  });
  const clock = (t / each) % (spots.length + 2);
  const now = Math.floor(clock);
  spots.forEach((s, i) => {
    const sung = ease(clock - i);
    g.fillStyle = rgba(CREAM, 0.22);
    g.fillText(s.word, s.x, s.y);
    if (!sung) return;
    // the colour sweeps across the word; a gradient, not a clip, so the glow is not cut into a box
    const p = Math.min(1, clock - i), colour = i === now ? GOLD : CREAM;
    const sweep = g.createLinearGradient(s.x, 0, s.x + s.wide, 0);
    sweep.addColorStop(0, colour); sweep.addColorStop(p, colour); sweep.addColorStop(p, rgba(colour, 0)); sweep.addColorStop(1, rgba(colour, 0));
    g.fillStyle = sweep;
    if (i === now) { g.shadowColor = rgba(GOLD, 0.8); g.shadowBlur = 18; }
    g.fillText(s.word, s.x, s.y);
    g.shadowBlur = 0;
  });
  // the ball arcs to each word as it starts
  const at = Math.min(now, spots.length - 1), from = spots[Math.max(0, at - 1)], to = spots[at];
  const p = now >= spots.length ? 1 : Math.min(1, (clock - at) * 1.6);
  const x = from.x + from.wide / 2 + (to.x + to.wide / 2 - from.x - from.wide / 2) * p;
  const y = from.y + (to.y - from.y) * p - size * 1.25 - Math.sin(Math.PI * p) * size * 0.9;
  g.fillStyle = RED;
  g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill();
  // the melody, under it all
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    for (let px = 0; px <= w; px += 6) {
      const py = h * 0.2 + Math.sin(px * 0.028 + t * 2 + k) * 9 * Math.sin((Math.PI * px) / w) + Math.sin(px * 0.075 - t * 3) * 4 + k * 7;
      if (px) g.lineTo(px, py); else g.moveTo(px, py);
    }
    g.strokeStyle = rgba(k ? TEAL : GOLD, 0.45); g.lineWidth = 1.4; g.stroke();
  }
};

/** A dial of the whole song, with the needle going round and round the part being practised. */
const loop: Draw = (g, w, h, t) => {
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.33;
  const a = -0.55, b = 1.45, span = b - a;
  const turn = (t / 2.6) % 1, needle = a + turn * span;
  const count = 96;
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const at = (i / count) * TAU - Math.PI;
    const inside = at >= a && at <= b;
    const near = inside ? Math.max(0, 1 - Math.abs(at - needle) * 3.2) : 0;
    const len = 6 + Math.abs(Math.sin(i * 0.9) * Math.sin(i * 0.23 + 1)) * R * 0.3 + near * 14;
    g.strokeStyle = inside ? (at <= needle ? GOLD : rgba(GOLD, 0.45)) : rgba(CREAM, 0.2);
    g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(cx + Math.cos(at) * R, cy + Math.sin(at) * R); g.lineTo(cx + Math.cos(at) * (R + len), cy + Math.sin(at) * (R + len)); g.stroke();
  }
  // the loop itself, with its two ends
  g.strokeStyle = GOLD; g.lineWidth = 1.5;
  g.beginPath(); g.arc(cx, cy, R - 9, a, b); g.stroke();
  [[a, 'A'], [b, 'B']].forEach(([at, label]) => {
    const x = cx + Math.cos(at as number) * (R - 9), y = cy + Math.sin(at as number) * (R - 9);
    g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, 11, 0, TAU); g.fill();
    g.fillStyle = '#15201f'; g.font = '400 13px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label as string, x, y + 1);
  });
  for (let k = 0; k < 16; k++) {
    g.strokeStyle = rgba(RED, 0.8 * (1 - k / 16)); g.lineWidth = 3;
    const end = Math.max(a, needle - k * 0.05);
    g.beginPath(); g.arc(cx, cy, R - 22, Math.max(a, end - 0.05), end); g.stroke();
  }
  g.strokeStyle = CREAM; g.lineWidth = 2;
  g.beginPath(); g.moveTo(cx + Math.cos(needle) * R * 0.34, cy + Math.sin(needle) * R * 0.34); g.lineTo(cx + Math.cos(needle) * (R - 16), cy + Math.sin(needle) * (R - 16)); g.stroke();
  g.fillStyle = CREAM; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `400 ${R * 0.42}px Anton, Impact, sans-serif`;
  g.fillText(`×${(Math.floor(t / 2.6) % 8) + 1}`, cx, cy + 2);
  g.textAlign = 'start'; g.textBaseline = 'alphabetic';
};

/** A canvas that animates only while it can be seen. */
function Scene({ draw, rest }: { draw: Draw; rest: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const g = el.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0, started = 0;
    const paint = (t: number) => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5), w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      draw(g, w, h, t);
    };
    const tick = (now: number) => { started ||= now; paint(rest + (now - started) / 1000); frame = requestAnimationFrame(tick); };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (still) paint(rest); else if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    seen.observe(el);
    return () => { cancelAnimationFrame(frame); seen.disconnect(); };
  }, [draw, rest]);
  return <canvas ref={ref} aria-hidden="true" />;
}

const CARDS = [
  { name: 'Take it apart', line: 'Vocals, drums, bass and the rest, each on its own fader.', draw: apart, rest: 3, hue: RED },
  { name: 'Sing along', line: 'Words that light up exactly when they are sung.', draw: sing, rest: 2.8, hue: GOLD },
  { name: 'Loop the hard part', line: 'Mark A and B, slow it down, and go again.', draw: loop, rest: 1.7, hue: TEAL },
];

/** The card leans towards the pointer and catches the light where it is. */
function lean(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return;
  const el = e.currentTarget, r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  el.style.setProperty('--x', `${x * 100}%`);
  el.style.setProperty('--y', `${y * 100}%`);
  el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 6}deg) rotateY(${(x - 0.5) * 8}deg)`;
}

export function FeatureCards({ slug, onOpen }: { slug: string; onOpen: (slug: string) => void }) {
  return (
    <section className="feats" aria-label="What you can do">
      {CARDS.map((c) => (
        <a key={c.name} className="feat reveal" href={songPath(slug)} style={{ ['--hue' as string]: c.hue }}
          onClick={(e) => inApp(e, () => onOpen(slug))} onPointerMove={lean} onPointerLeave={(e) => { e.currentTarget.style.transform = ''; }}>
          <Scene draw={c.draw} rest={c.rest} />
          <span className="feat-text">
            <strong>{c.name}</strong>
            <span>{c.line}</span>
          </span>
          <span className="feat-go" aria-hidden="true">↗</span>
        </a>
      ))}
    </section>
  );
}
