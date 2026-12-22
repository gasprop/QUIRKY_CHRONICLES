/** The camera and the furniture. World units: the table has radius 1 and its top is at height 0; +z is away from us. */
export interface Camera { yaw: number; pitch: number; unit: number; cx: number; cy: number }
export interface Point { x: number; y: number; s: number; d: number }

const FAR = 7;

export function project(c: Camera, x: number, y: number, z: number): Point {
  const X = x * Math.cos(c.yaw) + z * Math.sin(c.yaw), Z = z * Math.cos(c.yaw) - x * Math.sin(c.yaw);
  const up = y * Math.cos(c.pitch) + Z * Math.sin(c.pitch), d = Z * Math.cos(c.pitch) - y * Math.sin(c.pitch);
  const s = FAR / (FAR + d);
  return { x: c.cx + X * s * c.unit, y: c.cy - up * s * c.unit, s, d };
}

const INK = '#1c2b29', CREAM = '#f3efe4';
type V = [number, number, number];
const points = (c: Camera, list: V[]) => list.map(([x, y, z]) => { const p = project(c, x, y, z); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ');
const shape = (c: Camera, list: V[], fill: string, width = 2.5, extra = '') =>
  `<polygon points="${points(c, list)}" fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" ${extra}/>`;
const ring = (r: number, y: number, x = 0, z = 0, n = 48): V[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
});

/** The rug on the floor. */
export const rug = (c: Camera) =>
  shape(c, ring(1.95, -1.05), '#8e3429') + shape(c, ring(1.72, -1.05), 'none', 2, `style="stroke:${CREAM};stroke-dasharray:9 7"`) + shape(c, ring(1.45, -1.05), '#a43d30', 1.5);

/** The round table: foot, stem, thick top with its grain. */
export function table(c: Camera): string {
  const top = project(c, 0, -0.1, 0), foot = project(c, 0, -1.02, 0), w = 0.15 * c.unit;
  return shape(c, ring(0.52, -1.04), '#5b3a17')
    + `<path d="M${top.x - w} ${top.y}L${foot.x - w * 0.7} ${foot.y}H${foot.x + w * 0.7}L${top.x + w} ${top.y}Z" fill="#6f4a1c" stroke="${INK}" stroke-width="2.5"/>`
    + shape(c, ring(1.08, -0.13), '#6f4a1c') + shape(c, ring(1.08, 0), '#bd8236')
    + [0.93, 0.74, 0.5].map((r) => `<polygon points="${points(c, ring(r, 0, 0.04, -0.03))}" fill="none" stroke="#8a5a1e" stroke-width="1.4" opacity=".55"/>`).join('');
}

export const DECK = { x: -0.06, z: -0.04, top: 0.16, r: 0.5 };

/** The turntable's box, its platter and the things on the table beside it. */
export function deck(c: Camera, playing: boolean): string {
  const [l, r, f, b, h] = [-0.72, 0.74, -0.6, 0.56, DECK.top - 0.02];
  const side = (x: number) => shape(c, [[x, 0, f], [x, 0, b], [x, h, b], [x, h, f]], '#7d2d24');
  const lamp = project(c, 0.56, 0.07, f), k1 = project(c, -0.54, 0.07, f), k2 = project(c, -0.36, 0.07, f);
  const knob = (p: Point) => `<circle cx="${p.x}" cy="${p.y}" r="${0.045 * c.unit * p.s}" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>`;
  return shape(c, [[l - 0.05, 0, f - 0.07], [r + 0.09, 0, f - 0.07], [r + 0.09, 0, b], [l - 0.05, 0, b]], '#1c2b2944', 0)
    + (c.yaw > 0.02 ? side(l) : '') + (c.yaw < -0.02 ? side(r) : '')
    + shape(c, [[l, 0, f], [r, 0, f], [r, h, f], [l, h, f]], '#a43d30')
    + shape(c, [[l, h, f], [r, h, f], [r, h, b], [l, h, b]], '#ebe3cf')
    + shape(c, ring(DECK.r + 0.05, h + 0.005, DECK.x, DECK.z), '#8f948c')
    + knob(k1) + knob(k2) + `<circle cx="${lamp.x}" cy="${lamp.y}" r="${0.032 * c.unit * lamp.s}" fill="${playing ? '#ffb52e' : '#5a2620'}" stroke="${INK}" stroke-width="1.5"/>`;
}

/** The arm, lifted over the record. `through` is how far into the song we are; `resting` when nothing has played. */
export function arm(c: Camera, through: number, resting: boolean): string {
  const base = project(c, 0.6, 0.3, 0.38);
  const reach = resting ? DECK.r + 0.1 : DECK.r - 0.05 - through * 0.24;
  const tip = project(c, DECK.x + reach * Math.cos(-0.55), DECK.top + 0.05, DECK.z + reach * Math.sin(-0.55));
  const foot = project(c, 0.6, DECK.top, 0.38), u = c.unit;
  const d = `M${base.x} ${base.y}Q${base.x + 0.07 * u} ${(base.y + tip.y) / 2} ${tip.x} ${tip.y}`;
  return `<path d="M${foot.x} ${foot.y}L${base.x} ${base.y}" stroke="${INK}" stroke-width="${0.09 * u}" stroke-linecap="round"/>`
    + `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${0.05 * u}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#d9d5c8" stroke-width="${0.025 * u}" stroke-linecap="round"/>`
    + `<circle cx="${base.x}" cy="${base.y}" r="${0.07 * u * base.s}" fill="#d9d5c8" stroke="${INK}" stroke-width="2"/>`
    + `<circle cx="${tip.x}" cy="${tip.y}" r="${0.05 * u * tip.s}" fill="#a43d30" stroke="${INK}" stroke-width="2"/>`;
}

/** Where each player sits: angle from the far side (degrees), seat height, width. */
export const SEATS: Record<number, [number, number, number][]> = {
  2: [[-58, -0.22, 1.05], [58, -0.22, 1.05]],
  4: [[-34, -0.18, 0.98], [34, -0.18, 0.98], [-103, -0.56, 0.98], [103, -0.56, 0.98]],
  6: [[-21, 0.1, 0.82], [21, 0.1, 0.82], [-64, -0.14, 0.82], [64, -0.14, 0.82], [-110, -0.64, 0.82], [110, -0.64, 0.82]],
};
/** How far from the middle of the table the seats are. */
export const CIRCLE = 1.36;
