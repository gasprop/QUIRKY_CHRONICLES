/** 104 more cover designs, each its own picture. All on an 800×800 canvas over the palette's deep colour. */
export interface Palette { deep: string; mid: string; accent: string; light: string }
export type Rand = (min: number, max: number) => number;
export type Style = (p: Palette, n: Rand) => string;

export const many = (count: number, f: (i: number) => string) => Array.from({ length: count }, (_, i) => f(i)).join('');
export const C = (x: number, y: number, r: number, f: string, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" opacity="${o}"/>`;
export const O = (x: number, y: number, r: number, s: string, w: number, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${s}" stroke-width="${w}" opacity="${o}"/>`;
export const E = (x: number, y: number, rx: number, ry: number, f: string, rot = 0, o = 1) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" opacity="${o}" transform="rotate(${rot} ${x} ${y})"/>`;
export const R = (x: number, y: number, w: number, h: number, f: string, rx = 0, o = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" opacity="${o}"/>`;
export const P = (d: string, f: string, o = 1) => `<path d="${d}" fill="${f}" opacity="${o}"/>`;
export const S = (d: string, s: string, w: number, o = 1) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
export const G = (t: string, inner: string) => `<g transform="${t}">${inner}</g>`;
export const at = (a: number, r: number, cx = 400, cy = 400) => `${Math.round(cx + r * Math.cos(a))} ${Math.round(cy + r * Math.sin(a))}`;
export const turn = Math.PI * 2;
export const stars = (p: Palette, n: Rand, count = 60, h = 800) => many(count, () => C(n(0, 800), n(0, h), n(1, 4), p.light, 0.8));
export const poly = (cx: number, cy: number, r: number, sides: number, rot = -Math.PI / 2) => `M${many(sides, (i) => `${at(rot + (i / sides) * turn, r, cx, cy)} L`).slice(0, -2)}Z`;
export const star = (cx: number, cy: number, r: number, points = 5, inner = 0.45) => `M${many(points * 2, (i) => `${at(-Math.PI / 2 + (i / points) * Math.PI, i % 2 ? r * inner : r, cx, cy)} L`).slice(0, -2)}Z`;
export const heart = (cx: number, cy: number, s: number) => `M${cx} ${cy + s}C${cx - s * 1.6} ${cy} ${cx - s} ${cy - s * 1.1} ${cx} ${cy - s * 0.35}C${cx + s} ${cy - s * 1.1} ${cx + s * 1.6} ${cy} ${cx} ${cy + s}Z`;
export const note = (x: number, y: number, f: string, s = 1) => G(`translate(${x} ${y}) scale(${s})`, E(0, 0, 34, 26, f, -20) + R(24, -130, 12, 132, f) + P('M36 -130q60 20 52 80q-12 -40 -52 -44Z', f));
export const wave = (y: number, amp: number, len: number, phase = 0) => `M${many(41, (i) => `${i * 20} ${Math.round(y + amp * Math.sin((i * 20) / len + phase))} L`).slice(0, -2)}`;

export const DESIGNS: Style[] = [
  // moon over the sea
  (p, n) => stars(p, n, 50, 380) + C(n(250, 550), 260, 120, p.light) + R(0, 450, 800, 350, p.mid) + many(14, (i) => R(n(120, 420), 470 + i * 24, n(90, 320), 7, p.light, 4, 0.7 - i * 0.04)),
  // mountains
  (p, n) => C(n(200, 600), 230, 100, p.accent) + P(`M-40 800L250 ${n(270, 340)}L560 800Z`, p.mid) + P(`M220 800L560 ${n(200, 300)}L900 800Z`, p.light, 0.9) + P(`M0 800L380 ${n(460, 540)}L760 800Z`, p.deep),
  // palm at sunset
  (p, n) => C(400, 480, 250, p.accent) + R(0, 560, 800, 240, p.mid) + S(`M220 800Q240 500 ${n(320, 380)} 300`, p.deep, 34) + many(7, (i) => S(`M350 300q${-190 + i * 66} ${-150 + Math.abs(3 - i) * 40} ${-260 + i * 90} ${40 + Math.abs(3 - i) * 20}`, p.deep, 26)),
  // cassette
  (p) => G('rotate(-8 400 400)', R(100, 220, 600, 380, p.light, 34) + R(130, 250, 540, 260, p.accent, 16) + R(180, 330, 440, 130, p.deep, 65) + C(260, 395, 44, p.light) + C(540, 395, 44, p.light) + C(260, 395, 16, p.deep) + C(540, 395, 16, p.deep) + R(160, 270, 480, 26, p.light, 6) + P('M220 600l40 -70h280l40 70Z', p.mid)),
  // boombox
  (p) => S('M230 300V210H570V300', p.light, 30) + R(80, 290, 640, 340, p.mid, 40) + C(225, 480, 115, p.deep) + C(575, 480, 115, p.deep) + C(225, 480, 60, p.accent) + C(575, 480, 60, p.accent) + R(345, 340, 110, 70, p.light, 8) + many(3, (i) => R(350 + i * 36, 440, 28, 120, p.light, 14)),
  // headphones
  (p, n) => many(6, (i) => O(400, 430, 120 + i * 75, p.mid, 3, 0.6)) + S('M190 470C170 140 630 140 610 470', p.light, 46) + R(130, 420, 130, 220, p.accent, 60) + R(540, 420, 130, 220, p.accent, 60) + note(n(360, 420), 560, p.light),
  // microphone
  (p) => many(16, (i) => S(`M${at((i / 16) * turn, 210, 400, 300)}L${at((i / 16) * turn, 360, 400, 300)}`, p.mid, 14)) + R(300, 130, 200, 320, p.light, 100) + many(5, (i) => R(300, 190 + i * 48, 200, 12, p.deep, 0, 0.55)) + S('M250 370C250 580 550 580 550 370', p.accent, 30) + R(385, 535, 30, 150, p.accent) + R(280, 675, 240, 30, p.accent, 15),
  // piano keys in perspective
  (p, n) => note(n(150, 300), 330, p.accent, 1.3) + note(n(450, 600), 230, p.light) + G('rotate(-12 400 600)', R(-80, 440, 960, 380, p.light) + many(14, (i) => R(-80 + i * 70, 440, 4, 380, p.deep)) + many(13, (i) => (i % 7 === 2 || i % 7 === 6 ? '' : R(-32 + i * 70, 440, 44, 230, p.deep, 6)))),
  // guitar
  (p, n) => G(`rotate(${n(25, 40)} 400 420)`, R(378, -60, 44, 420, p.light, 8) + R(362, -110, 76, 100, p.accent, 20) + C(400, 420, 125, p.accent) + C(400, 590, 175, p.accent) + C(400, 505, 55, p.deep) + R(340, 640, 120, 24, p.deep, 8) + many(4, (i) => R(386 + i * 9, -20, 2, 672, p.light))),
  // drum from above
  (p) => C(400, 400, 300, p.accent) + C(400, 400, 268, p.light) + many(10, (i) => C(Math.round(400 + 284 * Math.cos((i / 10) * turn)), Math.round(400 + 284 * Math.sin((i / 10) * turn)), 18, p.deep)) + many(4, (i) => O(400, 400, 50 + i * 45, p.mid, 4, 0.5)) + G('rotate(35 400 400)', R(120, 250, 520, 28, p.mid, 14) + C(640, 264, 30, p.mid)) + G('rotate(-35 400 400)', R(160, 250, 520, 28, p.mid, 14) + C(160, 264, 30, p.mid)),
  // speaker wall
  (p) => many(4, (i) => { const x = 200 + (i % 2) * 400, y = 200 + Math.floor(i / 2) * 400; return R(x - 185, y - 185, 370, 370, p.mid, 30) + C(x, y, 150, p.deep) + O(x, y, 110, p.light, 10, 0.5) + C(x, y, 62, i % 3 ? p.light : p.accent); }),
  // mirrored waveform
  (p, n) => many(36, (i) => { const h = Math.round((n(20, 180) + 160) * Math.sin((i / 35) * Math.PI) + 14); return R(8 + i * 22, 400 - h, 14, h * 2, i % 5 === 0 ? p.light : p.accent, 7); }),
  // floating notes
  (p, n) => many(5, (i) => S(wave(230 + i * 55, 60, 110), p.mid, 6)) + many(7, (i) => note(70 + i * 110, n(220, 620), i % 2 ? p.accent : p.light, n(7, 13) / 10)),
  // tuning fork
  (p) => many(7, (i) => O(400, 250, 60 + i * 60, p.accent, 8, 1 - i * 0.13)) + S('M330 110V400C330 500 470 500 470 400V110', p.light, 40) + R(380, 475, 40, 240, p.light, 20),
  // horn bell
  (p) => many(6, (i) => C(520 - i * 12, 330 - i * 4, 270 - i * 42, i % 2 ? p.deep : p.accent)) + S('M430 380L130 620C40 690 100 780 200 730L300 670', p.accent, 56) + many(3, (i) => R(230 + i * 55, 460 - i * 38, 22, 90, p.light, 11)),
  // radio dial
  (p, n) => R(60, 200, 680, 400, p.mid, 40) + R(100, 240, 600, 140, p.light, 16) + many(25, (i) => R(125 + i * 23, 260, 4, i % 4 ? 34 : 60, p.deep)) + R(n(200, 560), 250, 10, 120, p.accent) + C(220, 490, 66, p.deep) + C(580, 490, 66, p.deep) + many(5, (i) => R(320, 440 + i * 26, 160, 10, p.accent, 5)) + S('M560 200L700 60', p.light, 10),
  // metronome
  (p, n) => P('M250 720L340 130H460L550 720Z', p.mid) + P('M300 620L362 190H438L500 620Z', p.light) + many(9, (i) => R(380, 230 + i * 40, 40, 6, p.deep)) + G(`rotate(${n(-26, 26)} 400 640)`, R(392, 120, 16, 540, p.accent) + P('M360 250h80l-16 70h-48Z', p.accent)) + R(220, 690, 360, 50, p.accent, 12),
  // galaxy spiral
  (p, n) => stars(p, n, 40) + many(150, (i) => { const a = i * 0.21, r = i * 2.3; return C(Math.round(400 + r * Math.cos(a)), Math.round(400 + r * Math.sin(a)), Math.round(4 + i / 9), i % 3 ? p.accent : p.light, 0.9); }),
  // square tunnel
  (p, n) => many(10, (i) => G(`rotate(${i * n(6, 9)} 400 400)`, R(10 + i * 40, 10 + i * 40, 780 - i * 80, 780 - i * 80, [p.accent, p.deep, p.light, p.deep][i % 4], 24))),
  // spiral
  (p) => S(`M${many(260, (i) => `${at(i * 0.11, i * 1.7)} L`).slice(0, -2)}`, p.light, 22) + S(`M${many(260, (i) => `${at(i * 0.11 + Math.PI, i * 1.7)} L`).slice(0, -2)}`, p.accent, 22),
  // bulging checkerboard
  (p) => many(100, (i) => { const x = i % 10, y = Math.floor(i / 10); const k = 1.3 - Math.hypot(x - 4.5, y - 4.5) / 8; return (x + y) % 2 ? R(Math.round(x * 80 + 40 - 40 * k), Math.round(y * 80 + 40 - 40 * k), Math.round(80 * k), Math.round(80 * k), x < 5 === y < 5 ? p.light : p.accent, Math.round(20 * k)) : ''; }),
  // striped eclipse
  (p, n) => many(20, (i) => R(0, i * 40, 800, 20, p.mid)) + C(400, 400, 260, p.deep) + many(14, (i) => R(Math.round(400 - Math.sqrt(Math.max(0, 260 * 260 - (i * 37 - 240) ** 2))), 160 + i * 37, Math.round(2 * Math.sqrt(Math.max(0, 260 * 260 - (i * 37 - 240) ** 2))), 18, i < n(5, 8) ? p.light : p.accent)),
  // diagonal ribbons
  (p, n) => G('rotate(-35 400 400)', many(14, (i) => R(-300, -240 + i * 92, 1400, n(18, 70), [p.accent, p.mid, p.light, p.mid][i % 4]))),
  // honeycomb
  (p, n) => many(72, (i) => { const col = i % 8, row = Math.floor(i / 8); return P(poly(col * 112 + (row % 2) * 56 + 10, row * 97 + 20, 60, 6), [p.mid, p.mid, p.accent, p.deep, p.light][n(0, 4)]); }),
  // triangle mosaic
  (p, n) => many(64, (i) => { const x = (i % 8) * 100, y = Math.floor(i / 8) * 100, c = [p.mid, p.accent, p.light, p.deep]; return P(`M${x} ${y}h100v100Z`, c[n(0, 3)]) + P(`M${x} ${y}v100h100Z`, c[n(0, 3)]); }),
  // diamonds
  (p, n) => many(25, (i) => { const x = (i % 5) * 180 + 40, y = Math.floor(i / 5) * 180 + 40; return many(3, (k) => P(poly(x, y, 92 - k * 30, 4), [p.mid, p.accent, p.light][(k + n(0, 2)) % 3])); }),
  // scallop scales
  (p, n) => many(81, (i) => { const col = i % 9, row = Math.floor(i / 9); const x = col * 100 + (row % 2) * 50 - 20, y = row * 80 + 80; return C(x, y, 58, [p.mid, p.accent, p.light][(row + n(0, 1)) % 3]) + O(x, y, 34, p.deep, 8); }),
  // chevrons
  (p, n) => many(9, (i) => S(`M-20 ${i * 110 + 40}L${n(360, 440)} ${i * 110 - 110}L820 ${i * 110 + 40}`, [p.accent, p.light, p.mid][i % 3], 46)),
  // zigzag horizon
  (p, n) => C(400, 210, 110, p.light) + many(7, (i) => P(`M0 ${340 + i * 70}${many(8, (k) => `L${k * 100 + 50} ${290 + i * 70 + n(0, 20)}L${k * 100 + 100} ${340 + i * 70}`)}V800H0Z`, [p.accent, p.deep, p.mid][i % 3])),
  // plaid
  (p, n) => many(6, (i) => R(i * 140 + n(0, 60), 0, n(30, 90), 800, p.mid, 0, 0.75) + R(0, i * 140 + n(0, 60), 800, n(30, 90), p.accent, 0, 0.6)) + many(7, (i) => R(i * 120 + 40, 0, 6, 800, p.light, 0, 0.8) + R(0, i * 120 + 70, 800, 6, p.light, 0, 0.8)),
  // overlapping discs
  (p, n) => C(n(260, 320), 330, 230, p.accent, 0.8) + C(n(480, 540), 330, 230, p.light, 0.7) + C(400, n(490, 540), 230, p.mid, 0.85),
  // primary blocks
  (p, n) => { const a = n(240, 420), b = n(300, 500), c = n(540, 640); return R(0, 0, 800, 800, p.light) + R(0, 0, a, b, p.accent) + R(c, b, 800 - c, 800 - b, p.mid) + R(a, 0, 800 - a, 180, p.deep) + [R(a, 0, 22, 800, p.deep), R(c, 180, 22, 620, p.deep), R(0, b, 800, 22, p.deep), R(a, 180, 800 - a, 22, p.deep)].join(''); },
  // isometric cubes
  (p, n) => many(30, (i) => { const col = i % 5, row = Math.floor(i / 5); const x = col * 174 + (row % 2) * 87 + 20, y = row * 150 + 20; return n(0, 5) ? P(`M${x} ${y}l87 50l-87 50l-87 -50Z`, p.light) + P(`M${x - 87} ${y + 50}l87 50v100l-87 -50Z`, p.mid) + P(`M${x + 87} ${y + 50}l-87 50v100l87 -50Z`, p.accent) : ''; }),
  // big stars
  (p, n) => stars(p, n) + P(star(400, 420, 300), p.accent) + P(star(400, 420, 170), p.light) + P(star(400, 420, 80), p.mid) + many(5, () => P(star(n(60, 740), n(60, 220), n(20, 44), 4, 0.3), p.light)),
  // constellation
  (p, n) => { const pts = Array.from({ length: 11 }, (_, i) => [n(80 + i * 55, 130 + i * 55), n(140, 660)]); return stars(p, n, 90) + S(`M${pts.map((q) => q.join(' ')).join('L')}`, p.light, 3, 0.7) + pts.map(([x, y], i) => C(x, y, i % 3 ? 10 : 20, i % 3 ? p.light : p.accent)).join(''); },
  // ringed planet
  (p, n) => stars(p, n, 80) + G('rotate(-18 400 420)', C(400, 420, 190, p.accent) + R(230, 360, 340, 30, p.light, 15, 0.5) + R(260, 450, 300, 46, p.mid, 23, 0.8) + S('M218 448C40 520 180 580 400 545S780 420 582 390', p.light, 24)) + C(n(100, 200), n(120, 200), 46, p.mid),
  // comet
  (p, n) => stars(p, n, 90) + many(9, (i) => S(`M${560 + i * 6} ${240 + i * 6}Q${330 + i * 30} ${380 + i * 20} ${-40 + i * 40} ${640 + i * 22}`, i % 2 ? p.accent : p.mid, 22 - i * 2)) + C(590, 270, 90, p.light) + C(590, 270, 130, p.light, 0.25),
  // orbits
  (p, n) => C(400, 400, 80, p.accent) + many(5, (i) => { const r = 140 + i * 65, a = n(0, 628) / 100; return O(400, 400, r, p.light, 2, 0.45) + C(Math.round(400 + r * Math.cos(a)), Math.round(400 + r * Math.sin(a)), n(14, 34), [p.mid, p.light, p.accent][i % 3]); }),
  // crescent and hanging stars
  (p, n) => stars(p, n, 40) + C(400, 420, 230, p.light) + C(500, 360, 210, p.deep) + many(4, (i) => { const x = 90 + i * 210 + n(0, 50), y = n(90, 260); return S(`M${x} 0V${y}`, p.light, 3, 0.6) + P(star(x, y + 26, 30), p.accent); }),
  // total eclipse
  (p, n) => stars(p, n, 70) + many(6, (i) => C(400, 400, 330 - i * 26, p.accent, 0.12 + i * 0.05)) + C(400, 400, 190, p.light) + C(n(412, 432), n(370, 390), 186, p.deep),
  // aurora
  (p, n) => stars(p, n, 80, 500) + many(5, (i) => S(`M-40 ${200 + i * 70}C${n(150, 300)} ${n(40, 200)} ${n(450, 600)} ${n(300, 500)} 840 ${120 + i * 60}`, [p.accent, p.mid, p.light][i % 3], 60, 0.4)) + P(`M0 800V640l110 -90 90 70 130 -130 140 150 110 -70 220 120v110Z`, p.deep),
  // umbrella in rain
  (p, n) => many(60, () => { const x = n(0, 800), y = n(0, 760); return S(`M${x} ${y}l-14 40`, p.light, 5, 0.55); }) + P('M160 430C180 180 620 180 640 430q-60 -40 -120 0q-60 -40 -120 0q-60 -40 -120 0q-60 -40 -120 0Z', p.accent) + S('M400 250V640q0 50 -60 40', p.light, 18),
  // fat clouds
  (p, n) => C(n(520, 620), 190, 100, p.accent) + many(3, (k) => { const y = 340 + k * 170, x = n(-40, 200) + k * 90; return G(`translate(${x} ${y})`, C(100, 40, 80, p.light, 0.95 - k * 0.2) + C(210, 0, 110, p.light, 0.95 - k * 0.2) + C(330, 45, 75, p.light, 0.95 - k * 0.2) + R(60, 45, 310, 75, p.light, 37, 0.95 - k * 0.2)); }),
  // lightning
  (p, n) => C(250, 190, 120, p.mid) + C(420, 160, 150, p.mid) + C(580, 210, 115, p.mid) + R(140, 190, 550, 140, p.mid, 70) + P(`M430 290L290 ${n(500, 540)}h100L330 760L560 ${n(430, 460)}H440L520 290Z`, p.accent) + many(30, () => C(n(0, 800), n(380, 790), 4, p.light, 0.6)),
  // snowflakes
  (p, n) => many(7, (k) => { const x = k ? n(60, 740) : 400, y = k ? n(60, 740) : 400, r = k ? n(30, 80) : 260; return many(6, (i) => S(`M${x} ${y}L${at((i / 6) * turn, r, x, y)}M${at((i / 6) * turn, r * 0.6, x, y)}L${at((i / 6) * turn + 0.4, r * 0.82, x, y)}M${at((i / 6) * turn, r * 0.6, x, y)}L${at((i / 6) * turn - 0.4, r * 0.82, x, y)}`, k ? p.light : p.accent, k ? 5 : 16)); }),
  // daisy
  (p, n) => { const o = n(0, 60); return S('M400 520Q360 660 420 800', p.mid, 24) + many(14, (i) => E(400, 250, 46, 140, i % 2 ? p.light : p.accent, 0).replace('<ellipse', `<ellipse transform="rotate(${(i * 360) / 14 + o} 400 380)"`).replace(/ transform="rotate\(0 [^"]*\)"/, '')) + C(400, 380, 82, p.mid) + C(400, 380, 44, p.deep); },
  // leafy branch
  (p, n) => S('M90 760C260 600 420 420 700 80', p.light, 14) + many(12, (i) => { const x = 140 + i * 46, y = 700 - i * 52; return E(x + (i % 2 ? 70 : -70), y + (i % 2 ? 20 : -30), 80, 32, i % 3 ? p.mid : p.accent, i % 2 ? n(5, 30) : n(65, 100)); }),
  // cactus desert
  (p, n) => C(n(500, 620), 240, 120, p.accent) + P('M0 600q200 -90 420 -10t380 -40v250H0Z', p.mid) + G(`translate(${n(150, 300)} 0)`, R(60, 260, 100, 440, p.light, 50) + S('M70 470H0V360M150 540h80V420', p.light, 56)) + R(580, 520, 60, 190, p.deep, 30),
  // pine forest
  (p, n) => stars(p, n, 40, 300) + C(620, 160, 70, p.light) + many(3, (row) => many(7, (i) => { const x = i * 130 + (row % 2) * 65 + n(-20, 20), y = 460 + row * 140, h = n(220, 320); return P(`M${x} ${y - h}l80 ${h * 0.6}h-40l60 ${h * 0.4}h-200l60 ${-h * 0.4}h-40Z`, [p.mid, p.accent, p.deep][row]) + R(x - 10, y, 20, 40, p.deep); })),
  // lotus
  (p) => many(5, (i) => E(400, 620 + i * 34, 340 - i * 40, 12, p.light, 0, 0.4)) + many(7, (i) => P(`M400 560C${300} 420 340 260 400 190C460 260 500 420 400 560Z`, i % 2 ? p.accent : p.light, 0.92).replace('<path', `<path transform="rotate(${(i - 3) * 27} 400 560)"`)),
  // mushrooms
  (p, n) => many(3, (k) => { const x = [250, 560, 430][k], y = [420, 500, 640][k], s = [200, 150, 90][k]; return R(x - s / 5, y, s / 2.5, 800 - y, p.light, 30) + P(`M${x - s} ${y + 20}C${x - s} ${y - s * 1.3} ${x + s} ${y - s * 1.3} ${x + s} ${y + 20}Z`, k % 2 ? p.mid : p.accent) + many(5, () => C(x + n(-s / 2, s / 2), y - n(20, s * 0.6), n(10, 22), p.light)); }),
  // butterfly
  (p, n) => { const wing = P('M400 400C300 150 60 120 90 300C110 430 270 440 400 410Z', p.accent) + P('M400 410C240 430 130 520 200 640C280 750 380 580 400 430Z', p.mid) + C(210, 270, n(30, 55), p.light) + C(250, 560, n(20, 36), p.light); return wing + G('translate(800 0) scale(-1 1)', wing) + R(385, 280, 30, 300, p.light, 15) + S('M400 290Q360 190 300 170M400 290Q440 190 500 170', p.light, 8); },
  // fish school
  (p, n) => many(6, (i) => S(wave(80 + i * 140, 20, 60, i), p.mid, 8, 0.7)) + many(8, (i) => { const x = n(60, 640), y = 90 + i * 88, c = i % 3 ? p.accent : p.light; return E(x, y, 62, 32, c) + P(`M${x - 55} ${y}l-55 -34v68Z`, c) + C(x + 30, y - 8, 7, p.deep); }),
  // whale
  (p, n) => stars(p, n, 40, 300) + R(0, 520, 800, 280, p.mid) + P('M110 520C110 300 420 250 560 400C600 440 660 440 690 370C650 340 640 290 660 250C690 290 720 295 730 295C745 280 770 260 790 260C790 330 760 370 730 380C700 520 560 620 380 620C220 620 110 590 110 520Z', p.light) + C(230, 460, 16, p.deep) + S('M260 300q-20 -90 -80 -90M260 300q0 -110 70 -120', p.accent, 14) + many(4, (i) => S(wave(640 + i * 44, 14, 40, i), p.light, 5, 0.6)),
  // jellyfish
  (p, n) => many(40, () => C(n(0, 800), n(0, 800), n(3, 10), p.light, 0.35)) + P('M190 380C190 110 610 110 610 380q-50 40 -105 0q-52 40 -105 0q-52 40 -105 0q-52 40 -105 0Z', p.accent) + E(400, 260, 120, 60, p.light, 0, 0.35) + many(7, (i) => S(`M${230 + i * 57} 400c${n(-60, 60)} 100 ${n(-60, 60)} 160 ${n(-30, 30)} ${n(230, 350)}`, i % 2 ? p.light : p.mid, 14)),
  // birds at dusk
  (p, n) => C(400, 520, 260, p.accent) + R(0, 640, 800, 160, p.mid) + many(12, (i) => { const x = n(80, 700), y = n(90, 440), s = n(20, 55); return S(`M${x - s} ${y - s / 2}Q${x - s / 3} ${y - s / 2} ${x} ${y}Q${x + s / 3} ${y - s / 2} ${x + s} ${y - s / 2}`, i % 4 ? p.deep : p.light, 9); }),
  // night cat
  (p, n) => stars(p, n, 40, 400) + C(400, 330, 240, p.light) + R(0, 640, 800, 160, p.mid) + P('M330 640C280 500 320 420 370 400L360 310L405 350L450 345L500 300L495 400C530 440 540 560 510 640Z', p.deep) + S('M500 620q120 0 100 -130', p.deep, 30) + E(402, 400, 10, 15, p.accent) + E(458, 397, 10, 15, p.accent),
  // the eye
  (p, n) => many(24, (i) => S(`M${at((i / 24) * turn, 250)}L${at((i / 24) * turn, n(300, 390))}`, p.mid, 12)) + P('M80 400Q400 100 720 400Q400 700 80 400Z', p.light) + C(400, 400, 145, p.accent) + C(400, 400, 75, p.deep) + C(445, 355, 30, p.light),
  // sunglasses at golden hour
  (p) => R(0, 430, 800, 370, p.mid) + G('rotate(-6 400 400)', C(235, 420, 150, p.light) + C(565, 420, 150, p.light) + C(235, 420, 126, p.deep) + C(565, 420, 126, p.deep) + many(2, (i) => C(235 + i * 330, 455, 55, p.accent) + R(130 + i * 330, 470, 210, 9, p.deep) + R(145 + i * 330, 492, 180, 12, p.deep)) + S('M370 390q30 -30 60 0M90 390L20 340M710 390l70 -50', p.light, 18)),
  // heart echo
  (p, n) => many(8, (i) => P(heart(400, 390 + i * 4, 340 - i * 40), [p.mid, p.deep, p.accent, p.deep, p.light, p.deep, p.accent, p.light][i])) + many(6, () => P(heart(n(50, 750), n(50, 180), n(14, 30)), p.light, 0.8)),
  // hot-air balloons
  (p) => P('M0 800V640q200 -60 400 0t400 -20v180Z', p.mid) + many(3, (k) => { const x = [320, 620, 130][k], y = [290, 200, 500][k], s = [190, 90, 70][k]; return C(x, y, s, k === 1 ? p.light : p.accent) + E(x, y, s * 0.55, s, k ? p.mid : p.light) + E(x, y, s * 0.18, s, p.accent) + S(`M${x - s * 0.6} ${y + s * 0.78}L${x - s * 0.18} ${y + s * 1.35}M${x + s * 0.6} ${y + s * 0.78}L${x + s * 0.18} ${y + s * 1.35}`, p.light, 4) + R(Math.round(x - s * 0.2), Math.round(y + s * 1.35), Math.round(s * 0.4), Math.round(s * 0.3), p.light, 8); }),
  // kite
  (p, n) => C(150, 170, 90, p.light, 0.9) + P('M520 90L690 290L480 520L340 260Z', p.accent) + P('M520 90L480 520L340 260Z', p.mid) + S('M520 90L480 520M340 260L690 290', p.light, 8) + S(`M480 520C${n(300, 460)} 620 ${n(360, 520)} 690 180 800`, p.light, 6) + many(4, (i) => P(`M${440 - i * 60} ${575 + i * 50}l30 -20v40Zl-30 -20v40Z`, p.accent)),
  // sailboat
  (p, n) => C(n(180, 620), 250, 130, p.accent) + R(0, 540, 800, 260, p.mid) + S('M400 560V140', p.light, 10) + P('M415 150L640 500H415Z', p.light) + P('M385 220L220 500H385Z', p.accent) + P('M200 540H620L560 620H260Z', p.deep) + many(6, (i) => S(wave(640 + i * 30, 9, 34, i), p.light, 4, 0.5)),
  // lighthouse
  (p, n) => stars(p, n, 40, 400) + P(`M400 220L0 ${n(60, 140)}V340Z`, p.light, 0.3) + P(`M400 220L800 ${n(60, 140)}V340Z`, p.light, 0.3) + R(0, 620, 800, 180, p.mid) + P('M340 660L362 260H438L460 660Z', p.light) + P('M354 410h92l5 70H349Z', p.accent) + P('M347 530h106l4 70H343Z', p.accent) + R(352, 190, 96, 72, p.accent) + P('M340 195L400 130L460 195Z', p.deep) + C(400, 226, 24, p.light) + E(400, 680, 230, 50, p.deep),
  // city windows
  (p, n) => C(640, 150, 80, p.accent) + many(6, (i) => { const x = i * 135 - 10, h = n(280, 620), w = 122; return R(x, 800 - h, w, h, i % 2 ? p.mid : p.deep) + many(Math.floor((h - 40) / 55) * 3, (k) => (n(0, 2) ? R(x + 18 + (k % 3) * 34, 820 - h + Math.floor(k / 3) * 55, 18, 28, p.light, 3, 0.85) : '')); }),
  // suspension bridge
  (p, n) => C(400, 330, 150, p.accent) + R(0, 560, 800, 240, p.mid) + R(0, 500, 800, 34, p.deep) + R(190, 180, 36, 460, p.light) + R(574, 180, 36, 460, p.light) + S('M0 420Q100 390 208 190Q400 640 592 190Q700 390 800 420', p.light, 12) + many(17, (i) => R(24 + i * 47, 340 + Math.abs(8 - i) * 6, 5, 160 - Math.abs(8 - i) * 6, p.light, 0, 0.7)) + many(10, () => R(n(60, 700), n(590, 780), n(40, 130), 6, p.accent, 3, 0.7)),
  // open road
  (p, n) => C(400, 400, 190, p.accent) + R(0, 420, 800, 380, p.mid) + P('M360 420H440L760 800H40Z', p.deep) + many(6, (i) => P(`M${397 - i} ${440 + i * i * 10}h${6 + i * 2}l${i * 2} ${14 + i * 12}h${-10 - i * 6}Z`, p.light)) + many(2, (k) => S(`M${n(40, 120) + k * 620} 420v-${n(80, 160)}`, p.light, 10)),
  // rails into a tunnel
  (p) => many(5, (i) => P(`M${100 + i * 44} 800V${330 + i * 36}C${100 + i * 44} ${-30 + i * 80} ${700 - i * 44} ${-30 + i * 80} ${700 - i * 44} ${330 + i * 36}V800Z`, [p.mid, p.accent, p.mid, p.deep, p.light][i])) + S('M250 800L385 420M550 800L415 420', p.deep, 16) + many(8, (i) => R(380 - i * i * 3, 450 + i * i * 6, 40 + i * i * 6, 5 + i * 2, p.deep)),
  // colonnade
  (p, n) => R(0, 620, 800, 180, p.mid) + many(4, (i) => P(`M${40 + i * 190} 620V300a75 75 0 0 1 150 0v320Z`, p.accent) + P(`M${65 + i * 190} 620V310a50 50 0 0 1 100 0v310Z`, p.deep) + C(115 + i * 190, n(340, 520), 22, p.light)) + R(0, 120, 800, 60, p.light) + many(20, (i) => R(i * 42, 180, 24, 22, p.light)),
  // stairs to the sun
  (p, n) => C(n(520, 620), 200, 120, p.accent) + many(9, (i) => R(i * 90, 720 - i * 62, 90, 80 + i * 62, i % 2 ? p.mid : p.light) + R(i * 90, 720 - i * 62, 90, 14, p.accent)) + C(225, 510, 34, p.accent),
  // open door
  (p) => R(230, 130, 340, 560, p.light) + R(260, 160, 280, 530, p.accent) + P('M260 160L400 220V640L260 690Z', p.mid) + C(375, 430, 12, p.light) + P('M260 690H540L720 800H80Z', p.light, 0.5) + P(star(480, 290, 36, 4, 0.3), p.light),
  // window at night
  (p, n) => R(150, 110, 500, 540, p.light, 250) + R(180, 140, 440, 480, p.mid, 220) + C(n(440, 500), 290, 66, p.accent) + many(26, () => C(n(230, 570), n(220, 560), 3, p.light)) + R(390, 140, 20, 480, p.light) + R(180, 380, 440, 20, p.light) + R(120, 630, 560, 40, p.accent, 10) + P('M520 630q-30 -110 40 -110t40 110Z', p.deep) + many(3, (i) => E(540 + i * 25, 490 - i * 8, 14, 40, p.deep, i * 35 - 35)),
  // paper lanterns
  (p, n) => many(5, (i) => { const x = 90 + i * 155, y = n(180, 520), c = i % 2 ? p.light : p.accent; return S(`M${x} 0V${y - 90}`, p.light, 3) + E(x, y, 70, 88, c) + E(x, y, 30, 88, p.mid, 0, 0.35) + R(x - 34, y - 98, 68, 16, p.mid, 4) + R(x - 34, y + 82, 68, 16, p.mid, 4) + S(`M${x} ${y + 98}v${n(30, 90)}`, c, 6); }),
  // fireworks
  (p, n) => many(4, (k) => { const x = [260, 570, 480, 150][k], y = [280, 210, 500, 560][k], r = [190, 140, 100, 70][k], c = [p.accent, p.light, p.accent, p.light][k]; return many(18, (i) => S(`M${at((i / 18) * turn, r * 0.35, x, y)}L${at((i / 18) * turn, r * n(75, 100) / 100, x, y)}`, c, 8) + C(Math.round(x + r * 1.12 * Math.cos((i / 18) * turn)), Math.round(y + r * 1.12 * Math.sin((i / 18) * turn)), 6, c)); }) + P('M0 800v-90h90v-50h70v80h120v-60h90v70h150v-90h80v60h200v80Z', p.mid),
  // candles
  (p, n) => R(0, 660, 800, 140, p.mid) + many(5, (i) => { const x = 130 + i * 135, h = n(150, 380); return C(x, 660 - h - 60, 75, p.accent, 0.25) + R(x - 38, 660 - h, 76, h, p.light, 12) + P(`M${x} ${560 - h}q48 62 0 90q-48 -28 0 -90Z`, p.accent) + R(x - 3, 645 - h, 6, 18, p.deep); }),
  // coffee break
  (p) => E(400, 620, 290, 62, p.mid) + P('M220 330H580C580 520 510 620 400 620S220 520 220 330Z', p.light) + S('M575 370C700 350 690 500 545 510', p.light, 34) + E(400, 332, 180, 40, p.accent) + P(heart(400, 332, 24), p.light) + many(3, (i) => S(`M${310 + i * 90} 260c-50 -60 50 -90 0 -170`, p.light, 16, 0.6)),
  // bicycle
  (p, n) => C(n(480, 600), 210, 110, p.accent) + R(0, 620, 800, 180, p.mid) + O(220, 540, 130, p.light, 18) + O(580, 540, 130, p.light, 18) + many(12, (i) => S(`M220 540L${at((i / 12) * turn, 125, 220, 540)}M580 540L${at((i / 12) * turn, 125, 580, 540)}`, p.light, 2, 0.6)) + S('M220 540L330 380H520L400 540H220M330 380L400 540M580 540L505 330H450M300 345H360M330 380L315 345', p.accent, 18),
  // ferris wheel
  (p, n) => stars(p, n, 40, 500) + O(400, 350, 270, p.light, 12) + O(400, 350, 200, p.mid, 8) + many(10, (i) => { const x = Math.round(400 + 270 * Math.cos((i / 10) * turn)), y = Math.round(350 + 270 * Math.sin((i / 10) * turn)); return S(`M400 350L${x} ${y}`, p.light, 5) + R(x - 30, y - 6, 60, 52, i % 2 ? p.accent : p.light, 18); }) + S('M400 350L270 760M400 350L530 760', p.light, 20) + C(400, 350, 36, p.accent) + R(0, 750, 800, 50, p.mid),
  // circus tent
  (p, n) => stars(p, n, 30, 250) + P('M400 130L90 380H710Z', p.accent) + many(6, (i) => P(`M400 130L${90 + i * 103} 380h52Z`, p.light)) + R(130, 380, 540, 320, p.light) + many(5, (i) => R(130 + i * 108, 380, 54, 320, p.accent)) + P('M320 700C320 540 380 470 400 440C420 470 480 540 480 700Z', p.deep) + S('M400 130V60', p.light, 6) + P('M400 60h70l-70 36Z', p.accent) + R(0, 700, 800, 100, p.mid),
  // paper plane
  (p, n) => C(170, 620, 90, p.light, 0.3) + C(650, 180, 120, p.mid) + S(`M40 720C200 700 ${n(100, 220)} 420 330 440S420 620 300 590S320 400 480 370`, p.light, 7, 0.8).replace('<path', '<path stroke-dasharray="18 22"') + P('M740 180L440 330L560 370Z', p.light) + P('M740 180L560 370L600 480Z', p.accent) + P('M560 370L600 480L585 395Z', p.mid),
  // rocket
  (p, n) => stars(p, n, 90) + C(150, 650, 210, p.mid) + G(`rotate(${n(25, 40)} 420 360)`, P('M420 100C520 190 520 380 480 500H360C320 380 320 190 420 100Z', p.light) + C(420, 270, 46, p.mid) + O(420, 270, 46, p.accent, 14) + P('M365 420L280 540L365 500ZM475 420L560 540L475 500Z', p.accent) + P('M370 510h100l-50 170Z', p.accent) + P('M395 510h50l-25 95Z', p.light)),
  // visitor
  (p, n) => stars(p, n, 70) + P(`M340 340L200 800H600L460 340Z`, p.light, 0.25) + E(400, 320, 260, 76, p.mid) + P('M290 300C290 160 510 160 510 300Z', p.light) + E(400, 300, 112, 30, p.accent) + many(6, (i) => C(200 + i * 80, 340 + (i === 0 || i === 5 ? -10 : 14), 14, p.accent)) + note(n(370, 420), 640, p.accent, 1.2),
  // maze
  (p, n) => many(100, (i) => { const x = (i % 10) * 80, y = Math.floor(i / 10) * 80; return S(n(0, 1) ? `M${x} ${y}l80 80` : `M${x + 80} ${y}l-80 80`, n(0, 8) ? p.light : p.accent, 18); }) + C(400, 400, 46, p.accent),
  // double helix
  (p) => G('rotate(24 400 400)', many(22, (i) => { const y = -60 + i * 44, x = Math.round(150 * Math.sin(i / 2.6)); return S(`M${400 - x} ${y}H${400 + x}`, p.mid, 9) + C(400 - x, y, 26, p.accent) + C(400 + x, y, 26, p.light); })),
  // contour map
  (p, n) => { const a = n(0, 6), b = n(0, 6); return many(14, (k) => S(`M${many(37, (i) => { const t = (i / 36) * turn; return `${at(t, 30 + k * 34 + (12 + k * 3) * Math.sin(t * 3 + a) + 9 * Math.sin(t * 5 + b + k / 3), 380, 420)} L`; }).slice(0, -2)}Z`, k % 4 === 2 ? p.accent : p.light, k % 4 === 2 ? 8 : 3, 0.8)); },
  // two-stone ripples
  (p, n) => many(11, (i) => O(n(250, 254), 330, 30 + i * 44, p.accent, 9, 0.85) + O(550, n(470, 474), 30 + i * 44, p.light, 9, 0.75)),
  // stacked sines
  (p, n) => { const ph = n(0, 6); return many(15, (i) => S(wave(50 + i * 50, 8 + 62 * Math.sin((i / 14) * Math.PI), 70, ph + i * 0.45), i % 5 === 2 ? p.accent : p.light, i % 5 === 2 ? 14 : 6)); },
  // synth grid
  (p, n) => stars(p, n, 40, 330) + C(400, 400, 190, p.accent) + many(4, (i) => R(200, 340 + i * 24, 400, 5 + i * 3, p.deep)) + R(0, 420, 800, 380, p.deep) + many(17, (i) => S(`M400 380L${-800 + i * 150} 800`, p.mid, 4)) + many(8, (i) => S(`M0 ${430 + i * i * 7}H800`, p.light, 3, 0.7)),
  // pixel heart
  (p, n) => { const art = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']; return many(100, () => R(n(0, 19) * 40, n(0, 19) * 40, 34, 34, p.mid, 4, 0.6)) + art.map((row, y) => [...row].map((c, x) => (c === '1' ? R(120 + x * 80, 170 + y * 80, 74, 74, y < 2 && x < 3 ? p.light : p.accent, 8) : '')).join('')).join(''); },
  // tumbling dice
  (p, n) => many(3, (k) => { const x = [240, 540, 420][k], y = [260, 330, 590][k], v = n(1, 6); const dots = [[0, 0], [-1, -1], [1, 1], [1, -1], [-1, 1], [-1, 0], [1, 0]]; const use = [[0], [1, 2], [0, 1, 2], [1, 2, 3, 4], [0, 1, 2, 3, 4], [1, 2, 3, 4, 5, 6]][v - 1]; return G(`rotate(${n(-30, 30)} ${x} ${y})`, R(x - 110, y - 110, 220, 220, k === 1 ? p.accent : p.light, 40) + use.map((d) => C(x + dots[d][0] * 60, y + dots[d][1] * 60, 22, p.deep)).join('')); }),
  // four suits
  (p) => R(0, 0, 400, 400, p.light) + R(400, 400, 400, 400, p.light) + P(heart(200, 210, 110), p.accent) + P('M600 80L720 200L600 320L480 200Z', p.accent) + P(`${heart(0, 0, 100)}`, p.light).replace('<path', '<path transform="translate(200 580) scale(1 -1)"') + P('M200 600l40 110h-80Z', p.light) + C(600, 540, 58, p.deep) + C(540, 630, 58, p.deep) + C(660, 630, 58, p.deep) + P('M600 600l40 130h-80Z', p.deep),
  // swirl of balance
  (p, n) => G(`rotate(${n(-40, 40)} 400 400)`, C(400, 400, 290, p.light) + P('M400 110A290 290 0 0 1 400 690A145 145 0 0 1 400 400A145 145 0 0 0 400 110Z', p.accent) + C(400, 255, 44, p.accent) + C(400, 545, 44, p.light)) + many(3, (i) => O(400, 400, 320 + i * 40, p.mid, 8)),
  // pinwheel
  (p, n) => { const o = n(0, 60); return R(390, 400, 20, 400, p.light, 10) + G(`rotate(${o} 400 380)`, many(6, (i) => G(`rotate(${i * 60} 400 380)`, P('M400 380L400 90L560 210Z', p.accent) + P('M400 380L560 210L545 300Z', p.light)))) + C(400, 380, 34, p.mid); },
  // sunflower seeds
  (p) => many(260, (i) => { const a = i * 2.39996, r = 22 * Math.sqrt(i); return C(Math.round(400 + r * Math.cos(a)), Math.round(400 + r * Math.sin(a)), Math.round(5 + i / 24), [p.accent, p.light, p.mid][i % 13 > 7 ? 1 : i % 5 === 0 ? 2 : 0]); }),
  // peacock fan
  (p) => many(3, (row) => many(11 - row * 2, (i) => { const a = Math.PI + ((i + 0.5) / (11 - row * 2)) * Math.PI, r = 460 - row * 130, x = Math.round(400 + r * Math.cos(a)), y = Math.round(680 + r * Math.sin(a)); return S(`M400 680L${x} ${y}`, p.mid, 8) + C(x, y, 60, p.mid) + C(x, y, 38, p.light) + C(x, y, 24, p.accent) + C(x, y, 10, p.deep); })) + C(400, 700, 90, p.accent),
  // nautilus
  (p) => many(22, (i) => { const a = i * 0.55, r = 340 * Math.pow(0.88, i); return P(`M420 430L${at(a, r, 420, 430)}A${Math.round(r)} ${Math.round(r)} 0 0 1 ${at(a + 0.6, r * 0.93, 420, 430)}Z`, [p.light, p.accent, p.mid][i % 3]); }) + O(420, 430, 345, p.light, 4, 0.4),
  // pendulums
  (p) => R(0, 80, 800, 30, p.mid) + many(9, (i) => { const x = 80 + i * 80, a = Math.sin(i / 1.35) * 0.55, len = 300 + i * 34; const bx = Math.round(x + len * Math.sin(a)), by = Math.round(110 + len * Math.cos(a)); return S(`M${x} 110L${bx} ${by}`, p.light, 4) + C(bx, by, 34, i % 2 ? p.accent : p.light); }),
  // hourglass
  (p, n) => many(30, () => C(n(0, 800), n(0, 800), 3, p.light, 0.5)) + R(210, 110, 380, 44, p.accent, 20) + R(210, 646, 380, 44, p.accent, 20) + P('M250 154H550C550 300 420 360 420 400S550 500 550 646H250C250 500 380 440 380 400S250 300 250 154Z', p.light, 0.35) + P('M300 240H500Q470 330 400 385Q330 330 300 240Z', p.accent) + S('M400 385V600', p.accent, 8) + P('M280 646Q400 500 520 646Z', p.accent),
  // key to the song
  (p, n) => many(8, (i) => O(400, 400, 80 + i * 55, p.mid, 4, 0.5)) + G(`rotate(${n(-50, -30)} 400 400)`, O(240, 400, 100, p.accent, 54) + R(330, 375, 360, 50, p.accent, 10) + R(590, 420, 44, 90, p.accent, 6) + R(650, 420, 40, 60, p.accent, 6)) + P(star(n(560, 660), 200, 40, 4, 0.3), p.light),
  // love letter
  (p, n) => many(10, () => P(heart(n(40, 760), n(40, 760), n(14, 36)), p.accent, 0.5)) + G('rotate(-9 400 420)', R(140, 250, 520, 350, p.light, 18) + S('M150 265L400 450L650 265M150 585L320 390M650 585L480 390', p.mid, 9) + P(heart(400, 450, 52), p.accent)),
  // ladder to the moon
  (p, n) => stars(p, n, 70) + C(490, 210, 150, p.light) + C(445, 180, 28, p.mid, 0.4) + C(540, 260, 44, p.mid, 0.4) + S('M180 800L400 280M290 800L480 320', p.accent, 16) + many(9, (i) => S(`M${201 + i * 23} ${750 - i * 54}l${104 - i * 3} 4`, p.accent, 12)),
  // volcano
  (p, n) => many(14, () => C(n(260, 560), n(60, 300), n(16, 70), p.mid, 0.8)) + P('M40 800L320 340H480L760 800Z', p.mid) + P('M320 340H480L500 372q-30 30 -40 130q-20 30 -35 -60q-15 120 -40 80q-10 -90 -35 -100q-20 30 -50 -50Z', p.accent) + many(12, () => C(n(300, 500), n(150, 320), n(5, 12), p.accent)),
  // waterfall
  (p, n) => C(150, 140, 70, p.light) + P('M0 250H290V660H0Z', p.mid) + P('M510 250H800V660H510Z', p.mid) + R(290, 250, 220, 420, p.light, 0, 0.85) + many(9, (i) => S(`M${305 + i * 24} ${260 + n(0, 60)}v${n(150, 340)}`, p.accent, 8, 0.6)) + R(0, 650, 800, 150, p.accent) + many(14, () => C(n(270, 530), n(630, 690), n(16, 40), p.light, 0.9)),
  // small island
  (p, n) => C(n(520, 620), 200, 96, p.accent) + R(0, 520, 800, 280, p.mid) + E(360, 560, 230, 60, p.accent) + S('M350 550Q330 420 380 310', p.light, 20) + many(5, (i) => S(`M380 310q${-100 + i * 50} ${-80 + Math.abs(2 - i) * 30} ${-150 + i * 76} ${30 + Math.abs(2 - i) * 14}`, p.light, 16)) + many(9, (i) => R(n(60, 600), 640 + i * 17, n(60, 180), 5, p.light, 3, 0.6)),
];
