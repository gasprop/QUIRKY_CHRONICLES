/**
 * The band: one soft shape per stem, in that stem's colour, with a big face and two round hands that play on the
 * edge of the record. No outlines and at most one prop each. Drawn in a 100 × 132 box whose line y = 108 is the
 * record's rim; what hangs below it is hidden behind the record.
 */
import { INK, type Geometry } from './faces';

export const RIM = 108 / 132;
const CREAM = '#f3efe4';

interface Character { colour: string; light: string; dark: string; face: Geometry; body: string; prop?: string }

const face = (y: number, mouth: number): Geometry => ({ x: 50, y, gap: 13, r: 10, mouth });
const bar = (d: string, c: string, w: number) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;

export const CHARACTERS: Record<string, Character> = {
  // a tall drop with one curl
  vocals: { colour: '#a43d30', light: '#cb6553', dark: '#7c2a22', face: face(56, 80),
    body: 'M50 14C76 14 88 46 90 80S90 132 80 132H20C10 132 8 112 10 80S24 14 50 14Z',
    prop: bar('M50 16C48 4 58 0 64 6', '#a43d30', 6) },
  // a wide dome with a sweat band
  drums: { colour: '#c08a1e', light: '#e2b04a', dark: '#8a6212', face: face(62, 85),
    body: 'M50 28C82 28 97 56 97 92V132H3V92C3 56 18 28 50 28Z',
    prop: bar('M14 48Q50 30 86 48', CREAM, 8) },
  // a long capsule in headphones
  bass: { colour: '#24565a', light: '#3f7d80', dark: '#173b3e', face: face(46, 72),
    body: 'M50 6C71 6 82 22 82 44V132H18V44C18 22 29 6 50 6Z',
    prop: bar('M17 46C14 -8 86 -8 83 46', INK, 5) + `<rect x="9" y="38" width="15" height="28" rx="7.500" fill="${INK}"/><rect x="76" y="38" width="15" height="28" rx="7.500" fill="${INK}"/>` },
  // a rounded triangle
  guitar: { colour: '#8a4b23', light: '#b36d3d', dark: '#633416', face: face(62, 86),
    body: 'M50 16C60 16 66 24 74 40L94 104C99 122 92 132 78 132H22C8 132 1 122 6 104L26 40C34 24 40 16 50 16Z' },
  // a soft square
  piano: { colour: '#3d4f78', light: '#5a6f9f', dark: '#293757', face: face(56, 81),
    body: 'M32 24H68C84 24 90 32 90 48V132H10V48C10 32 16 24 32 24Z' },
  // two little ears
  other: { colour: '#3f5540', light: '#607a5f', dark: '#2a3b2c', face: face(58, 82),
    body: 'M14 40C12 18 18 12 24 14S38 26 40 28Q50 26 60 28C62 26 70 16 76 14S88 18 86 40C91 50 92 62 92 76V132H8V76C8 62 9 50 14 40Z' },
};

const of = (stem: string) => CHARACTERS[stem] ?? CHARACTERS.other;

/** The body; the face goes into the empty `.face` group. */
export function bodySvg(stem: string): string {
  const c = of(stem), id = `clay-${stem}`;
  return `<svg viewBox="0 0 100 132" style="--fur:${c.colour}" aria-hidden="true">`
    + `<defs><radialGradient id="${id}" cx=".34" cy=".22" r=".9"><stop offset="0" stop-color="${c.light}"/><stop offset=".5" stop-color="${c.colour}"/><stop offset="1" stop-color="${c.dark}"/></radialGradient></defs>`
    + `<g class="torso"><path class="shape" d="${c.body}" fill="url(#${id})"/><g class="head"><g class="face"></g>${c.prop ?? ''}</g></g></svg>`;
}

/** The hands, a layer of their own so they rest on top of the record. */
export function handsSvg(stem: string): string {
  const c = of(stem);
  const hand = (x: number) => `<ellipse cx="${x}" cy="111" rx="11" ry="3" fill="#000" opacity=".3"/><circle cx="${x}" cy="104" r="9.500" fill="url(#clay-${stem})"/><circle cx="${x - 3}" cy="101" r="3" fill="${c.light}" opacity=".8"/>`;
  const mic = stem === 'vocals' ? `<g class="mic">${bar('M82 104L70 90', INK, 6)}<circle cx="68" cy="88" r="8" fill="${INK}"/><circle cx="65.500" cy="85.500" r="2.500" fill="#8b928d"/></g>` : '';
  return `<svg viewBox="0 0 100 132" aria-hidden="true"><g class="handL">${hand(17)}</g><g class="handR">${mic}${hand(83)}</g></svg>`;
}
