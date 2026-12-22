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

/** An arm from shoulder to wrist: the two ends and the point it bows through. `bend` pushes the elbow out. */
export type Limb = [number, number, number, number, number, number];
export const limb = (sx: number, sy: number, hx: number, hy: number, bend: number): Limb =>
  [sx, sy, (sx + hx) / 2 + bend, (sy + hy) / 2 + Math.abs(bend) * 0.3, hx, hy];

/**
 * A sleeve that is broad at the shoulder and slim at the wrist: three strokes of the same curve, each shorter and
 * wider than the last. Strokes cannot fold over themselves on a tight bend, as an offset outline would.
 */
const WIDTHS: [string, number, number][] = [['far', 1, 11], ['mid', 0.68, 13.5], ['near', 0.38, 16]];
function armCurves([sx, sy, cx, cy, hx, hy]: Limb) {
  // the part of the curve from `from` to `to`
  const piece = (from: number, to: number) => Array.from({ length: 13 }, (_, i) => {
    const t = from + ((to - from) * i) / 12, u = 1 - t;
    return `${i ? 'L' : 'M'}${(u * u * sx + 2 * u * t * cx + t * t * hx).toFixed(1)} ${(u * u * sy + 2 * u * t * cy + t * t * hy).toFixed(1)}`;
  }).join('');
  return WIDTHS.flatMap(([name, length, width]) => [
    // the outline starts a little way down, so the shoulder grows out of the body
    { name: `${name}-edge`, d: piece(Math.min(0.12, length * 0.5), length), width: width + 4 },
    { name: `${name}-skin`, d: piece(0, length), width },
  ]).concat({ name: 'light', d: piece(0.22, 0.8), width: 2.6 });
}
/** The arm as drawn. Its paths are parts, so it can follow a moving hand. */
export const arm = (name: string, [light, colour, dark]: Tones, limb: Limb) => {
  const [sx, sy, cx, cy] = limb, id = `sleeve-${name}-${colour.slice(1)}`;
  const curves = armCurves(limb);
  const path = (c: (typeof curves)[number], ink: string, extra = '') => `<path data-part="${name}-${c.name}" d="${c.d}" fill="none" stroke="${ink}" stroke-width="${c.width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const of = (kind: string) => curves.filter((c) => c.name.endsWith(kind));
  // both the outline and the skin fade in from the shoulder, the outline later, so the arm leaves the body without a seam
  const fade = (key: string, ink: string, from: number, to: number) => `<linearGradient id="${id}-${key}" gradientUnits="userSpaceOnUse" x1="${sx}" y1="${sy}" x2="${cx}" y2="${cy}"><stop offset="${from}" stop-color="${ink}" stop-opacity="0"/><stop offset="${to}" stop-color="${ink}"/></linearGradient>`;
  return `<defs>${fade('e', dark, 0.3, 0.85)}${fade('s', colour, 0.05, 0.55)}</defs>`
    + of('edge').map((c) => path(c, `url(#${id}-e)`)).join('') + of('skin').map((c) => path(c, `url(#${id}-s)`)).join('')
    + of('light').map((c) => path(c, light, 'opacity=".5"')).join('');
};
export const reach = (set: Parts, name: string, limb: Limb) => armCurves(limb).forEach((c) => set(`${name}-${c.name}`, c.d, 'd'));

/**
 * Hands with jointed fingers, drawn round the middle of the palm. Each finger is a curve from knuckle to tip.
 * grip: wrapped round a stick or a handle. fret: coming up over a neck. press: arched over keys.
 * pick: pinching a plectrum. pluck: two fingers over the strings. open: spread. point: one finger out.
 */
type Finger = [number, number, number, number, number, number, number?]; // knuckle, bend, tip, width
interface Pose { palm: string; fingers: Finger[]; thumb: Finger }
const HANDS: Record<'grip' | 'fret' | 'press' | 'pick' | 'pluck' | 'open' | 'point', Pose> = {
  grip: {
    palm: 'M-10 -8C-4 -13 4 -12 6 -8L6 9C2 13 -7 12 -10 7C-12 2 -12 -3 -10 -8Z',
    fingers: [[1, -7.5, 11, -10, 12, -4], [2, -2.5, 14, -4, 13, 2], [2, 2.8, 13.5, 2, 12, 7.5], [1, 7.6, 10, 8, 8, 12, 5]],
    thumb: [-7, -3, -3, -13, 7, -11.5, 6.8],
  },
  fret: {
    palm: 'M-12 8C-12 3 -8 1 0 1S12 3 12 8C12 15 7 18 0 18S-12 15 -12 8Z',
    fingers: [[-8, 7, -11, -5, -7, -9], [-2.8, 6, -4, -9, -0.5, -12], [3, 6, 3.5, -9, 6.5, -10.5], [8.4, 8, 11, -2, 12, -5, 5]],
    thumb: [-9, 13, -17, 10, -15, 3, 6.4],
  },
  press: {
    palm: 'M-11 -9C-6 -13 6 -13 11 -9C13 -4 12 2 9 4L-9 4C-12 2 -13 -4 -11 -9Z',
    fingers: [[-6.8, 1, -11, 6, -9.6, 13], [-1.8, 2, -3.6, 10, -2.4, 17], [3.6, 2, 4.4, 10, 3.6, 16.5], [8.6, 0, 13, 5, 12, 11, 5]],
    thumb: [-9, -3, -17, -1, -16, 7.5, 6.8],
  },
  pick: {
    palm: 'M-11 -7C-6 -12 5 -12 8 -6C10 1 7 8 0 9C-8 9 -13 2 -11 -7Z',
    fingers: [[-4, 4, -5, 11, 1, 10.5, 5.2], [1, 3, 3, 12, 8, 8, 5.4], [5, -1, 12, 6, 13, 9]],
    thumb: [-4, -7, 8, -9, 13, 5, 6.8],
  },
  pluck: {
    palm: 'M-10 -9C-5 -13 6 -12 9 -7C11 0 8 6 1 7C-7 8 -12 0 -10 -9Z',
    fingers: [[-4.5, 3, -9, 10, -6, 16], [1.5, 3, -1, 11, 2, 17.5], [6, 1, 10, 6, 6, 9, 5.2], [8, -3, 13, 0, 10, 4, 4.8]],
    thumb: [-8, -5, -16, -3, -15, 6, 6.8],
  },
  open: {
    palm: 'M-9 -5C-3 -9 6 -8 9 -3C11 5 6 12 -1 12S-11 4 -9 -5Z',
    fingers: [[-6, -3, -10, -10, -11.5, -17], [-1.8, -6, -3, -14, -2.8, -21.5], [3.2, -6, 4.6, -13, 6.4, -20], [7.4, -2.5, 11, -8, 14, -13, 5]],
    thumb: [-7, 4, -13, 2, -17.5, -5, 6.6],
  },
  point: {
    palm: 'M-10 -9C-4 -13 6 -12 10 -7C12 0 9 6 2 7C-7 8 -12 0 -10 -9Z',
    fingers: [[0.5, 3, 2, 10, -1, 9, 5.4], [5, 2, 8, 8, 4.5, 8], [8, -2, 13, 3, 9.5, 5, 5], [-5, 2, -7, 10, -6, 19]],
    thumb: [-9, -4, -14, 2, -9, 8, 6.4],
  },
};
export function hand([light, colour, dark]: Tones, pose: keyof typeof HANDS, x: number, y: number, turn = 0, flip = false): string {
  const { palm, fingers, thumb } = HANDS[pose];
  const digit = ([x1, y1, cx, cy, x2, y2, w = 5.6]: Finger) => {
    const d = `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`;
    return stroke(d, dark, w + 2.2) + stroke(d, light, w) + stroke(d, `${colour}55`, w * 0.34) + dot(x2, y2, w * 0.2, '#fff6');
  };
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${flip ? -1.08 : 1.08} 1.08)">`
    + shape(palm, light, `stroke="${dark}" stroke-width="2.2" stroke-linejoin="round"`)
    + fingers.map(digit).join('')
    // the back of the hand, over the roots of the fingers, shaded to one side
    + `<g transform="scale(.8)">${shape(palm, light)}</g>` + oval(-3, 1, 5, 4, `${colour}4d`)
    + digit(thumb) + '</g>';
}

/** The empty group the face is drawn into. */
export const faceSlot = '<g class="face"></g>';
export { INK };
