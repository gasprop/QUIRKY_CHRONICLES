/**
 * What every member is built from. A member lives in its own file: how it is drawn, how it holds its face for a
 * given moment of music, and how its instrument moves. Each is drawn in a 200 × 240 box; the face is in the upper
 * half and the instrument below it, above y = 215 (players behind the turntable are hidden below that).
 */
import type { LyricCue } from '../../lib/types';
import { type Face, INK, type Layout } from './face';

export interface Music {
  now: number;      // wall clock, ms
  at: number;       // position in the song, ms
  playing: boolean;
  off: boolean;     // this stem is silenced
  level: number;    // this stem right now, 0 … 1
  energy: number;   // the same, averaged over a second or so
  hit: number;      // 1 on a fresh note, fading
  hits: number;     // how many notes so far
  hand: [number, number]; // the two hands take the notes in turn
  word: LyricCue | null;  // the word being sung at this instant
}

export type Parts = (name: string, value: string, attribute?: string) => void;

export interface Member {
  layout: Layout;
  draw: () => string;
  face: (m: Music) => Partial<Face>;
  move: (m: Music, set: Parts) => void;
}

export const CREAM = '#f3efe4', MUSTARD = '#e0a93c', RED = '#a43d30', WOOD = '#b8742e', DARK = '#6f3f17', STEEL = '#c9cbc3';

export const shape = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const stroke = (d: string, colour: string, width: number) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const dot = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
export const box = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
export const part = (name: string, inside: string) => `<g data-part="${name}">${inside}</g>`;

/** A tile of print grain: fine dark and light specks, made once. */
let speckle = '';
export function grain(): string {
  if (speckle || typeof document === 'undefined') return speckle;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d')!;
  const dots = g.createImageData(160, 160);
  for (let i = 0; i < dots.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255;
    dots.data.set([v, v, v, Math.random() * (v ? 48 : 66)], i);
  }
  g.putImageData(dots, 0, 0);
  return (speckle = c.toDataURL());
}
export const grainPattern = (id: string) => `<pattern id="${id}" width="80" height="80" patternUnits="userSpaceOnUse"><image href="${grain()}" width="80" height="80"/></pattern>`;

/** The body: lit from the upper left, shaded at the foot, then grained. `id` is the stem's name. */
export function body(id: string, d: string, [light, colour, dark]: [string, string, string]): string {
  return `<defs><radialGradient id="skin-${id}" cx=".32" cy=".2" r=".95"><stop offset="0" stop-color="${light}"/><stop offset=".48" stop-color="${colour}"/><stop offset="1" stop-color="${dark}"/></radialGradient>${grainPattern(`grain-${id}`)}</defs>`
    + shape(d, `url(#skin-${id})`) + shape(d, `url(#grain-${id})`);
}

/** Light, middle and shade of each player's skin: shared by the body, the arms and the hands. */
export const SKIN = {
  vocals: ['#d2705c', '#a43d30', '#5e1f19'], drums: ['#e8bb57', '#c08a1e', '#6e4b0b'], bass: ['#478b8e', '#24565a', '#0f2a2d'],
  guitar: ['#bd7a48', '#8a4b23', '#471f08'], piano: ['#6a80b3', '#3d4f78', '#1c2640'], other: ['#6f8b6e', '#3f5540', '#1d2a1e'],
} satisfies Record<string, [string, string, string]>;
export type Tones = [string, string, string];

/** An arm from shoulder to wrist; `bend` pushes the elbow out to one side. */
export const limb = (sx: number, sy: number, hx: number, hy: number, bend: number) =>
  `M${sx} ${sy}Q${(sx + hx) / 2 + bend} ${(sy + hy) / 2 + Math.abs(bend) * 0.45} ${hx} ${hy}`;
/** The arm as drawn: shade round the outside, skin inside. Its two paths are parts, so it can follow a moving hand. */
export const arm = (name: string, [light, colour, dark]: Tones, d: string) => {
  const path = (part: string, ink: string, width: number) => `<path data-part="${part}" d="${d}" fill="none" stroke="${ink}" stroke-width="${width}" stroke-linecap="round"/>`;
  return path(`${name}-edge`, dark, 17) + path(`${name}-skin`, colour, 13.5) + path(`${name}-light`, `${light}88`, 4);
};
export const reach = (set: Parts, name: string, d: string) => ['edge', 'skin', 'light'].forEach((k) => set(`${name}-${k}`, d, 'd'));

/**
 * Hands with fingers, drawn round the wrist at 0,0.
 * grip: curled round a stick or a neck. press: fingers down on keys or strings. open: spread. point: one finger out.
 */
type Finger = [number, number, number, number];
const HANDS: Record<'grip' | 'press' | 'open' | 'point', { palm: [number, number, number, number]; fingers: Finger[]; thumb: Finger }> = {
  grip: { palm: [-2, 0, 9, 11], fingers: [[-1, -8, 11, -8], [-1, -2.6, 12.5, -2.4], [-1, 2.8, 12, 3.2], [-1, 8, 9.5, 8.8]], thumb: [-7, -2, 3, -13] },
  press: { palm: [0, -2, 11.5, 9], fingers: [[-7.8, 0, -9.6, 12], [-2.6, 1, -3.2, 15], [2.8, 1, 3.4, 15], [8, 0, 9.8, 11]], thumb: [-9, -3, -15, 6] },
  open: { palm: [0, 1, 10, 10], fingers: [[-6.5, -4, -11, -17], [-2, -6, -3.4, -21], [3, -6, 4.6, -20], [7, -3, 12.5, -14]], thumb: [-7, 3, -17, -4] },
  point: { palm: [0, -2, 10, 9], fingers: [[-6, 2, -7, 17], [-0.5, 3, -0.5, 8], [4.5, 2, 4.8, 7], [8.5, 0, 9, 4.5]], thumb: [-9, -3, -11, 6] },
};
export function hand([light, colour, dark]: Tones, pose: keyof typeof HANDS, x: number, y: number, turn = 0, flip = false): string {
  const { palm: [cx, cy, rx, ry], fingers, thumb } = HANDS[pose];
  const line = ([x1, y1, x2, y2]: Finger, ink: string, width: number) => stroke(`M${x1} ${y1}L${x2} ${y2}`, ink, width);
  const digit = (f: Finger, width: number) => line(f, dark, width + 2.6) + line(f, light, width);
  return `<g transform="translate(${x} ${y}) rotate(${turn})${flip ? ' scale(-1 1)' : ''}">`
    + oval(cx, cy, rx + 1.4, ry + 1.4, dark) + fingers.map((f) => digit(f, 5)).join('')
    + oval(cx, cy, rx - 0.6, ry - 0.6, light) + oval(cx + 1.5, cy + 2, rx * 0.55, ry * 0.5, `${colour}66`)
    + digit(thumb, 5.8) + '</g>';
}

/** The empty group the face is drawn into. */
export const faceSlot = '<g class="face"></g>';
export { INK };
