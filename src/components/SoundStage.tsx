import { useEffect, useRef } from 'react';
import { nowPlaying } from '../lib/nowPlaying';

const RED = '#a43d30', MUSTARD = '#c48a1c', TEAL = '#24565a', FOREST = '#3f5540', INK = '#1c2b29';
const STEMS = [RED, MUSTARD, TEAL, FOREST];
const TAU = Math.PI * 2;

/** A repeatable scatter, so the composition is the same every visit. */
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/** A quaver (or a beamed pair) drawn around 0,0. */
function note(g: CanvasRenderingContext2D, pair: boolean, size: number) {
  const head = (x: number, y: number) => { g.beginPath(); g.ellipse(x, y, size * 0.34, size * 0.25, -0.4, 0, TAU); g.fill(); };
  const stem = (x: number, y: number) => { g.moveTo(x + size * 0.3, y); g.lineTo(x + size * 0.3, y - size); };
  g.lineWidth = size * 0.11;
  g.lineCap = 'round';
  head(0, 0);
  g.beginPath(); stem(0, 0);
  if (pair) {
    stem(size * 0.75, -size * 0.18);
    g.moveTo(size * 0.3, -size); g.lineTo(size * 1.05, -size * 1.18);
    g.stroke();
    head(size * 0.75, -size * 0.18);
  } else {
    g.moveTo(size * 0.3, -size); g.quadraticCurveTo(size * 0.85, -size * 0.75, size * 0.6, -size * 0.3);
    g.stroke();
  }
}

/**
 * The music behind the front page: four stem ribbons, a turning record of grooves, a ring of level bars and notes in orbit.
 * It follows the song that is playing; when nothing is, it keeps its own slow beat. Press the page for a ripple.
 */
export function SoundStage() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current!;
    const hero = el.parentElement!;
    const g = el.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, frame = 0, visible = true, level = 0.4, spin = 0, clock = 0, last = 0;
    let px = 0, py = 0, tx = 0, ty = 0;
    let ripples: { x: number; y: number; at: number }[] = [];

    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.75);
      w = el.clientWidth; h = el.clientHeight;
      el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (still) draw(0);
    };

    /** How loud it is right now, and how hard the beat is hitting. */
    const listen = (t: number) => {
      const playing = nowPlaying.current;
      if (playing?.engine.playing) {
        const { engine, peaks } = playing;
        const at = peaks?.length && engine.duration ? Math.floor((engine.position() / engine.duration) * peaks.length) : -1;
        return { loud: at >= 0 ? Math.min(1, (peaks![at] ?? 0) * 1.15) : 0.55, live: true };
      }
      const beat = Math.pow(1 - ((t * 1.6) % 1), 3); // 96 to the minute
      return { loud: 0.22 + beat * 0.3 + Math.sin(t * 0.7) * 0.08, live: false };
    };

    function draw(now: number) {
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      const { loud, live } = listen(clock);
      level += (loud - level) * Math.min(1, dt * 12);
      clock += dt;
      spin += dt * (0.05 + level * (live ? 0.3 : 0.1));
      px += (tx - px) * 0.05; py += (ty - py) * 0.05;

      g.clearRect(0, 0, w, h);
      const narrow = w < 700;
      const cx = w / 2 + px * 14, cy = h * (narrow ? 0.5 : 0.47) + py * 10;
      const R = Math.min(narrow ? w * 0.46 : w * 0.25, h * 0.4);

      // a halo of warm light
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, R * 2);
      glow.addColorStop(0, `rgba(234,184,90,${0.28 + level * 0.22})`);
      glow.addColorStop(1, 'rgba(234,184,90,0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);

      // four stems, running across the page
      STEMS.forEach((color, s) => {
        for (let strand = 0; strand < 3; strand++) {
          g.beginPath();
          for (let x = 0; x <= w + 8; x += 8) {
            const edge = Math.sin((Math.PI * x) / w);
            const swell = 1 + 1.6 * Math.exp(-(((x - cx) / (w * 0.22)) ** 2));
            const y = cy + (s - 1.5) * R * 0.34 + py * s * 3 + edge * swell * (8 + level * 34) *
              (Math.sin(x * (0.008 + s * 0.0021) + clock * (1.1 + s * 0.35) + strand * 0.5) + 0.45 * Math.sin(x * 0.023 - clock * (2 + s * 0.2) + s * 2));
            if (x) g.lineTo(x, y); else g.moveTo(x, y);
          }
          g.strokeStyle = color;
          g.globalAlpha = strand ? 0.16 : 0.55;
          g.lineWidth = strand ? 1 : 2;
          g.stroke();
        }
      });

      // grooves of a record that turns faster with the music
      g.save();
      g.translate(cx, cy);
      g.strokeStyle = INK;
      for (let i = 0; i < 13; i++) {
        const r = R * (0.34 + i * 0.047);
        g.globalAlpha = i % 4 === 0 ? 0.3 : 0.14;
        g.lineWidth = i % 4 === 0 ? 1.6 : 1;
        for (let a = 0; a < 3; a++) {
          const from = spin * (i % 2 ? 1 : -0.6) * (1 + i * 0.05) + (a * TAU) / 3 + hash(i * 7 + a);
          g.beginPath();
          g.arc(0, 0, r, from, from + 0.7 + hash(i * 13 + a) * 1.2);
          g.stroke();
        }
      }

      // the ring of level bars, coloured by stem, with a dot riding above each
      const bars = narrow ? 96 : 160;
      g.lineCap = 'round';
      for (let i = 0; i < bars; i++) {
        const a = (i / bars) * TAU - Math.PI / 2 + spin * 0.25;
        const mirror = Math.abs((i / bars) * 2 - 1);
        const wave = Math.abs(Math.sin(mirror * 17 + clock * 3.1) * Math.sin(mirror * 41 - clock * 1.7) + 0.35 * Math.sin(mirror * 7 + clock * 5));
        const len = 4 + wave * (10 + level * R * 0.34);
        const r0 = R * 1.02 * (1 + level * 0.025);
        const cos = Math.cos(a), sin = Math.sin(a);
        g.strokeStyle = g.fillStyle = STEMS[Math.floor((i / bars) * 4)];
        g.globalAlpha = 0.75;
        g.lineWidth = Math.max(2, (TAU * r0) / bars - 3.5);
        g.beginPath(); g.moveTo(cos * r0, sin * r0); g.lineTo(cos * (r0 + len), sin * (r0 + len)); g.stroke();
        g.globalAlpha = 0.45;
        g.beginPath(); g.arc(cos * (r0 + len + 9 + level * 6), sin * (r0 + len + 9 + level * 6), 1.4, 0, TAU); g.fill();
      }

      // a compass of fine ticks
      g.strokeStyle = INK;
      g.lineWidth = 1;
      g.globalAlpha = 0.28;
      for (let i = 0; i < 240; i++) {
        const a = (i / 240) * TAU - spin * 0.4;
        const r = R * 1.56, long = i % 10 === 0 ? 11 : 4;
        g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * (r + long), Math.sin(a) * (r + long)); g.stroke();
      }

      // notes on tilted orbits, each leaving a tail
      for (let i = 0; i < (narrow ? 8 : 14); i++) {
        const tilt = -0.35 + hash(i) * 0.7;
        const rx = R * (1.25 + hash(i + 20) * (narrow ? 0.35 : 0.95)), ry = rx * (0.38 + hash(i + 40) * 0.3);
        const speed = (0.1 + hash(i + 60) * 0.14) * (i % 2 ? 1 : -1);
        const where = (a: number) => {
          const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
          return [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)] as const;
        };
        const a = hash(i + 80) * TAU + clock * speed + spin * speed;
        g.fillStyle = g.strokeStyle = i % 5 === 4 ? INK : STEMS[i % 4];
        for (let k = 1; k < 14; k++) {
          const [x, y] = where(a - k * 0.035 * Math.sign(speed));
          g.globalAlpha = 0.32 * (1 - k / 14);
          g.beginPath(); g.arc(x, y, 2.4 * (1 - k / 18), 0, TAU); g.fill();
        }
        const [x, y] = where(a);
        g.save();
        g.translate(x, y);
        g.rotate(Math.sin(clock * 2 + i) * 0.22);
        g.globalAlpha = 0.85;
        note(g, i % 3 === 0, (narrow ? 14 : 19) + hash(i + 5) * 8 + level * 6);
        g.restore();
      }
      g.restore();

      ripples = ripples.filter((r) => clock - r.at < 1.6);
      for (const r of ripples) {
        for (let k = 0; k < 4; k++) {
          const age = clock - r.at - k * 0.12;
          if (age <= 0) continue;
          g.globalAlpha = Math.max(0, 0.7 - age / 1.6);
          g.strokeStyle = STEMS[k];
          g.lineWidth = 3 - k * 0.5;
          g.beginPath(); g.arc(r.x, r.y, age * 190, 0, TAU); g.stroke();
        }
      }
      g.globalAlpha = 1;
    }

    const tick = (now: number) => { draw(now); frame = requestAnimationFrame(tick); };
    const run = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && !still) frame = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => { const r = hero.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5; };
    const press = (e: PointerEvent) => { const r = el.getBoundingClientRect(); ripples.push({ x: e.clientX - r.left, y: e.clientY - r.top, at: clock }); };
    const resize = new ResizeObserver(size);
    resize.observe(el);
    // no work while scrolled past it
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); });
    seen.observe(el);
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerdown', press);
    size();
    run();
    return () => { cancelAnimationFrame(frame); resize.disconnect(); seen.disconnect(); hero.removeEventListener('pointermove', move); hero.removeEventListener('pointerdown', press); };
  }, []);

  return <canvas ref={canvas} className="soundstage" aria-hidden="true" />;
}
