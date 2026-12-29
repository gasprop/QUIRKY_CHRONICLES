// Renders a small WebP thumbnail of every Ink Atlas SVG into public/art-thumb/.
//
// Why: the SVG files carry a full-tile paper-grain filter (feTurbulence). Browsers
// re-rasterize that filter for every tile that scrolls by, which is the main scroll
// jank with thousands of artworks. A 320px WebP is already painted: decoding it as
// the tile and list covers scroll costs almost nothing, and the grain is baked in.
// The full SVG remains for the one large player view. (Rendering must go through
// Chromium — other SVG rasterizers draw these files differently.)
//
// Usage: node scripts/make-thumbs.mjs [--force]   (needs CHROME_PATH or a Playwright Chromium)
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SIZE = 320; // CSS tiles are <= ~260px; 320 keeps them crisp without bloating the deploy
const QUALITY = 62;
const PARALLEL = 4;
const force = process.argv.includes('--force');

const srcDir = 'public/art';
const outDir = 'public/art-thumb';
mkdirSync(outDir, { recursive: true });
const files = readdirSync(srcDir).filter((f) => f.endsWith('.svg')).sort();
const todo = files.filter((f) => force || !existsSync(join(outDir, f.replace(/\.svg$/, '.webp'))));
console.log(`thumbnails: ${files.length} artworks, ${todo.length} to render at ${SIZE}px`);

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: ['--no-sandbox'],
});
const pages = await Promise.all(Array.from({ length: PARALLEL }, () => browser.newPage({ viewport: { width: SIZE, height: SIZE } })));

let done = 0, bytes = 0;
const t0 = Date.now();
for (let start = 0; start < todo.length; start += PARALLEL) {
  await Promise.all(todo.slice(start, start + PARALLEL).map(async (file, i) => {
    const page = pages[i];
    await page.goto(`file://${join(process.cwd(), srcDir, file)}`, { waitUntil: 'load' });
    // the files declare their natural 720px size: shrink the drawing itself to the
    // thumbnail size first, so the shot is the whole artwork (not a top-left crop)
    await page.evaluate((s) => {
      const svg = document.querySelector('svg');
      if (svg) { svg.setAttribute('width', String(s)); svg.setAttribute('height', String(s)); }
      if (document.body) document.body.style.margin = '0'; // an SVG document has no <body>
    }, SIZE);
    const shot = await page.screenshot({ type: 'png' });
    const out = join(outDir, file.replace(/\.svg$/, '.webp'));
    await sharp(shot).resize(SIZE, SIZE).webp({ quality: QUALITY }).toFile(out);
    bytes += statSync(out).size;
    done++;
  }));
  if (done % 200 < PARALLEL) console.log(`  ${done}/${todo.length} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
await browser.close();
const total = readdirSync(outDir).filter((f) => f.endsWith('.webp')).reduce((a, f) => a + statSync(join(outDir, f)).size, 0);
console.log(`done: ${todo.length} rendered in ${((Date.now() - t0) / 1000).toFixed(0)}s, ${readdirSync(outDir).length} thumbnails, ${(total / 1048576).toFixed(1)} MB total`);
