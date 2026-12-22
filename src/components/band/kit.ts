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

export type Parts = (name: string, transform: string) => void;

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

/** A round hand, lit the same way as its body. */
export const hand = (id: string, x: number, y: number, r = 13) =>
  oval(x + 2, y + r * 0.7, r, r * 0.45, '#0003') + dot(x, y, r, `url(#skin-${id})`) + dot(x, y, r, `url(#grain-${id})`);

/** The empty group the face is drawn into. */
export const faceSlot = '<g class="face"></g>';
export { INK };
