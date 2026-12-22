import { type Style, many, C, O, R, P, S, G, at, turn, poly, star, heart, R0, glow, line, frame, loop } from './kit';

/** Pure form: modernist posters, op art and mathematics. */
export const FORM: Style[] = [
  // bauhaus still life
  (p, n) => R(0, 0, 800, 800, p.light) + R(60, 60, 330, 330, p.mid) + C(n(500, 620), 225, 165, p.accent) + P('M60 740L390 410V740Z', p.deep) + P('M420 420H740A320 320 0 0 1 420 740Z', p.deep) + C(225, 225, 90, p.light) + R(410, 60, 22, 680, p.deep) + S('M450 390H740', p.accent, 14),
  // phyllotaxis of rings
  (p) => many(150, (i) => { const a = i * 2.39996, r = 30 * Math.sqrt(i); return O(R0(400 + r * Math.cos(a)), R0(400 + r * Math.sin(a)), R0(6 + i / 7), i % 8 === 0 ? p.accent : p.light, 3, 0.85); }),
  // string-art parabolas
  (p) => [0, 90, 180, 270].map((q, k) => G(`rotate(${q} 400 400)`, many(21, (i) => S(`M80 ${80 + i * 32}L${80 + i * 32} 720`, k % 2 ? p.accent : p.light, 1.3, 0.75)))).join(''),
  // moiré twins
  (p, n) => { const d = n(18, 40); return many(40, (i) => O(400 - d, 400, 8 + i * 12, p.light, 4, 0.75) + O(400 + d, 400, 8 + i * 12, p.accent, 4, 0.75)); },
  // lissajous
  (p, n) => { const a = n(3, 5), b = a + 1; return frame(p.light, 0.3) + many(5, (k) => S(line(240, (i) => { const t = (i / 240) * turn; return [400 + Math.sin(a * t + k * 0.13) * (310 - k * 14), 400 + Math.sin(b * t) * (310 - k * 14)]; }), k % 2 ? p.accent : p.light, 2.5, 1 - k * 0.14)); },
  // rose curve
  (p, n) => { const k = n(4, 7); return glow('a', 400, 400, 340, p.accent, 0.35) + many(6, (j) => S(line(360, (i) => { const t = (i / 360) * turn, r = (330 - j * 48) * Math.cos(k * t); return [400 + r * Math.cos(t + j * 0.08), 400 + r * Math.sin(t + j * 0.08)]; }), j % 2 ? p.accent : p.light, 3)); },
  // spirograph
  (p, n) => { const k = n(11, 17); return S(line(720, (i) => { const t = (i / 720) * turn * 5; return [400 + 215 * Math.cos(t) + 130 * Math.cos((t * k) / 5), 400 + 215 * Math.sin(t) - 130 * Math.sin((t * k) / 5)]; }), p.light, 2) + O(400, 400, 372, p.accent, 8) + C(400, 400, 26, p.accent); },
  // twisting squares
  (p) => many(26, (i) => G(`rotate(${i * 5.2} 400 400) translate(400 400) scale(${Math.pow(0.905, i).toFixed(3)}) translate(-400 -400)`, R(90, 90, 620, 620, i % 2 ? p.deep : [p.light, p.accent][(i / 2) % 2]))),
  // vasarely swell
  (p, n) => { const fx = n(300, 500), fy = n(300, 500); return many(196, (i) => { const x = 70 + (i % 14) * 51, y = 70 + Math.floor(i / 14) * 51, d = Math.hypot(x - fx, y - fy), k = Math.max(0, 1 - d / 330); const X = R0(x + (x - fx) * k * 0.3), Y = R0(y + (y - fy) * k * 0.3); return d < 190 ? C(X, Y, R0(12 + 20 * k), p.accent) : R(X - 14, Y - 14, 28, 28, p.light, 5, 0.85); }); },
  // bridget riley waves
  (p) => many(27, (i) => S(line(50, (j) => [j * 16, i * 32 - 20 + Math.sin(j / 4 + Math.sin(i / 4) * 2.4) * 30]), i % 9 === 4 ? p.accent : p.light, 14)),
  // isometric impossible stairs
  (p) => many(6, (row) => many(6 - row, (i) => { const x = 130 + i * 108 + row * 54, y = 650 - row * 96; return P(`M${x} ${y}l54 -30l54 30l-54 30Z`, p.light) + P(`M${x} ${y}l54 30v66l-54 -30Z`, p.accent) + P(`M${x + 108} ${y}l-54 30v66l54 -30Z`, p.mid); })) + C(400, 75, 34, p.accent),
  // penrose triangle
  (p) => glow('a', 400, 440, 340, p.mid) + P('M352 120H448L724 600L676 684H600L400 336L268 566H180Z', p.light) + P('M180 566H500L548 650H228L180 566Z', p.accent) + P('M352 120L124 516L180 614L400 232L572 532H668Z', p.mid) + S('M352 120H448L724 600L676 684H124L76 600Z', p.light, 4),
  // golden ratio
  (p) => { let x = 60, y = 170, w = 680, out = ''; const h = 420; const cols = [p.mid, p.accent, p.deep, p.light, p.mid, p.accent, p.deep, p.light]; let W = w, H = h; for (let i = 0; i < 8; i++) { const s = Math.min(W, H); const d = i % 4; const sx = d === 2 ? x + W - s : x, sy = d === 3 ? y + H - s : y; out += R(R0(sx), R0(sy), R0(s), R0(s), cols[i]) + S(`M${R0(sx)} ${R0(sy)}h${R0(s)}v${R0(s)}h${-R0(s)}Z`, p.light, 2); const cx = d === 0 || d === 3 ? sx + s : sx, cy = d === 0 || d === 1 ? sy + s : sy; const a0 = [Math.PI, -Math.PI / 2, 0, Math.PI / 2][d]; out += S(line(16, (k) => [cx + s * Math.cos(a0 + (k / 16) * Math.PI / 2), cy + s * Math.sin(a0 + (k / 16) * Math.PI / 2)]), p.light, 7); if (d === 0) { x += s; W -= s; } else if (d === 1) { y += s; H -= s; } else if (d === 2) W -= s; else H -= s; } return out; },
  // hypnotic hexagons
  (p, n) => { const t = n(3, 6); return many(18, (i) => G(`rotate(${i * t} 400 400)`, P(poly(400, 400, 430 - i * 24, 6), i % 2 ? p.deep : i % 4 ? p.accent : p.light))); },
  // suprematist flight
  (p, n) => R(0, 0, 800, 800, p.light) + G(`rotate(${n(-34, -18)} 400 400)`, R(150, 180, 330, 90, p.deep) + R(250, 330, 420, 34, p.accent) + R(160, 420, 150, 150, p.mid) + C(560, 190, 62, p.accent) + R(360, 450, 300, 14, p.deep) + R(390, 490, 210, 14, p.deep) + R(520, 560, 60, 180, p.deep) + P('M120 620L330 640L190 740Z', p.accent)) + S('M90 110L710 700', p.deep, 3),
  // neo-plastic grid
  (p, n) => { const a = n(220, 320), b = n(470, 570), c = n(230, 340), d = n(500, 600); return R(0, 0, 800, 800, p.light) + R(0, 0, a, c, p.accent) + R(b, d, 800 - b, 800 - d, p.mid) + R(a, d, b - a, 800 - d, p.deep, 0, 0.9) + [a, b].map((x) => R(x - 10, 0, 20, 800, '#141210')).join('') + [c, d].map((y) => R(0, y - 10, 800, 20, '#141210')).join(''); },
  // nested arches, mirrored like water
  (p) => [p.light, p.accent, p.mid, p.light, p.accent, p.deep].map((c, i) => { const r = 300 - i * 46; return P(`M${400 - r} 400A${r} ${r} 0 0 1 ${400 + r} 400Z`, c) + P(`M${400 - r} 410A${r} ${r} 0 0 0 ${400 + r} 410Z`, c, 0.45); }).join('') + many(7, (i) => R(0, 450 + i * 44, 800, 4 + i, p.deep)),
  // overlapping translucent discs
  (p, n) => R(0, 0, 800, 800, p.light) + [[310, 320, 210, p.accent], [500, 340, 190, p.mid], [400, 500, 230, p.deep], [n(180, 260), 560, 90, p.accent], [n(560, 640), 590, 110, p.mid]].map(([x, y, r, c]) => C(x as number, y as number, r as number, c as string, 0.72)).join('') + S('M60 400H740M400 60V740', p.deep, 2, 0.5) + O(400, 400, 330, p.deep, 2, 0.5),
  // flower of life
  (p) => { const r = 82; let out = ''; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = 400 + r * (i + j / 2), y = 400 + r * j * 0.866; if (Math.hypot(x - 400, y - 400) < 2.4 * r) out += O(R0(x), R0(y), r, p.light, 2.5, 0.85); } return glow('a', 400, 400, 300, p.accent, 0.5) + out + O(400, 400, 270, p.accent, 5) + O(400, 400, 292, p.accent, 2); },
  // star of interlaced lines
  (p, n) => { const points = 24, skip = [7, 9, 11][n(0, 2)]; return O(400, 400, 340, p.accent, 3) + many(points, (i) => S(`M${at((i / points) * turn, 340)}L${at(((i + skip) / points) * turn, 340)}`, p.light, 1.8)) + many(points, (i) => C(...(at((i / points) * turn, 340).split(' ').map(Number) as [number, number]), 8, p.accent)); },
  // eight-fold tile
  (p) => many(16, (i) => { const x = 100 + (i % 4) * 200, y = 100 + Math.floor(i / 4) * 200; return P(poly(x, y, 98, 4, 0), p.accent) + P(poly(x, y, 98, 4, Math.PI / 4), p.accent) + P(star(x, y, 72, 8, 0.62), p.light) + P(poly(x, y, 34, 8), p.mid) + C(x, y, 12, p.light); }) + many(9, (i) => P(poly(200 + (i % 3) * 200, 200 + Math.floor(i / 3) * 200, 34, 4), p.light)),
  // light through a prism
  (p) => P('M400 180L600 540H200Z', p.mid) + S('M400 180L600 540H200Z', p.light, 5) + S('M0 440L300 362', p.light, 10) + P('M300 362L495 350L495 372Z', p.light, 0.8) + ['#e0624f', '#e8935a', '#eab85a', '#8fab84', '#4f9ca0', '#6c74b0'].map((c, i) => P(`M495 ${350 + i * 4}L800 ${300 + i * 62}V${348 + i * 62}L495 ${354 + i * 4}Z`, c)).join(''),
  // strange attractor dust
  (p, n) => { let x = 0.1, y = 0.1; const a = -1.4 - n(0, 10) / 100, b = 1.6, c = 1, d = 0.7; let one = '', two = ''; for (let i = 0; i < 1400; i++) { const nx = Math.sin(a * y) + c * Math.cos(a * x), ny = Math.sin(b * x) + d * Math.cos(b * y); x = nx; y = ny; const q = `M${R0(400 + x * 170)} ${R0(400 + y * 200)}h.1`; if (i % 3) one += q; else two += q; } return S(one, p.light, 4, 0.75) + S(two, p.accent, 7, 0.9); },
  // recursive circles
  (p) => { let out = ''; const go = (x: number, y: number, r: number, d: number) => { out += C(x, y, r, [p.accent, p.deep, p.light, p.mid][d % 4]); if (d < 3) for (const k of [-1, 1]) go(x + k * r / 2, y, r / 2, d + 1); }; go(400, 400, 350, 0); return out + O(400, 400, 372, p.light, 3); },
  // sierpinski
  (p) => { let out = ''; const go = (x: number, y: number, s: number, d: number) => { if (!d) { out += `M${R0(x)} ${R0(y)}l${R0(s / 2)} ${R0(s * 0.866)}h${-R0(s)}Z`; return; } go(x, y, s / 2, d - 1); go(x - s / 4, y + s * 0.433, s / 2, d - 1); go(x + s / 4, y + s * 0.433, s / 2, d - 1); }; go(400, 90, 700, 5); return glow('a', 400, 500, 380, p.accent, 0.5) + P(out, p.light); },
  // fractal tree
  (p, n) => { const spread = n(38, 52) / 100; const tiers: string[] = ['', '', '', '', '', '', '', '']; const go = (x: number, y: number, a: number, len: number, d: number) => { const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len; tiers[d] += `M${R0(x)} ${R0(y)}L${R0(nx)} ${R0(ny)}`; if (d < 7) { go(nx, ny, a - spread, len * 0.76, d + 1); go(nx, ny, a + spread, len * 0.76, d + 1); } }; go(400, 760, -Math.PI / 2, 180, 0); return C(400, 330, 260, p.accent, 0.3) + tiers.map((d, i) => S(d, i > 5 ? p.accent : p.light, Math.max(2, 26 - i * 4))).join(''); },
  // topographic rings
  (p, n) => { const s = n(0, 60) / 10; return many(17, (k) => S(line(90, (i) => { const t = (i / 90) * turn, r = 20 + k * 27 + Math.sin(t * 3 + s) * k * 4 + Math.cos(t * 5 - s * 2) * k * 2; return [400 + r * Math.cos(t), 400 + r * Math.sin(t) * 0.86]; }), k % 5 === 2 ? p.accent : p.light, k % 5 === 2 ? 5 : 2, 0.85)); },
  // wireframe torus
  (p) => many(40, (i) => { const a = (i / 40) * turn; return loop(R0(400 + 170 * Math.cos(a)), R0(400 + 90 * Math.sin(a)), 150, 150, i % 5 ? p.light : p.accent, 1.4); }),
  // a sphere made of latitude
  (p) => glow('a', 310, 300, 300, p.accent, 0.7) + many(19, (i) => { const lat = ((i - 9) / 10) * (Math.PI / 2), y = R0(400 + 300 * Math.sin(lat)), rx = R0(300 * Math.cos(lat)); return S(`M${400 - rx} ${y}Q400 ${y + rx * 0.62} ${400 + rx} ${y}`, p.light, 4); }) + O(400, 400, 300, p.light, 3) + many(2, (i) => loop(400, 400, 360, 70, p.accent, 8 - i * 6, 1, -18 + i * 3)),
  // woven bands
  (p) => many(7, (i) => R(70 + i * 100, 0, 62, 800, i % 2 ? p.mid : p.accent)) + many(7, (j) => R(0, 70 + j * 100, 800, 62, p.light)) + many(49, (k) => { const i = k % 7, j = Math.floor(k / 7); return (i + j) % 2 ? R(70 + i * 100, 62 + j * 100, 62, 78, i % 2 ? p.mid : p.accent) : ''; }),
  // concentric quarter fans
  (p, n) => many(16, (i) => { const x = (i % 4) * 200, y = Math.floor(i / 4) * 200, q = n(0, 3); return G(`rotate(${q * 90} ${x + 100} ${y + 100})`, [200, 160, 120, 80, 40].map((r, k) => P(`M${x} ${y}h${r}A${r} ${r} 0 0 1 ${x} ${y + r}Z`, [p.accent, p.deep, p.light, p.mid, p.accent][k])).join('')); }),
  // deco sun gate
  (p) => R(0, 0, 800, 800, p.deep) + frame(p.accent, 0.9) + many(17, (i) => S(`M400 620L${at(Math.PI + (i / 16) * Math.PI, 500, 400, 620)}`, p.accent, i % 2 ? 2 : 6)) + [250, 205, 160].map((r, i) => P(`M${400 - r} 620A${r} ${r} 0 0 1 ${400 + r} 620Z`, [p.accent, p.deep, p.light][i])).join('') + many(5, (i) => R(90 + i * 24, 626 + i * 24, 620 - i * 48, 10, p.accent)) + P(star(400, 130, 46, 8, 0.35), p.light),
  // ink calligraphy swash
  (p, n) => R(0, 0, 800, 800, p.light) + S(`M110 ${n(480, 560)}C180 150 470 110 500 300S250 640 420 650S700 380 700 210`, p.deep, 66) + S(`M118 ${n(480, 560)}C200 180 450 140 480 300`, p.light, 6, 0.7) + S('M130 690Q420 740 690 620', p.deep, 14) + C(640, 620, 14, p.deep) + R(620, 660, 88, 88, p.accent, 8) + P(heart(664, 706, 24), p.light),
  // falling dominoes of colour
  (p) => many(14, (i) => { const a = Math.min(80, Math.max(0, (i - 4) * 11)); return G(`rotate(${a} ${90 + i * 47} 600)`, R(70 + i * 47, 320, 24, 280, [p.light, p.accent, p.mid][i % 3], 6)); }) + R(0, 600, 800, 18, p.light) + C(90, 280, 30, p.accent),
  // kaleidoscope
  (p, n) => { const a = n(120, 200), b = n(210, 300); return many(12, (i) => G(`rotate(${i * 30} 400 400)`, P(`M400 400L${400 - 60} ${400 - b}L400 ${400 - 360}L460 ${400 - b}Z`, i % 2 ? p.accent : p.mid) + C(400, 400 - a, 30, p.light) + P(poly(400, 400 - b - 20, 26, 3), p.deep) + S(`M400 400L400 ${400 - a}`, p.light, 3))) + C(400, 400, 56, p.light) + P(star(400, 400, 44, 12, 0.6), p.accent); },
  // clockwork
  (p, n) => frame(p.accent, 0.35) + [[300, 320, 170, 16], [545, 470, 125, 12], [300, 590, 92, 9], [600, 210, 78, 8]].map(([x, y, r, teeth], k) => G(`rotate(${n(0, 40)} ${x} ${y})`, many(teeth, (i) => G(`rotate(${(i * 360) / teeth} ${x} ${y})`, R(x - 14, y - r - 24, 28, 36, k % 2 ? p.light : p.accent, 5))) + C(x, y, r, k % 2 ? p.light : p.accent) + C(x, y, r * 0.72, p.mid) + many(5, (i) => G(`rotate(${i * 72} ${x} ${y})`, R(x - 8, y - r * 0.76, 16, r * 0.76, k % 2 ? p.light : p.accent))) + C(x, y, r * 0.22, k % 2 ? p.accent : p.light) + C(x, y, 9, p.deep))).join(''),
];
