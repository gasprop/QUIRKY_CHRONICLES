/** Extra brushes for the later designs. */
export * from '../designs';
import { many } from '../designs';

export const R0 = Math.round;
/** A gradient, top to bottom unless told otherwise. Returns its definition; paint with url(#id). */
export const lg = (id: string, colours: string[], x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${colours.map((c, i) => `<stop offset="${i / (colours.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
/** A soft light: full colour in the middle, gone at the edge. */
export const glow = (id: string, x: number, y: number, r: number, colour: string, o = 0.9) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="${o}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;
/** A line through the points f gives for i = 0…count. */
export const line = (count: number, f: (i: number) => [number, number]) => `M${many(count + 1, (i) => { const [x, y] = f(i); return `${R0(x)} ${R0(y)} L`; }).slice(0, -2)}`;
/** Fine double frame, like a printed plate. */
export const frame = (c: string, o = 0.5) => `<rect x="34" y="34" width="732" height="732" fill="none" stroke="${c}" stroke-width="3" opacity="${o}"/><rect x="48" y="48" width="704" height="704" fill="none" stroke="${c}" stroke-width="1" opacity="${o}"/>`;
/** An ellipse drawn as a line only. */
export const loop = (x: number, y: number, rx: number, ry: number, stroke: string, width: number, opacity = 1, rot = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}" transform="rotate(${rot} ${x} ${y})"/>`;
