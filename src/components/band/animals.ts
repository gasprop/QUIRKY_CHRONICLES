/**
 * The six players, drawn as code: a cat who sings, a bear on drums, a frog on the double bass, a fox with a guitar,
 * a rabbit at the keys and a dog with an accordion. Classes move with the music (see "the band" in styles.css).
 */
import { INK, type Geometry } from './faces';

const CREAM = '#f3efe4', RED = '#a43d30', GOLD = '#e0a93c', WOOD = '#b8742e', DARK = '#6f3f17';
const O = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const path = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${O} ${extra}/>`;
const circle = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${O}/>`;
const oval = (x: number, y: number, rx: number, ry: number, fill: string, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${O} ${extra}/>`;
const stroke = (d: string, colour: string, w: number) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** An arm: an inked sleeve with a paw at the end. */
const arm = (d: string, sleeve: string, paw: string, px: number, py: number) =>
  stroke(d, INK, 17) + stroke(d, sleeve, 11.5) + circle(px, py, 8.5, paw);
const body = (shirt: string, collar = CREAM) =>
  path('M40 168C36 120 46 92 70 92S104 120 100 168Z', shirt) + path('M56 95L70 112L84 95Q70 90 56 95Z', collar);
const feet = (fur: string) => `<g class="foot">${oval(50, 170, 15, 8, fur)}</g>${oval(90, 170, 15, 8, fur)}`;

export interface Animal { fur: string; face: Geometry; draw: () => string }

export const ANIMALS: Record<string, Animal> = {
  vocals: {
    fur: '#f0b25a',
    face: { x: 70, y: 55, gap: 16, r: 9, mouth: 75 },
    draw: () =>
      `<g class="tail">${stroke('M96 152C132 156 134 118 118 108', INK, 16)}${stroke('M96 152C132 156 134 118 118 108', '#f0b25a', 10)}</g>`
      + `<g class="torso">${body(RED)}</g>${feet('#f0b25a')}`
      + `<g class="head"><g class="ears">${path('M34 44L30 4L62 24Z', '#f0b25a')}${path('M106 44L110 4L78 24Z', '#f0b25a')}${path('M38 32L36 15L50 24Z', '#e8806f')}${path('M102 32L104 15L90 24Z', '#e8806f')}</g>`
      + oval(70, 60, 44, 40, '#f0b25a') + stroke('M62 23l3 11M70 21v13M78 23l-3 11', '#b8651f', 4)
      + oval(70, 74, 22, 15, CREAM, 'class="muzzle"') + path('M65 64h10l-5 5Z', '#e8806f') + stroke('M34 66l-16 -3M35 74l-16 3M106 66l16 -3M105 74l16 3', INK, 2)
      + `<g class="face"></g></g>`
      + `<g class="kit">${stroke('M112 172V104L94 96M100 172h24', INK, 5)}<g transform="rotate(-58 90 94)">${path('M82 84h16v18q-8 7 -16 0Z', INK)}${stroke('M84 90h12M84 96h12', CREAM, 1.5)}</g></g>`
      + arm('M84 116Q108 130 112 116', RED, '#f0b25a', 112, 114)
      + `<g class="gesture">${arm('M54 114Q30 130 22 108', RED, '#f0b25a', 21, 105)}</g>`,
  },
  drums: {
    fur: '#a9744a',
    face: { x: 70, y: 52, gap: 16, r: 8.5, mouth: 74 },
    draw: () =>
      `<g class="torso">${body('#c48a1c')}</g>`
      + `<g class="head"><g class="ears">${circle(34, 28, 15, '#a9744a')}${circle(106, 28, 15, '#a9744a')}${circle(34, 28, 7, '#e2b98f')}${circle(106, 28, 7, '#e2b98f')}</g>`
      + oval(70, 58, 42, 39, '#a9744a') + path('M30 42Q70 14 110 42L106 30Q70 6 34 30Z', RED) + `<g class="ears">${path('M108 34l18 -6l-6 12l8 8l-20 -4Z', RED)}</g>`
      + oval(70, 73, 23, 17, '#e2b98f') + oval(70, 64, 7, 5, INK)
      + `<g class="face"></g></g>`
      + `<g class="kit">${stroke('M16 118V172M124 118V172', INK, 3.500)}<g class="crash">${oval(16, 114, 22, 5, GOLD)}</g><g class="crash2">${oval(124, 114, 22, 5, GOLD)}</g>`
      + `<g class="snare">${path('M20 134v18q18 10 36 0v-18', RED)}${oval(38, 134, 18, 7, CREAM)}</g><g class="snare2">${path('M84 134v18q18 10 36 0v-18', RED)}${oval(102, 134, 18, 7, CREAM)}</g>`
      + `<g class="kick">${circle(70, 148, 28, CREAM)}<circle cx="70" cy="148" r="24" fill="none" stroke="${RED}" stroke-width="5"/>${path('M70 134l4 10 11 1-8 7 3 11-10-6-10 6 3-11-8-7 11-1Z', GOLD)}</g></g>`
      + `<g class="stickL">${arm('M50 110Q30 116 34 102', '#c48a1c', '#a9744a', 34, 102)}${stroke('M34 102L18 122', INK, 7)}${stroke('M34 102L18 122', '#e9c58a', 4)}</g>`
      + `<g class="stickR">${arm('M90 110Q110 116 106 102', '#c48a1c', '#a9744a', 106, 102)}${stroke('M106 102L122 122', INK, 7)}${stroke('M106 102L122 122', '#e9c58a', 4)}</g>`,
  },
  bass: {
    fur: '#8dbb6a',
    face: { x: 62, y: 34, gap: 19, r: 9.5, mouth: 67 },
    draw: () =>
      `<g class="torso">${path('M32 168C28 120 38 92 62 92S96 120 92 168Z', '#24565a')}${path('M48 95L62 110L76 95Q62 90 48 95Z', '#8dbb6a')}</g>`
      + `<g class="foot">${path('M22 172q10 -12 34 0Z', '#8dbb6a')}</g>${path('M68 172q10 -12 34 0Z', '#8dbb6a')}`
      + `<g class="head"><g class="ears">${circle(43, 34, 19, '#8dbb6a')}${circle(81, 34, 19, '#8dbb6a')}</g>`
      + oval(62, 62, 45, 31, '#8dbb6a') + path('M30 76Q62 98 94 76Q62 104 30 76Z', '#d5e3b0') + circle(56, 52, 1.6, INK) + circle(68, 52, 1.6, INK)
      + `<g class="face"></g></g>`
      + `<g class="kit">${path('M112 92C94 92 92 110 100 116C80 122 82 178 112 176S144 122 124 116C132 110 130 92 112 92Z', WOOD)}${stroke('M100 132q-5 12 2 24M124 132q5 12 -2 24', DARK, 3)}`
      + `${path('M108 26h8v100h-8Z', DARK)}${circle(112, 22, 8, WOOD)}${stroke('M104 30h16M104 38h16', INK, 3)}${stroke('M110 28V164M114 28V164', CREAM, 1)}${path('M102 160h20v6h-20Z', INK)}</g>`
      + arm('M76 108Q96 82 108 76', '#24565a', '#8dbb6a', 110, 74)
      + `<g class="strum">${arm('M46 112Q56 146 102 138', '#24565a', '#8dbb6a', 104, 137)}</g>`,
  },
  guitar: {
    fur: '#e0742f',
    face: { x: 70, y: 56, gap: 16, r: 8.5, mouth: 79 },
    draw: () =>
      `<g class="tail">${path('M44 156C6 168 -2 120 22 100C20 124 34 134 50 136Z', '#e0742f')}${path('M22 100C12 110 8 122 10 132L26 122C20 116 20 108 22 100Z', CREAM)}</g>`
      + `<g class="torso">${body('#3f5540')}</g>${feet('#5a2f18')}`
      + `<g class="head"><g class="ears">${path('M32 50L24 0L64 26Z', '#e0742f')}${path('M108 50L116 0L76 26Z', '#e0742f')}${path('M33 30L30 12L47 23Z', INK)}${path('M107 30L110 12L93 23Z', INK)}</g>`
      + path('M70 20C104 20 118 46 114 62L130 74L106 82Q92 100 70 100T34 82L10 74L26 62C22 46 36 20 70 20Z', '#e0742f')
      + path('M10 74L34 82Q48 100 70 100T106 82L130 74L100 66Q86 70 70 62Q54 70 40 66Z', CREAM) + oval(70, 68, 6.5, 5, INK)
      + `<g class="face"></g></g>`
      + `<g class="kit">${stroke('M84 134L128 96', INK, 13)}${stroke('M84 134L128 96', DARK, 8)}${path('M122 92l14 -8l2 12l-12 6Z', INK)}`
      + `${path('M70 118C56 114 50 126 54 134C28 132 22 172 52 176S92 162 88 146C102 134 86 116 70 118Z', '#c8452f')}${circle(66, 148, 10, INK)}${stroke('M46 164l16 10', CREAM, 6)}${stroke('M52 164L126 97M58 170L130 101', CREAM, 1.2)}</g>`
      + arm('M90 116Q114 128 112 110', '#3f5540', '#e0742f', 112, 108)
      + `<g class="strum">${arm('M48 116Q24 144 58 146', '#3f5540', '#e0742f', 62, 147)}</g>`,
  },
  piano: {
    fur: '#efe3d0',
    face: { x: 70, y: 62, gap: 15, r: 8.5, mouth: 85 },
    draw: () =>
      `<g class="torso">${body('#3d4f78')}</g>`
      + `<g class="head"><g class="ears"><g class="earL">${path('M48 36C30 10 32 -8 44 -8S64 14 62 34Z', '#efe3d0')}${path('M50 30C40 12 40 0 45 0S56 14 57 30Z', '#e8806f')}</g>`
      + `<g class="earR">${path('M92 36C110 10 108 -8 96 -8S76 14 78 34Z', '#efe3d0')}${path('M90 30C100 12 100 0 95 0S84 14 83 30Z', '#e8806f')}</g></g>`
      + oval(70, 66, 40, 37, '#efe3d0') + path('M64 73h12l-6 6Z', '#e8806f') + stroke('M36 76l-12 -2M36 83l-12 3M104 76l12 -2M104 83l12 3', INK, 1.8)
      + `<g class="face"></g></g>`
      + `<g class="kit">${stroke('M24 176L44 140M116 176L96 140', INK, 6)}${path('M6 128h128q6 0 6 6v18q0 6 -6 6H6q-6 0 -6 -6v-18q0 -6 6 -6Z', INK)}`
      + `<path d="M8 137h124v16H8Z" fill="${CREAM}"/>${Array.from({ length: 13 }, (_, i) => stroke(`M${17.5 + i * 8.8} 137v16`, INK, 1)).join('')}`
      + Array.from({ length: 13 }, (_, i) => ([2, 6, 9].includes(i % 13) ? '' : `<rect x="${14.5 + i * 8.8}" y="137" width="6" height="9" fill="${INK}"/>`)).join('')
      + `<path class="keyL" d="M26 146h9v7h-9Z" fill="${GOLD}"/><path class="keyR" d="M97 146h9v7h-9Z" fill="${RED}"/></g>`
      + `<g class="handL">${arm('M50 114Q28 122 34 136', '#3d4f78', '#efe3d0', 34, 137)}</g><g class="handR">${arm('M90 114Q112 122 106 136', '#3d4f78', '#efe3d0', 106, 137)}</g>`,
  },
  other: {
    fur: '#e9d3a8',
    face: { x: 70, y: 52, gap: 16, r: 8.5, mouth: 79 },
    draw: () =>
      `<g class="tail">${stroke('M94 158Q122 152 122 126', INK, 15)}${stroke('M94 158Q122 152 122 126', '#e9d3a8', 9)}</g>`
      + `<g class="torso">${body('#73335e')}</g>${feet('#e9d3a8')}`
      + `<g class="head">${oval(70, 58, 40, 40, '#e9d3a8')}<g class="ears"><g class="earL">${path('M42 24C16 24 8 60 20 78C36 80 42 56 46 36Z', '#8a5530')}</g><g class="earR">${path('M98 24C124 24 132 60 120 78C104 80 98 56 94 36Z', '#8a5530')}</g></g>`
      + oval(90, 50, 15, 16, '#c8935a', 'stroke="none"') + oval(70, 76, 24, 18, CREAM) + oval(70, 66, 9, 6.5, INK) + stroke('M70 72v4', INK, 2.4)
      + `<g class="face"></g></g>`
      + `<g class="kit"><g class="bellows">${path('M42 118h56v46H42Z', INK)}${[50, 60, 70, 80, 90].map((x) => stroke(`M${x} 120l-5 11l5 11l-5 11l5 9`, RED, 5)).join('')}</g>`
      + `<g class="boxL">${path('M18 114h26v54H18Z', RED)}${[126, 140, 154].map((y) => circle(31, y, 3.5, CREAM)).join('')}</g>`
      + `<g class="boxR">${path('M96 114h26v54H96Z', RED)}<path d="M108 120h10v42h-10Z" fill="${CREAM}"/>${[126, 134, 142, 150, 156].map((y) => stroke(`M108 ${y}h6`, INK, 2)).join('')}</g></g>`
      + `<g class="handL">${arm('M48 108Q18 98 24 124', '#73335e', '#e9d3a8', 24, 127)}</g><g class="handR">${arm('M92 108Q122 98 116 124', '#73335e', '#e9d3a8', 116, 127)}</g>`,
  },
};

/** The player's whole drawing; the face goes into the empty `.face` group. */
export const animalSvg = (stem: string) => {
  const a = ANIMALS[stem] ?? ANIMALS.other;
  return `<svg viewBox="-4 -12 148 196" style="--fur:${a.fur}" aria-hidden="true"><ellipse cx="70" cy="174" rx="60" ry="8" fill="${INK}" opacity=".25"/>${a.draw()}</svg>`;
};
