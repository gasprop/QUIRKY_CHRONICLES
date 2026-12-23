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
  // where the glove's cuff sits: a set distance back from the wrist, however long the arm is
  const gap = (t: number) => Math.hypot((1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + (t * t - 1) * hx, (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + (t * t - 1) * hy);
  let at = 1;
  while (at > 0.3 && gap(at) < 16) at -= 0.02;
  const cuff = [
    { name: 'cuff-rim', d: piece(at - 0.09, at + 0.09), width: 20 },
    { name: 'cuff-cloth', d: piece(at - 0.06, at + 0.06), width: 16 },
  ];
  return WIDTHS.flatMap(([name, length, width]) => [
    // the outline starts a little way down, so the shoulder grows out of the body
    { name: `${name}-edge`, d: piece(Math.min(0.12, length * 0.5), length), width: width + 4 },
    { name: `${name}-skin`, d: piece(0, length), width },
  ]).concat({ name: 'light', d: piece(0.22, 0.6), width: 2.6 }, ...cuff);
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
    + of('light').map((c) => path(c, light, 'opacity=".5"')).join('')
    + [path(of('rim')[0], INK), path(of('cloth')[0], GLOVE)].join('').replace(/stroke-linecap="round"/g, 'stroke-linecap="butt"');
};
export const reach = (set: Parts, name: string, limb: Limb) => armCurves(limb).forEach((c) => set(`${name}-${c.name}`, c.d, 'd'));

/**
 * White cartoon gloves, drawn round the middle of the palm: one puffy shape and a thumb, short notches for the
 * fingers and three stitches on the back. The cuff belongs to the arm.
 * grip: a fist round a stick or a handle. fret: fingers up over a neck. press: fingers down on keys.
 * pick: pinching a plectrum. pluck: fingers over the strings. open: a raised hand. point: one finger out.
 */
const GLOVE = '#fbf6e9', FOLD = '#d8ceb6';
interface Pose { mitt: string; notches: string; thumb: string; flipY?: boolean }
// four soft fingertips along the bottom edge
const PADDLE = 'M-10.5 -8C-6 -13 6 -13 10.5 -8C13 -4 13 3 12 8C11.5 13 7 13.5 6 10C5.5 15.5 .5 15.5 0 11.5C-.5 15.5 -5.500 15.5 -6 10.5C-7 14 -12 13 -12 8C-13 2 -13 -4 -10.5 -8Z';
const NOTCHES = 'M6 10V4M0 11.5V5M-6 10.5V4.5';
const FIST = 'M-10 -7C-7 -12 3 -13 8 -10C12.500 -9 13 -4 10.5 -2.500C13.500 -1 13.500 4 10.5 5C12.500 7.500 10 11.500 6 11C1 13.500 -7 12 -10 7C-12.500 3 -12.500 -3 -10 -7Z';
const HANDS: Record<'grip' | 'fret' | 'press' | 'pick' | 'pluck' | 'open' | 'point', Pose> = {
  grip: { mitt: FIST, notches: 'M10.5 -2.500L4 -2.500M10.5 5L4 4.500', thumb: 'M-6 -3Q-4 -10 5 -8' },
  fret: { mitt: PADDLE, notches: NOTCHES, thumb: 'M-9 -4Q-14 -2 -14 3', flipY: true },
  press: { mitt: PADDLE, notches: NOTCHES, thumb: 'M-9 -4Q-15 -1 -14.500 5' },
  pluck: { mitt: PADDLE, notches: NOTCHES, thumb: 'M-9 -5Q-15 -4 -15 3' },
  pick: { mitt: FIST, notches: 'M10.5 -2.500L5 -2M10.5 5L5 4.500', thumb: 'M-4 -6Q4 -11 12 -3' },
  open: { mitt: 'M-9.500 5C-12 -2 -11 -11 -9 -15C-7.500 -19 -3.500 -18.500 -3 -15C-2.500 -21 3 -21 3.500 -16C5 -20 9.500 -18.500 9.500 -14C12.500 -15 13.500 -11 12.500 -6C13 2 11 8 6 11C0 14 -7 11 -9.500 5Z', notches: 'M-3 -15V-8M3.500 -16V-8M9.500 -14V-8', thumb: 'M-7 3Q-14 2 -16 -6' },
  point: { mitt: 'M-10 -7C-7 -12 6 -13 10 -7C13 -2 12 5 8 7C4 9 0 8 -2 7L-2.500 15C-3 19.500 -9.500 19.500 -9.500 15L-10 5C-12.500 1 -12.500 -3 -10 -7Z', notches: 'M3 7.500V2M8 7V2.500', thumb: 'M-7 -5Q2 -5 5 0' },
};
export function hand(pose: keyof typeof HANDS, x: number, y: number, turn = 0, flip = false): string {
  const { mitt, notches, thumb, flipY } = HANDS[pose];
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${flip ? -1.18 : 1.18} ${flipY ? -1.18 : 1.18})">`
    + shape(mitt, GLOVE, `stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"`)
    + oval(-3, 4, 7, 4.500, FOLD, 'opacity=".75"')
    + stroke(notches, INK, 1.500) + stroke('M-4.500 -6.500V-1.500M0 -7.500V-1.500M4.500 -6.500V-1.500', INK, 1.200)
    + stroke(thumb, INK, 9.400) + stroke(thumb, GLOVE, 5.400) + '</g>';
}

/** The empty group the face is drawn into. */
export const faceSlot = '<g class="face"></g>';
export { INK };
