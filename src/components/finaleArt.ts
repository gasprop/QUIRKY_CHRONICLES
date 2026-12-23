/**
 * The engraving behind the last poster of the home page. It is thousands of fine strokes, so it is painted once onto
 * a canvas (again only if the size changes): scrolling over it costs no more than scrolling over a photograph.
 */
const INK = '#0e1918', PAPER = '#e3ddcd', CREAM = '233,226,207', GOLD = '217,164,65', RED = '176,68,47', TEAL = '71,139,142';
const TAU = Math.PI * 2;

export function paintFinale(canvas: HTMLCanvasElement, W: number, H: number) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const g = canvas.getContext('2d')!;
  g.scale(dpr, dpr);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const line = (colour: string, alpha: number, width = 0.7) => { g.strokeStyle = `rgba(${colour},${alpha})`; g.lineWidth = width; };
  const circle = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  const narrow = W < 700;
  const cx = W / 2, cy = H * (narrow ? 0.46 : 0.4);
  const R = Math.min(W * (narrow ? 0.4 : 0.27), H * 0.34); // the sun behind his head

  // night, warmest behind him
  const sky = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
  sky.addColorStop(0, '#24403c'); sky.addColorStop(0.45, '#142624'); sky.addColorStop(1, INK);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  for (let i = 0; i < (W * H) / 1700; i++) {
    g.fillStyle = `rgba(${random() < 0.12 ? GOLD : CREAM},${0.1 + random() * 0.55})`;
    circle(random() * W, random() * H, random() * random() * 1.4 + 0.2);
    g.fill();
  }

  // rays
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * TAU, far = Math.hypot(W, H);
    line(GOLD, i % 4 === 0 ? 0.17 : 0.07, i % 4 === 0 ? 1 : 0.6);
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * R * 1.5, cy + Math.sin(a) * R * 1.5);
    g.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far);
    g.stroke();
  }

  // lace, as engraved on banknotes: one wavy ring drawn again and again, a little turned each time
  const lace = (x: number, y: number, r: number, depth: number, lobes: number, turns: number, colour: string, alpha: number) => {
    line(colour, alpha, 0.55);
    for (let k = 0; k < turns; k++) {
      g.beginPath();
      for (let i = 0; i <= 540; i++) {
        const a = (i / 540) * TAU, d = r + depth * Math.sin(lobes * a + (k / turns) * TAU) + depth * 0.35 * Math.sin(lobes * 3 * a - (k / turns) * TAU);
        g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
      }
      g.stroke();
    }
  };
  lace(cx, cy, R * 1.34, R * 0.11, 24, 14, GOLD, 0.34);
  lace(cx, cy, R * 1.62, R * 0.07, 48, 8, CREAM, 0.2);
  lace(cx, cy, R * 1.9, R * 0.045, 72, 5, TEAL, 0.32);
  for (const [r, a] of [[1.18, 0.5], [1.5, 0.25], [1.76, 0.3], [2.03, 0.18]]) { line(GOLD, a, 1); circle(cx, cy, R * r); g.stroke(); }
  for (let i = 0; i < 120; i++) { // beads
    const a = (i / 120) * TAU;
    g.fillStyle = `rgba(${GOLD},${i % 5 ? 0.45 : 0.9})`;
    circle(cx + Math.cos(a) * R * 2.09, cy + Math.sin(a) * R * 2.09, i % 5 ? 1.1 : 2.4);
    g.fill();
  }

  // the sun is a record
  const sun = g.createLinearGradient(cx, cy - R, cx, cy + R);
  sun.addColorStop(0, '#e9bd5c'); sun.addColorStop(0.55, '#c4672f'); sun.addColorStop(1, '#7c2a20');
  g.fillStyle = sun;
  circle(cx, cy, R);
  g.fill();
  for (let r = R * 0.22; r < R * 0.985; r += 3.4) { line('14,25,24', 0.1 + random() * 0.28, 0.9); circle(cx, cy, r); g.stroke(); }
  for (let i = 0; i < 2; i++) { // light across the grooves
    const shine = g.createConicGradient(-2.2 + i * Math.PI, cx, cy);
    shine.addColorStop(0, `rgba(${CREAM},0)`); shine.addColorStop(0.06, `rgba(${CREAM},.2)`); shine.addColorStop(0.12, `rgba(${CREAM},0)`); shine.addColorStop(1, `rgba(${CREAM},0)`);
    g.fillStyle = shine;
    circle(cx, cy, R);
    g.fill();
  }
  line(CREAM, 0.8, 2); circle(cx, cy, R); g.stroke();

  // two smaller rosettes hang at the sides
  if (!narrow) for (const [x, turn] of [[W * 0.12, 1], [W * 0.88, -1]]) {
    const y = H * 0.44, r = Math.min(W * 0.085, H * 0.15);
    line(CREAM, 0.42, 0.55);
    g.beginPath();
    for (let i = 0; i <= 2600; i++) { // a spirograph curve
      const t = (i / 2600) * TAU * 21, a = 1, b = 21 / 55, d = 0.72;
      const px = (a - b) * Math.cos(t) + d * b * Math.cos(((a - b) / b) * t), py = (a - b) * Math.sin(t) - d * b * Math.sin(((a - b) / b) * t);
      g[i ? 'lineTo' : 'moveTo'](x + px * r * 1.1 * turn, y + py * r * 1.1);
    }
    g.stroke();
    lace(x, y, r * 1.18, r * 0.09, 18, 9, GOLD, 0.45);
    for (const k of [1.34, 1.42]) { line(GOLD, 0.4, 0.8); circle(x, y, r * k); g.stroke(); }
    g.fillStyle = `rgb(${RED})`; circle(x, y, r * 0.2); g.fill();
    line(CREAM, 0.9, 1.2); circle(x, y, r * 0.2); g.stroke(); circle(x, y, 3); g.stroke();
    line(GOLD, 0.5, 0.8); // on a thread from the frame
    g.beginPath(); g.moveTo(x, 34); g.lineTo(x, y - r * 1.42); g.stroke();
  }

  // two rivers of music paper, with their notes
  const staff = (y0: number, y1: number, y2: number, y3: number, colour: string, phase: number) => {
    const at = (t: number) => {
      const u = 1 - t;
      return [-40 + (W + 80) * t, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3] as const;
    };
    const spread = (t: number) => 4 + 5 * Math.abs(Math.sin(t * 5 + phase));
    for (let n = -2; n <= 2; n++) {
      line(colour, 0.55, 0.9);
      g.beginPath();
      for (let i = 0; i <= 160; i++) { const [x, y] = at(i / 160); g[i ? 'lineTo' : 'moveTo'](x, y + n * spread(i / 160)); }
      g.stroke();
    }
    g.fillStyle = `rgba(${colour},.95)`;
    line(colour, 0.95, 1.6);
    for (let t = 0.03; t < 0.98; t += 0.028 + random() * 0.03) {
      const [x, y0n] = at(t), y = y0n + (Math.floor(random() * 5) - 2) * spread(t);
      g.beginPath(); g.ellipse(x, y, 5, 3.6, -0.4, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(x + 4.4, y - 1); g.lineTo(x + 4.4, y - 24);
      if (random() < 0.3) g.quadraticCurveTo(x + 15, y - 18, x + 11, y - 8);
      g.stroke();
    }
  };
  staff(H * 0.78, H * 0.3, H * 0.9, H * 0.22, CREAM, 0);
  staff(H * 0.2, H * 0.72, H * 0.34, H * 0.72, GOLD, 2);

  // ridges of sound along the foot, each hiding the one behind
  const rows = 34, top = H * 0.7;
  for (let row = 0; row < rows; row++) {
    const y = top + ((H - top + 30) * row) / rows;
    const peaks = Array.from({ length: 9 }, () => ({ at: random() < 0.5 ? random() * 0.34 : 0.66 + random() * 0.34, h: random() * random() * 70 + 6, w: 0.006 + random() * 0.018 }));
    g.beginPath();
    g.moveTo(-10, H + 80);
    for (let x = -10; x <= W + 10; x += 4) {
      const t = x / W;
      const lift = peaks.reduce((sum, p) => sum + p.h * Math.exp(-(((t - p.at) / p.w) ** 2)), 0);
      g.lineTo(x, y - lift - Math.sin(t * 37 + row) * 1.6 - random() * 2.2);
    }
    g.lineTo(W + 10, H + 80);
    g.fillStyle = INK;
    g.fill();
    line(row % 7 === 3 ? RED : row % 11 === 5 ? TEAL : CREAM, 0.16 + (row / rows) * 0.45, 0.9);
    g.stroke();
  }

  // a map-maker's frame, with a rose in each corner
  const m = narrow ? 10 : 18;
  line(GOLD, 0.75, 1.4); g.strokeRect(m, m + 14, W - m * 2, H - m * 2 - 14);
  line(GOLD, 0.35, 0.7); g.strokeRect(m + 7, m + 21, W - m * 2 - 14, H - m * 2 - 28);
  for (let x = m + 7; x < W - m - 7; x += 9) { line(GOLD, 0.5, 0.7); g.beginPath(); g.moveTo(x, m + 14); g.lineTo(x, m + ((x - m) % 45 < 9 ? 21 : 18)); g.stroke(); }
  for (const [x, y] of [[m + 7, m + 21], [W - m - 7, m + 21], [m + 7, H - m - 7], [W - m - 7, H - m - 7]]) {
    g.fillStyle = INK; circle(x, y, 19); g.fill();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, r = i % 4 === 0 ? 22 : i % 2 === 0 ? 15 : 9;
      g.fillStyle = i % 2 ? `rgb(${RED})` : `rgb(${GOLD})`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a - 0.2) * 5, y + Math.sin(a - 0.2) * 5); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a + 0.2) * 5, y + Math.sin(a + 0.2) * 5); g.fill();
    }
  }

  // the paper of the page, torn away along the top
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 16);
  for (let x = 0; x <= W + 8; x += 7) g.lineTo(x, 12 + Math.sin(x / 61) * 4 + random() * 9);
  g.lineTo(W, 0);
  g.fillStyle = PAPER;
  g.fill();
}
