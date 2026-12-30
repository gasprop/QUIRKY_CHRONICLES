/**
 * The engraving behind the last poster of the home page, and how it dances. The fine line work is painted once into
 * a few sprites (again only if the size changes); each frame only turns, scales and stacks them, and redraws the
 * light strokes that follow the music: the rays, the music paper, the ring of bars and the ridges of sound.
 */
const INK = '#0e1918', CREAM = '233,226,207', GOLD = '217,164,65', RED = '176,68,47', TEAL = '71,139,142';
const TAU = Math.PI * 2;
const ROWS = 30, HISTORY = 0.045; // seconds between one ridge and the one behind it

/** What is sounding right now, each 0 … 1. `idle` music is the slow breathing of the poster when nothing plays. */
export interface Sound { drums: number; bass: number; vocals: number; other: number; playing: boolean }

type Draw = (g: OffscreenCanvasRenderingContext2D) => void;

export function createFinale(canvas: OffscreenCanvas) {
  const g = canvas.getContext('2d')!;
  let frame: ((time: number) => void) | null = null;
  let travel = 0, spin = 0, last = 0, pushed = 0, beat = 0, usual = 0, hitAt = 0;
  const now = { drums: 0, bass: 0, vocals: 0, other: 0 };
  const history = new Array<number>(ROWS).fill(0);
  let rings: { born: number; power: number }[] = [];

  function resize(W: number, H: number, devicePixelRatio: number) {
    const dpr = Math.min(W < 700 ? 1.5 : 1.15, devicePixelRatio || 1); // fine lines lose little, and every pixel is redrawn
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const narrow = W < 700;
    const cx = W / 2, cy = H * (narrow ? 0.46 : 0.42);
    const R = Math.min(W * (narrow ? 0.4 : 0.27), H * 0.34); // the sun behind his head

    /** Paints once, off screen, in page units. */
    const sprite = (w: number, h: number, paint: Draw) => {
      const c = new OffscreenCanvas(Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)));
      // Rasterize these static engravings once. The animated canvas reuses
      // their bitmaps without compiling a new GPU pipeline while scrolling.
      const p = c.getContext('2d', { willReadFrequently: true })!;
      p.scale(dpr, dpr);
      paint(p);
      return c;
    };
    const style = (p: OffscreenCanvasRenderingContext2D, colour: string, alpha: number, width = 0.7) => { p.strokeStyle = `rgba(${colour},${alpha})`; p.lineWidth = width; };
    const circle = (p: OffscreenCanvasRenderingContext2D, x: number, y: number, r: number) => { p.beginPath(); p.arc(x, y, r, 0, TAU); };

    // lace, as engraved on banknotes: one wavy ring drawn again and again, a little turned each time
    const lace = (p: OffscreenCanvasRenderingContext2D, x: number, y: number, r: number, depth: number, lobes: number, turns: number, colour: string, alpha: number) => {
      style(p, colour, alpha, 0.6);
      for (let k = 0; k < turns; k++) {
        p.beginPath();
        for (let i = 0; i <= 540; i++) {
          const a = (i / 540) * TAU, d = r + depth * Math.sin(lobes * a + (k / turns) * TAU) + depth * 0.35 * Math.sin(lobes * 3 * a - (k / turns) * TAU);
          p[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
        }
        p.stroke();
      }
    };
    /** A square sprite centred on its own middle. */
    const round = (r: number, paint: (p: OffscreenCanvasRenderingContext2D, c: number) => void) => ({ r, image: sprite(r * 2, r * 2, (p) => paint(p, r)) });

    const sky = sprite(W, H, (p) => {
      const night = p.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
      night.addColorStop(0, '#24403c'); night.addColorStop(0.45, '#142624'); night.addColorStop(1, INK);
      p.fillStyle = night;
      p.fillRect(0, 0, W, H);
      for (let i = 0; i < (W * H) / 1700; i++) {
        p.fillStyle = `rgba(${random() < 0.12 ? GOLD : CREAM},${0.1 + random() * 0.55})`;
        circle(p, random() * W, random() * H, random() * random() * 1.4 + 0.2);
        p.fill();
      }
    });
    const twinkles = Array.from({ length: narrow ? 40 : 90 }, () => ({ x: random() * W, y: random() * H * 0.68, r: random() * 2 + 0.8, at: random() * TAU, gold: random() < 0.4 }));

    const inner = round(R * 1.5, (p, c) => lace(p, c, c, R * 1.34, R * 0.11, 24, 14, GOLD, 0.42));
    const middle = round(R * 1.72, (p, c) => lace(p, c, c, R * 1.62, R * 0.07, 48, 8, CREAM, 0.26));
    const outer = round(R * 2.14, (p, c) => {
      lace(p, c, c, R * 1.9, R * 0.045, 72, 5, TEAL, 0.42);
      for (const [r, a] of [[1.18, 0.5], [1.5, 0.25], [1.76, 0.3], [2.03, 0.18]]) { style(p, GOLD, a, 1); circle(p, c, c, R * r); p.stroke(); }
      for (let i = 0; i < 120; i++) { // beads
        const a = (i / 120) * TAU;
        p.fillStyle = `rgba(${GOLD},${i % 5 ? 0.45 : 0.9})`;
        circle(p, c + Math.cos(a) * R * 2.09, c + Math.sin(a) * R * 2.09, i % 5 ? 1.1 : 2.4);
        p.fill();
      }
    });
    // the sun is a record
    const sun = round(R + 2, (p, c) => {
      const warm = p.createLinearGradient(c, c - R, c, c + R);
      warm.addColorStop(0, '#e9bd5c'); warm.addColorStop(0.55, '#c4672f'); warm.addColorStop(1, '#7c2a20');
      p.fillStyle = warm;
      circle(p, c, c, R);
      p.fill();
      for (let r = R * 0.22; r < R * 0.985; r += 3.4) { style(p, '14,25,24', 0.1 + random() * 0.28, 0.9); circle(p, c, c, r); p.stroke(); }
      style(p, CREAM, 0.8, 2); circle(p, c, c, R); p.stroke();
    });
    const shine = round(R, (p, c) => { // light across the grooves, which shows the record turning
      for (let i = 0; i < 2; i++) {
        const beam = p.createConicGradient(-2.2 + i * Math.PI, c, c);
        beam.addColorStop(0, `rgba(${CREAM},0)`); beam.addColorStop(0.06, `rgba(${CREAM},.24)`); beam.addColorStop(0.12, `rgba(${CREAM},0)`); beam.addColorStop(1, `rgba(${CREAM},0)`);
        p.fillStyle = beam;
        circle(p, c, c, R);
        p.fill();
      }
    });
    // two smaller rosettes turn at the sides
    const side = Math.min(W * 0.085, H * 0.15);
    const wheel = round(side * 1.5, (p, c) => {
      style(p, CREAM, 0.46, 0.6);
      p.beginPath();
      for (let i = 0; i <= 2600; i++) { // a spirograph curve
        const t = (i / 2600) * TAU * 21, a = 1, b = 21 / 55, d = 0.72;
        const px = (a - b) * Math.cos(t) + d * b * Math.cos(((a - b) / b) * t), py = (a - b) * Math.sin(t) - d * b * Math.sin(((a - b) / b) * t);
        p[i ? 'lineTo' : 'moveTo'](c + px * side * 1.1, c + py * side * 1.1);
      }
      p.stroke();
      lace(p, c, c, side * 1.18, side * 0.09, 18, 9, GOLD, 0.52);
      for (const k of [1.34, 1.42]) { style(p, GOLD, 0.4, 0.8); circle(p, c, c, side * k); p.stroke(); }
    });

    // two rivers of music paper, with their notes
    const staves = [
      { y: [0.78, 0.3, 0.9, 0.22], colour: CREAM, phase: 0, way: 1 },
      { y: [0.2, 0.72, 0.34, 0.72], colour: GOLD, phase: 2, way: -1 },
    ].map((s) => ({
      ...s,
      notes: (() => {
        const notes: { t: number; line: number; flag: boolean }[] = [];
        for (let t = 0.03; t < 0.98; t += 0.028 + random() * 0.03) notes.push({ t, line: Math.floor(random() * 5) - 2, flag: random() < 0.3 });
        return notes;
      })(),
    }));
    // ridges of sound along the foot
    const top = H * 0.69;
    const ridges = Array.from({ length: ROWS }, () => ({
      peaks: Array.from({ length: 9 }, () => ({ at: random() < 0.5 ? random() * 0.34 : 0.66 + random() * 0.34, h: random() * random() * 70 + 8, w: 0.006 + random() * 0.018 })),
      grain: Array.from({ length: Math.ceil((W + 20) / 6) + 1 }, () => random()),
    }));
    // each ridge's resting outline is worked out once; the music only scales it
    const shapes = ridges.map(({ peaks, grain }, row) => grain.map((rough, i) => {
      const t = (i * 6 - 10) / W;
      return { lift: peaks.reduce((sum, p) => sum + p.h * Math.exp(-(((t - p.at) / p.w) ** 2)), 0), base: Math.sin(t * 37 + row) * 1.6 + rough * 2.2, rough };
    }));

    const put = (s: { r: number; image: OffscreenCanvas }, x: number, y: number, turn: number, scale = 1) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.drawImage(s.image, -s.r * scale, -s.r * scale, s.r * 2 * scale, s.r * 2 * scale);
      g.restore();
    };

    frame = (time) => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.drawImage(sky, 0, 0, W, H);
      const { drums, bass, vocals, other } = now;

      for (const t of twinkles) {
        const glow = 0.5 + 0.5 * Math.sin(time / 420 + t.at);
        g.fillStyle = `rgba(${t.gold ? GOLD : CREAM},${glow * (0.45 + other * 0.55)})`;
        const r = t.r * (0.5 + glow * 0.5 + beat * 0.9);
        g.beginPath(); g.moveTo(t.x, t.y - r * 2); g.lineTo(t.x + r * 0.45, t.y); g.lineTo(t.x, t.y + r * 2); g.lineTo(t.x - r * 0.45, t.y); g.fill();
        g.fillRect(t.x - r * 2, t.y - 0.4, r * 4, 0.8);
      }

      // rays that swing round and flare on the beat
      const far = Math.hypot(W, H);
      for (const [every, alpha, width] of [[4, 0.14 + beat * 0.32, 1.1], [1, 0.05 + other * 0.1, 0.6]]) {
        style(g, GOLD, alpha, width);
        g.beginPath();
        for (let i = 0; i < 200; i += every) {
          const a = (i / 200) * TAU + spin * 0.12;
          g.moveTo(cx + Math.cos(a) * R * 1.5, cy + Math.sin(a) * R * 1.5);
          g.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far);
        }
        g.stroke();
      }

      put(outer, cx, cy, spin * 0.1, 1 + vocals * 0.05);
      put(middle, cx, cy, -spin * 0.17, 1 + other * 0.07);
      put(inner, cx, cy, spin * 0.25, 1 + bass * 0.11);

      // a drum hit sends a ring across the sky
      rings = rings.filter((r) => time - r.born < 1100);
      for (const r of rings) {
        const age = (time - r.born) / 1100;
        style(g, CREAM, (1 - age) * r.power * 0.7, 1 + (1 - age) * 5 * r.power);
        circle(g, cx, cy, R * (1 + age * 1.6));
        g.stroke();
      }

      // a ring of level bars round the sun
      const bars = narrow ? 72 : 120;
      for (const [colour, level, from] of [[GOLD, vocals, 0], [RED, bass, 1], [TEAL, other, 2]] as const) {
        style(g, colour === TEAL ? '110,190,190' : colour === RED ? '214,90,64' : colour, 0.95, narrow ? 2 : 3);
        g.beginPath();
        for (let i = from; i < bars; i += 3) {
          const a = (i / bars) * TAU - spin * 0.2;
          const wave = 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + time / 150) * Math.sin(i * 0.31 - time / 370));
          const r0 = R * (1.04 + bass * 0.03), len = 3 + wave * level * R * 0.36;
          g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
          g.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
        }
        g.stroke();
      }

      const swell = 1 + bass * 0.05;
      put(sun, cx, cy, 0, swell);
      put(shine, cx, cy, spin, swell);

      if (!narrow) for (const [x, way, level] of [[W * 0.12, 1, bass], [W * 0.88, -1, drums]] as const) {
        const y = H * 0.44, grow = 1 + level * 0.16;
        put(wheel, x, y, spin * way * 0.6, grow);
        g.fillStyle = `rgb(${RED})`; circle(g, x, y, side * 0.2 * (1 + beat * 0.45)); g.fill();
        style(g, CREAM, 0.9, 1.2); g.stroke(); circle(g, x, y, 3); g.stroke();
      }

      // music paper ripples with the voice, and its notes travel with the band
      for (const s of staves) {
        const at = (t: number) => {
          const u = 1 - t, [a, b, c, d] = s.y;
          const wave = Math.sin(t * 24 - time / 170 * s.way + s.phase) * vocals * 16 * Math.sin(t * Math.PI);
          return [-40 + (W + 80) * t, H * (u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d) + wave] as const;
        };
        const spread = (t: number) => (4 + 5 * Math.abs(Math.sin(t * 5 + s.phase))) * (1 + vocals * 0.45);
        const points = Array.from({ length: 101 }, (_, i) => [...at(i / 100), spread(i / 100)] as const);
        style(g, s.colour, 0.45 + vocals * 0.3, 0.9);
        g.beginPath();
        for (let n = -2; n <= 2; n++) points.forEach(([x, y, gap], i) => g[i ? 'lineTo' : 'moveTo'](x, y + n * gap));
        g.stroke();
        g.fillStyle = `rgba(${s.colour},.95)`;
        style(g, s.colour, 0.95, 1.6);
        s.notes.forEach((note, i) => {
          const t = (((note.t + travel * s.way) % 1) + 1) % 1;
          const [x, line] = at(t), size = 1 + (i % 3 === 0 ? drums : other) * 0.5;
          const y = line + note.line * spread(t) - (i % 2 ? beat : vocals) * 14;
          g.beginPath(); g.ellipse(x, y, 5 * size, 3.6 * size, -0.4, 0, TAU); g.fill();
          g.beginPath(); g.moveTo(x + 4.4 * size, y - 1); g.lineTo(x + 4.4 * size, y - 24 * size);
          if (note.flag) g.quadraticCurveTo(x + 15 * size, y - 18 * size, x + 11 * size, y - 8 * size);
          g.stroke();
        });
      }

      // the mountains: the front ridge is this instant, each one behind it a moment ago, so every beat rolls away
      g.fillStyle = INK;
      for (let row = 0; row < ROWS; row++) {
        const y = top + ((H - top + 30) * row) / ROWS;
        const loud = history[ROWS - 1 - row];
        const tall = 0.28 + loud * 2.1;
        g.beginPath();
        g.moveTo(-10, H + 80);
        shapes[row].forEach((p, i) => g.lineTo(i * 6 - 10, y - p.lift * tall - p.base - loud * 16 * p.rough));
        g.lineTo(W + 10, H + 80);
        g.fill();
        style(g, row % 7 === 3 ? RED : row % 11 === 5 ? TEAL : loud > 0.55 ? GOLD : CREAM, Math.min(1, 0.16 + (row / ROWS) * 0.42 + loud * 0.3), 0.9 + loud * 0.7);
        g.stroke();
      }
    };
  }

  /** Moves the scene on to `time` (ms) and draws it. Levels rise at once and fall gently, so hits read as hits. */
  function draw(time: number, sound: Sound) {
    if (!frame) return;
    const dt = Math.min(0.05, last ? Math.max(0, time - last) / 1000 : 0.016);
    last = time;
    for (const key of ['drums', 'bass', 'vocals', 'other'] as const) now[key] += (sound[key] - now[key]) * (1 - Math.pow(sound[key] > now[key] ? .4 : .86,dt*60));
    if (sound.playing && sound.drums > 0.22 && sound.drums - usual > 0.12 && time - hitAt > 180) {
      hitAt = time;
      beat = 1;
      rings.push({ born: time, power: sound.drums });
    }
    usual += (sound.drums - usual) * (1 - Math.pow(.8,dt*60));
    beat *= Math.exp(-dt * 7);
    spin += dt * (sound.playing ? 0.25 + now.other * 0.9 : 0.08);
    travel += dt * (sound.playing ? 0.012 + now.other * 0.05 : 0.004);
    const loud = Math.max(sound.drums, sound.bass * 0.85, sound.vocals * 0.8, sound.other * 0.7);
    for (pushed += dt; pushed >= HISTORY; pushed -= HISTORY) { history.shift(); history.push(loud); }
    frame(time);
  }

  return { resize, draw, get beat() { return beat; }, get bass() { return now.bass; } };
}
