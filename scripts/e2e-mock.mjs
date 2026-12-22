// Browser test against `npm run dev:mock`. CHROME_PATH=/path/to/chromium overrides the installed Chrome.
import { chromium } from 'playwright-core';
import './report.mjs';

const APP = process.env.APP_URL ?? 'http://localhost:5173';
const shots = process.env.SHOTS_DIR;
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const time = () => page.locator('.time > span').first().textContent()
  .then((t) => { const [m, s] = t.split(':'); return Number(m) * 60 + Number(s); });
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(APP);
await page.locator('.song').first().waitFor();
await wait(2000);
await shot('home-desktop');
const main = page.getByRole('navigation', { name: 'Main' });
await main.getByRole('link', { name: 'Library' }).click();
check('library has its own address', new URL(page.url()).pathname === '/library');
await shot('library-desktop');
await page.getByRole('searchbox', { name: 'Search songs' }).fill('track b');
check('search filters the library', (await page.locator('.song').count()) === 1);
await page.getByRole('searchbox', { name: 'Search songs' }).fill('');
await page.getByRole('button', { name: 'With video' }).click();
check('video filter', (await page.locator('.song').count()) === 0);
await page.getByRole('button', { name: 'All', exact: true }).click();
const clipped = await page.locator('.cover-title > span').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.parentElement.offsetHeight > e.closest('.cover').offsetHeight).length);
check('cover titles fit their art', clipped === 0, `${clipped} overflowing`);
await page.getByRole('link', { name: /Demo Track A/ }).click();
check('song has its own address', new URL(page.url()).pathname === '/song/mock-four-stems');
await page.getByText(/Stems ready|device cache/).waitFor();
await page.getByRole('button', { name: 'Pause', exact: true }).waitFor(); // a tapped song starts by itself
await wait(1500);
const t1 = await time();
check('plays', t1 > 1 && t1 < 2.8, `t=${t1}`);

await page.getByRole('button', { name: 'Vocals Only' }).click();
check('preset sets solo', (await page.getByRole('button', { name: 'Solo vocals' }).getAttribute('aria-pressed')) === 'true');
await page.getByRole('button', { name: 'Instrumental (No Vocals)' }).click();
check('instrumental mutes vocals', (await page.getByRole('button', { name: 'Mute vocals' }).getAttribute('aria-pressed')) === 'true');
await page.getByRole('button', { name: 'Full Mix' }).click();

const view = (name) => page.locator('.side-tabs, .tabs').getByRole('button', { name }).filter({ visible: true }).click();
await view('Practice');
await page.getByRole('button', { name: /^Chorus/ }).first().click();
await wait(300);
const t2 = await time();
check('checkpoint jumps to its time', t2 >= 24 && t2 < 25, `t=${t2}`);

await page.getByRole('button', { name: 'Set A' }).click();
await wait(1200);
await page.getByRole('button', { name: 'Set B' }).click();
const [aText, bText] = await page.locator('.loopbar b').allTextContents();
const sec = (t) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]);
let max = 0, min = 1e9;
for (let i = 0; i < 16; i++) { await wait(200); const t = await time(); max = Math.max(max, t); min = Math.min(min, t); }
check('A-B loop stays inside the range', min >= sec(aText) - 0.15 && max <= sec(bText) + 0.15 && max - min > 0.5, `A=${aText} B=${bText} seen ${min}..${max}`);
await page.getByRole('button', { name: 'Clear' }).click();

await page.locator('select').selectOption('1.5');
const r0 = await time(); await wait(2000); const r1 = await time();
check('1.5x speed', Math.abs((r1 - r0) / 2 - 1.5) < 0.2, `rate=${((r1 - r0) / 2).toFixed(2)}`);
await page.locator('select').selectOption('1');

await page.locator('.word').nth(20).click();
await wait(150);
const t3 = await time();
check('click word seeks', t3 >= 11 && t3 < 11.6, `t=${t3}`);
check('a word is highlighted', (await page.locator('.word.now, .word.past').count()) > 0);

const box = await page.locator('canvas').boundingBox();
await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);
await wait(150);
const t4 = await time();
check('waveform scrub', Math.abs(t4 - 36) < 1.5, `t=${t4}`);
await page.getByRole('button', { name: 'Pause' }).click();
const p0 = await time(); await wait(500);
check('pause holds position', Math.abs((await time()) - p0) < 0.05);
await shot('player-desktop');
await view('Downloads');
const targets = await page.locator('.downloads a').evaluateAll((links) => links.map((l) => l.target));
check('every download link opens a new tab', targets.length >= 7 && targets.every((t) => t === '_blank'), `${targets.length} links`);

// Null test on the real engine: identical stems, one inverted. Any offset between
// sources (even one sample) through start, loop wraps or rate changes leaves a residue.
const nulls = await page.evaluate(async () => {
  const { Engine } = await import('/src/audio/engine.ts');
  const run = async (setup, invert) => {
    const ctx = new OfflineAudioContext(1, 44100 * 4, 44100);
    const engine = new Engine(ctx);
    const make = (sign, len) => {
      const b = ctx.createBuffer(1, len, 44100);
      const d = b.getChannelData(0);
      let seed = 7;
      for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = sign * 0.2 * (seed / 2147483647 - 0.5); }
      return b;
    };
    engine.setBuffers({ x: make(1, 44100 * 3), y: make(invert ? -1 : 1, 44100 * 3) });
    setup(engine);
    const out = (await ctx.startRendering()).getChannelData(0);
    return out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  };
  const cases = {
    plain: (e) => e.play(),
    seek: (e) => { e.seek(1.2345); e.play(); },
    loop: (e) => { e.setLoop({ a: 0.5001, b: 0.8773 }); e.play(); },
    'loop 0.75x': (e) => { e.setRate(0.75); e.setLoop({ a: 0.3, b: 0.71 }); e.play(); },
    'rate change': (e) => { e.setLoop({ a: 0.3, b: 0.71 }); e.play(); e.setRate(1.3); },
  };
  const result = {};
  for (const [name, f] of Object.entries(cases)) result[name] = { inverted: await run(f, true), control: await run(f, false) };
  return result;
});
for (const [name, r] of Object.entries(nulls)) check(`null test: ${name}`, r.inverted === 0 && r.control > 0.05, `residue=${r.inverted} signal=${r.control.toFixed(3)}`);

await view('Mixer');
await page.getByRole('button', { name: 'Play', exact: true }).click();
await wait(3600);
await page.getByRole('button', { name: 'Previous song' }).click();
await wait(200);
check('previous restarts the song first', new URL(page.url()).pathname === '/song/mock-four-stems' && (await time()) < 1);
await page.getByRole('button', { name: 'Next song' }).click();
await page.waitForURL('**/song/mock-six-stems');
await page.goBack();
check('browser Back after switching songs returns to the library', new URL(page.url()).pathname === '/library', page.url());
await page.locator('.mini').getByRole('button', { name: 'Pause', exact: true }).waitFor();
check('keeps playing in the mini player on the library page', true);
await shot('library-mini');
await main.getByRole('link', { name: 'Listening' }).click();
await page.getByRole('button', { name: 'Back', exact: true }).isVisible();
await page.getByText(/Stems ready/).waitFor();
check('6 stems get 6 channels', (await page.locator('.channel').count()) === 6);

for (const [name, w, h] of [['phone', 375, 700], ['tablet', 820, 1100], ['landscape', 1024, 700]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(APP);
  await page.locator('.song >> nth=0').waitFor({ state: 'attached' });
  await wait(1900);
  check(`${name} home has no horizontal overflow`, (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await shot(`home-${name}`);
  await page.goto(`${APP}/library`);
  await page.locator('.song >> nth=0').waitFor();
  await shot(`library-${name}`);
  await page.getByRole('link', { name: /Demo Track A/ }).click();
  await page.getByText(/Stems ready|device cache/).waitFor({ state: 'attached' });
  await wait(2500);
  await shot(`player-${name}`);
  const fits = await page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    return box('.bar .play').bottom <= innerHeight && box('.waveform').right <= innerWidth && box('.shell').width <= innerWidth && box('.stage').height > 150;
  });
  check(`${name} player fits one screen`, fits);
  if (w < 900) {
    for (const [tab, sel] of [['Mixer', '.channel'], ['Practice', '.checkpoint'], ['Downloads', '.downloads a'], ['Lyrics', '.word']]) {
      await view(tab);
      check(`${name} ${tab} tab shows its content`, await page.locator(sel).first().isVisible());
      if (tab === 'Mixer') await shot(`mixer-${name}`);
    }
  }
}
// refreshing a song page must never flash the home page
const fresh = await browser.newPage();
fresh.on('pageerror', (e) => errors.push(e.message));
await fresh.addInitScript(() => {
  new MutationObserver(() => { if (document.querySelector('.hero')) window.sawHome = true; }).observe(document, { childList: true, subtree: true });
});
await fresh.goto(`${APP}/song/mock-six-stems`);
await fresh.getByText(/Stems ready|device cache/).waitFor();
check('reload on a song page never shows home', !(await fresh.evaluate(() => window.sawHome)));
await fresh.goto(`${APP}/?song=mock-four-stems`);
await fresh.getByText(/Stems ready|device cache/).waitFor();
check('old ?song= links redirect', new URL(fresh.url()).pathname === '/song/mock-four-stems');
await fresh.goto(`${APP}/nope`);
check('unknown address shows not found', await fresh.getByText('Page not found').isVisible());
check('no console errors or warnings', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
