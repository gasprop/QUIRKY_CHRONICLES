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
check('video filter', (await page.locator('.song').count()) === 1 && (await page.locator('.song').getAttribute('href')) === '/song/mock-partial');
await page.getByRole('button', { name: 'All', exact: true }).click();
// Play in title order so A leads to B independently of the newest uploads.
await page.getByRole('combobox',{name:'Sort by'}).selectOption('az');
const clipped = await page.locator('.cover-title > span').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.parentElement.offsetHeight > e.closest('.cover').offsetHeight).length);
check('cover titles fit their art', clipped === 0, `${clipped} overflowing`);
await page.getByRole('link', { name: /Demo Track A/ }).click();
check('song has its own address', new URL(page.url()).pathname === '/song/mock-four-stems');
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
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

await page.locator('.speed select').selectOption('1.5');
const r0 = await time(); await wait(2000); const r1 = await time();
check('1.5x speed', Math.abs((r1 - r0) / 2 - 1.5) < 0.2, `rate=${((r1 - r0) / 2).toFixed(2)}`);
await page.locator('.speed select').selectOption('1');

await page.locator('.word').nth(20).click();
await wait(150);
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
await wait(150);
const p0 = await time(); await wait(500);
const p1 = await time();
check('pause holds position', Math.abs(p1 - p0) < 0.05, `${p0} -> ${p1}`);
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
{
  const r = await page.locator('.mini .seek-track').boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  check('mini player shows the moment under the pointer', /^\d+:\d\d\.\d$/.test(await page.locator('.mini .tip').textContent()));
  check('mini player shows played and total time', (await page.locator('.mini .seek-time').allTextContents()).every((t) => /^\d+:\d\d$/.test(t)));
  await page.mouse.move(2, 200);
}
await shot('library-mini');
await main.getByRole('link', { name: 'Listening' }).click();
await page.getByRole('button', { name: 'Back', exact: true }).isVisible();
await page.locator('.status').getByText(/Stems ready/).waitFor();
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
  await page.locator('.status').getByText(/Stems ready|device cache/).waitFor({ state: 'attached' });
  await wait(2500);
  await shot(`player-${name}`);
  const fits = await page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    return box('.bar .play').bottom <= innerHeight && box('.waveform').right <= innerWidth && box('.shell').width <= innerWidth && box('.stage').height > 150;
  });
  check(`${name} player fits one screen`, fits);
  if (w < 740) {
    for (const [tab, sel] of [['Mixer', '.channel'], ['Practice', '.checkpoint'], ['Downloads', '.downloads a'], ['Lyrics', '.word']]) {
      await view(tab);
      check(`${name} ${tab} tab shows its content`, await page.locator(sel).first().isVisible());
      if (tab === 'Mixer') await shot(`mixer-${name}`);
    }
  }
}
// lyric tools, favourites, memory and sharing
await page.setViewportSize({ width: 1280, height: 860 });
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
await page.goto(`${APP}/song/mock-four-stems`);
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
await page.locator('.word').nth(10).click();
await page.getByRole('button', { name: 'Play', exact: true }).click();
const sync = page.getByRole('button', { name: /Sync lyrics/ });
check('no sync button while following', (await sync.count()) === 0);
await page.locator('.lyrics').hover();
await page.mouse.wheel(0, 5000);
await sync.waitFor();
const scrolled = await page.locator('.lyrics').evaluate((e) => e.scrollTop);
await wait(1500);
check('scrolling away is not undone', (await page.locator('.lyrics').evaluate((e) => e.scrollTop)) === scrolled);
check('sync button is a small pill', (await sync.boundingBox()).width < 130, await sync.textContent());
await shot('sync-desktop');
await sync.click();
await wait(900);
const inView = () => page.evaluate(() => { const b = document.querySelector('.lyrics').getBoundingClientRect(); const w = document.querySelector('[data-current]').getBoundingClientRect(); return w.top >= b.top && w.bottom <= b.bottom; });
check('sync returns to the sung word', (await inView()) && (await sync.count()) === 0);
await page.getByRole('button', { name: 'Repeat this line' }).click();
const seen = [];
for (let i = 0; i < 20; i++) { await wait(250); seen.push(await time()); }
check('repeat line loops one line', seen.some((t, i) => i && t < seen[i - 1]) && Math.max(...seen) - Math.min(...seen) < 8, `${Math.min(...seen)}..${Math.max(...seen)}`);
await page.getByRole('button', { name: 'Repeat this line' }).click();
check('repeat line turns off', (await page.getByRole('button', { name: 'Loop', exact: true }).getAttribute('aria-pressed')) === 'false');
await page.keyboard.press('Escape');
await page.locator('body').click({ position: { x: 700, y: 75 } });
const l0 = await time(); await page.keyboard.press('.'); await wait(100); const l1 = await time();
check('next line key', l1 > l0, `${l0} -> ${l1}`);
await page.keyboard.press('?');
check('shortcut list opens', await page.getByRole('dialog').isVisible());
await page.keyboard.press('Escape');
const fontSize = () => page.locator('.lyrics').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
const menuItem = async (name) => { await page.getByRole('button', { name: 'More', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name }).click(); };
const f0 = await fontSize(); await menuItem(/Lyrics text size/);
check('text size grows', (await fontSize()) > f0);
await page.getByRole('button', { name: 'Favourite', exact: true }).click();
await page.locator('.speed select').selectOption('0.8');
await page.getByRole('button', { name: 'Mute drums' }).click();
await page.locator('canvas').click({ position: { x: (await page.locator('canvas').boundingBox()).width * 0.5, y: 10 } });
await page.getByRole('button', { name: 'Pause', exact: true }).click();
await menuItem('Share');
const link = await page.evaluate(() => navigator.clipboard.readText());
check('share copies a link to the moment', /\/song\/mock-four-stems\?t=2\d$/.test(link), link);
await page.reload();
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
check('mix and speed are remembered', (await page.locator('.speed select').inputValue()) === '0.8' && (await page.getByRole('button', { name: 'Mute drums' }).getAttribute('aria-pressed')) === 'true');
check('a reload carries on from the same place', (await time()) > 20, `t=${await time()}`);
// having listened to something else since, coming back offers the place instead of jumping to it
await page.evaluate(() => localStorage.removeItem('sv:now'));
await page.reload();
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
await page.getByRole('button', { name: /Resume from/ }).click();
await wait(400);
check('resume goes back to the place', (await time()) > 20, `t=${await time()}`);
await page.getByRole('button', { name: 'Pause', exact: true }).click().catch(() => {});
await page.goto(link);
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
check('shared link opens at that time', (await time()) >= 20 && new URL(page.url()).search === '', `t=${await time()}`);
await page.goto(`${APP}/library`);
await page.getByRole('button', { name: 'Favourites' }).click();
check('favourites filter', (await page.locator('.song').count()) === 1);
await shot('library-favourites');
await page.getByRole('button', { name: 'All', exact: true }).click();
await page.goto(`${APP}/song/mock-six-stems`);
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
await page.locator('canvas').click({ position: { x: (await page.locator('canvas').boundingBox()).width * 0.25, y: 10 } });
await page.getByText(/words in \d+s/).waitFor();
check('instrumental countdown', true);
await page.locator('canvas').click({ position: { x: (await page.locator('canvas').boundingBox()).width * 0.96, y: 10 } });
await page.getByRole('button', { name: 'Play', exact: true }).click();
await page.waitForURL('**/song/mock-long-title', { timeout: 8000 });
check('plays the next song at the end', true);

// words: tapping one jumps to it, and the sung one fills up
await page.goto(`${APP}/song/mock-four-stems`);
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
await page.locator('.word').nth(20).click();
await wait(150);
const at20 = await time();
await page.locator('.word').nth(6).click();
await wait(150);
check('tapping a word jumps to it', (await time()) < at20, `${at20} -> ${await time()}`);
await page.getByRole('button', { name: 'Play', exact: true }).click();
const fill = () => page.locator('.word.now').evaluate((e) => parseFloat(e.style.getPropertyValue('--fill'))).catch(() => -1);
const fills = [];
for (let i = 0; i < 6; i++) { fills.push(await fill()); await wait(70); }
check('karaoke fill moves through the word', new Set(fills).size > 2, fills.join(' '));
await shot('karaoke');
// no jump from one word to the next: the word just sung keeps the sung colour while it settles
const smooth = await page.evaluate(() => new Promise((done) => {
  const steps = []; let last = null;
  const tick = () => {
    const w = document.querySelector('.word.now');
    if (w) { const f = Number(w.style.getPropertyValue('--fill')); if (last && last.w === w) steps.push(f - last.f); last = { w, f }; }
    if (steps.length < 60) requestAnimationFrame(tick); else done(Math.max(...steps));
  };
  tick();
}));
check('fill advances in small steps', smooth < 0.2, `largest step ${smooth.toFixed(3)}`);

// three lyric formats
await page.getByRole('button', { name: 'Pause', exact: true }).click();
const modeButton = (name) => page.getByRole('group', { name: 'Lyrics mode' }).getByRole('button', { name, exact: true });
const words = () => page.locator('.lyrics .word').allTextContents();
const pureWords = await words();
check('pure has no badges or stretched words', (await page.locator('.hold').count()) === 0 && !pureWords.some((w) => /(\w)\1\1/.test(w)));
await modeButton('Practice').click();
await page.locator('.hold').first().waitFor();
check('practice marks held words with length and start', /^\[0\.4s\] \d\d:\d\d\.\d\d$/.test((await page.locator('.hold').first().textContent()).trim()), await page.locator('.hold').first().textContent());
await page.locator('.hold').nth(3).click();
await wait(150);
const stampText = (await page.locator('.hold').nth(3).textContent()).trim().split(' ')[1];
check('a timestamp jumps to that note', Math.abs((await time()) - Number(stampText.split(':')[1])) < 0.2, `${stampText} -> ${await time()}`);
await shot('practice');
await modeButton('Edit (Stretched)').click();
await wait(200);
const editWords = await words();
check('edit shows the stretched steps', editWords.length > pureWords.length && editWords.join(' ').includes('jumpppp') === false && editWords.length - pureWords.length === 2 * Math.floor(pureWords.length / 5), `${pureWords.length} -> ${editWords.length}`);
await page.locator('.word').nth(12).click();
await wait(150);
const t12 = await time();
await page.locator('.word').nth(2).click();
await wait(150);
check('click-to-seek works in edit', (await time()) < t12, `${t12} -> ${await time()}`);
await shot('edit');
await page.reload();
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
check('mode is remembered', (await modeButton('Edit (Stretched)').getAttribute('aria-pressed')) === 'true');
await modeButton('Pure').click();
await page.locator('.word').nth(12).click();
await wait(150);
check('click-to-seek works in pure', (await time()) > 5);
await view('Downloads');
const links = await page.locator('.downloads a').allTextContents();
check('both SRT files are offered', links.includes('↓ Pure SRT') && links.includes('↓ Stretched / Edit SRT'), links.join(' | '));
await view('Mixer');
await page.getByRole('button', { name: 'Play', exact: true }).click();

// queue, shuffle, repeat
await page.getByRole('button', { name: 'Queue' }).click();
check('queue shows what comes next', (await page.getByRole('dialog').locator('.rows li').count()) >= 2);
await shot('queue');
await page.keyboard.press('Escape');
await page.getByRole('button', { name: 'Repeat: off' }).click();
await page.getByRole('button', { name: 'Repeat: all' }).click();
check('repeat cycles to one', (await page.getByRole('button', { name: 'Repeat: one' }).count()) === 1);
await page.getByRole('button', { name: 'Repeat: one' }).click();

// lyric card, living artwork, full screen
await menuItem('Lyric card');
await wait(600);
check('lyric card is drawn', await page.locator('.card-preview').evaluate((c) => c.getContext('2d').getImageData(540, 300, 1, 1).data[3] === 255));
await shot('card');
const download = page.waitForEvent('download');
await page.getByRole('button', { name: 'Share / save image' }).click();
check('lyric card saves as an image', (await download).suggestedFilename().endsWith('.png'));
await page.keyboard.press('Escape');
await page.getByRole('button', { name: 'Living artwork' }).click();
await wait(1500);
const picture = () => page.locator('canvas.living-waves').evaluate((c) => c.toDataURL());
const frame = await picture(); await wait(400);
check('living artwork moves with the music', frame !== (await picture()));
check('lyrics stay on top of the living artwork', await page.locator('.word.now').isVisible());
await shot('living');
await page.getByRole('button', { name: 'Living artwork' }).click();
await page.getByRole('button', { name: 'Full screen' }).click();
check('full screen shows only words and transport', !(await page.locator('.aside').isVisible()) && (await page.locator('.stage').boundingBox()).width > 1200);
await shot('full');
await page.keyboard.press('Escape');
check('escape leaves full screen', await page.locator('.aside').isVisible());

// playlists, play next, download
await page.getByRole('button', { name: 'More', exact: true }).click();
await page.getByRole('textbox', { name: 'New playlist name' }).fill('Road trip');
await page.getByRole('button', { name: 'Create' }).click();
await page.getByRole('dialog').getByRole('button', { name: /Full Vault/ }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Remove offline copy' }).waitFor();
check('song can be saved for offline', true);
await shot('menu');
await page.keyboard.press('Escape');
await main.getByRole('link', { name: 'Playlists' }).click();
await page.getByRole('link', { name: /Road trip/ }).click();
check('playlist has the song', (await page.locator('.track').count()) === 1);
await shot('playlist');
// listening list: tapping a song lower down must not throw the list back to its first line
// (the mock catalog has 3 songs, so the list is squeezed short to make it scrollable at all)
await page.locator('.track').first().click();
await page.waitForTimeout(900);
await page.addStyleTag({ content: '.side ul { height: 100px !important; }' });
const sideBefore = await page.locator('.side ul').evaluate((el) => { el.scrollTop = 60; return el.scrollTop; });
await page.waitForTimeout(300);
await page.evaluate(() => { document.querySelectorAll('.side li button')[2]?.click(); });
await page.waitForTimeout(1500);
const sideAfter = await page.locator('.side ul').evaluate((el) => el.scrollTop);
check('song list keeps its scroll place when the song changes', sideBefore > 30 && sideAfter === sideBefore, `${sideBefore} -> ${sideAfter}`);
// playlist upgrades: running time, bulk add, inline rename, undoable remove
await main.getByRole('link', { name: 'Playlists' }).click();
await page.getByRole('link', { name: /Road trip/ }).click();
check('playlist shows its running time', (await page.locator('.playlist-head').innerText()).includes('min'));
await page.getByRole('button', { name: 'Add songs' }).click();
await page.locator('.pick-row input').first().check();
await page.getByRole('button', { name: /Add 1 song/ }).click();
check('songs can be added in bulk from the playlist', (await page.locator('.track').count()) === 2);
await page.getByRole('button', { name: 'Playlist options' }).click();
await page.getByRole('button', { name: 'Rename' }).click();
await page.getByRole('textbox', { name: 'Playlist name' }).fill('Road trip II');
await page.getByRole('textbox', { name: 'Playlist name' }).press('Enter');
check('playlist renames inline', (await page.locator('.playlist-titles h1').innerText()).toLowerCase() === 'road trip ii');
await page.locator('button[aria-label^="Remove "]').first().click();
check('removing a song offers undo', (await page.locator('.toast.global').innerText()).toLowerCase().includes('undo'));
await page.locator('.toast-action').click();
check('undo brings the song back', (await page.locator('.track').count()) === 2);
await main.getByRole('link', { name: 'Library' }).click();
await page.getByRole('button', { name: 'Downloaded' }).click();
check('downloaded filter', (await page.locator('.song').count()) === 1);
await page.getByRole('button', { name: 'All', exact: true }).click();

// a song without the newer files still shows its words
await page.goto(`${APP}/song/mock-long-title`);
await page.locator('.status').getByText(/Stems ready|device cache/).waitFor();
await page.getByRole('group', { name: 'Lyrics mode' }).getByRole('button', { name: 'Practice' }).click();
check('old songs fall back to their lyrics', (await page.locator('.lyrics .word').count()) > 10);
await page.getByRole('group', { name: 'Lyrics mode' }).getByRole('button', { name: 'Pure' }).click();
await main.getByRole('link', { name: 'Library' }).click();

// search by the words of a song
await page.getByRole('button', { name: 'Lyrics', exact: true }).click();
await page.getByRole('searchbox', { name: 'Search lyrics' }).fill('every word lights');
await page.locator('.hits button').first().waitFor();
check('lyric search finds a line', (await page.locator('.hits li').count()) >= 1);
await shot('search');
const stamp = await page.locator('.hits button small').last().textContent();
await page.locator('.hits button').last().click();
await wait(600);
const [sm, ss] = stamp.split(':').map(Number);
check('search result plays from that line', Math.abs((await time()) - (sm * 60 + ss)) < 4, `${stamp} -> ${await time()}`);
await main.getByRole('link', { name: 'Art' }).click();
check('art page is only artwork', (await page.locator('.gallery a, .gallery span').count()) === 0 && (await page.locator('main p').count()) === 0);
await page.waitForFunction(() => document.querySelectorAll('.gallery img').length > 0);
check('only a window of artwork is mounted at once', (await page.locator('.gallery img').count()) < 362);
// scroll through the gallery: the mounted window slides with the scroll position
// (362 generated designs + 3900 Ink Atlas files = 4262 tiles, never all in the page at once)
for (let i = 0; i < 120 && (await page.locator('.gallery img[alt="Artwork 4262"]').count()) === 0; i++) {
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await wait(250);
}
await page.waitForFunction(() => document.querySelectorAll('.gallery img[alt="Artwork 4262"]').length === 1, null, { timeout: 30000 });
check('the last of 4262 artworks is reachable', true);
check('still only a window mounted at the very bottom', (await page.locator('.gallery img').count()) <= 360);
check('ink atlas tiles at the end are served as thumbs', await page.locator('.gallery img').evaluateAll((els) => els.length > 0 && els.filter((e) => Number(e.alt.split(' ')[1]) > 362).every((e) => e.src.includes('/art-thumb/')) && els.some((e) => e.src.includes('/art-thumb/'))));
await shot('art');
check('app can be installed', (await (await fetch(`${APP}/manifest.webmanifest`)).json()).icons.length === 3);

for (const [w, h] of [[375, 640], [320, 568]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`${APP}/song/mock-long-title`);
  await page.locator('.status').getByText(/Stems ready|device cache/).waitFor({ state: 'attached' });
  await page.locator('.word').nth(3).click();
  await page.locator('.lyrics').hover();
  await page.mouse.wheel(0, 4000);
  await sync.waitFor();
  await wait(400);
  await shot(`sync-${w}`);
  const boxes = await page.evaluate(() => ['.sync', '.np-actions', '.stage', '.bar .play'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
  const [pill, actions, stage, play] = boxes;
  const cut = await page.evaluate(() => [...document.querySelectorAll('.nav a, .controls > *, .tools > *, .waveform, .np-top button, .tabs button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5); }).length);
  check(`${w}px nothing is cut off`, cut === 0, `${cut} outside the screen`);
  check(`${w}px lyric controls fit`, pill.left >= stage.left && pill.right <= stage.right && pill.bottom <= stage.bottom && actions.right <= w && play.bottom <= h, JSON.stringify(boxes.map((b) => [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)])));
}

// a phone with the screen locked: sound moves to the <audio> element, custom mix included
const phone = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
const locked = await phone.newPage();
locked.on('pageerror', (e) => errors.push(e.message));
await locked.addInitScript(() => {
  const real = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (this.tagName === 'AUDIO') window.deck = this; return real.call(this); };
  let state = 'visible';
  Object.defineProperty(document, 'visibilityState', { get: () => state });
  window.lock = (on) => { state = on ? 'hidden' : 'visible'; document.dispatchEvent(new Event('visibilitychange')); };
});
const deck = () => locked.evaluate(() => window.deck && { paused: window.deck.paused, t: window.deck.currentTime, src: window.deck.src });
await locked.goto(`${APP}/song/mock-four-stems`);
await locked.locator('.status').getByText(/Stems ready/).waitFor({ state: 'attached' });
await locked.getByRole('button', { name: 'Play', exact: true }).click();
await locked.waitForTimeout(1500);
const d1 = await deck();
check('untouched mix plays from the audio element', !!d1 && !d1.paused && d1.t > 0.5, JSON.stringify(d1));
check('lock screen shows the song', (await locked.evaluate(() => navigator.mediaSession.metadata?.title)) === 'Demo Track A');
await locked.locator('.tabs').getByRole('button', { name: 'Mixer' }).click();
await locked.getByRole('button', { name: 'Mute drums' }).click();
await locked.waitForTimeout(1500);
check('custom mix plays from the stems while visible', (await deck()).paused);
await locked.evaluate(() => window.lock(true));
await locked.waitForTimeout(1500);
const d2 = await deck();
check('locking keeps the custom mix playing', !d2.paused && d2.src !== d1.src && d2.t > 2, JSON.stringify(d2));
await locked.evaluate(() => window.lock(false));
await locked.waitForTimeout(600);
check('unlocking returns to the stems', (await deck()).paused);
await locked.evaluate(() => window.lock(true));
await locked.waitForTimeout(400);
await locked.evaluate(() => window.deck.currentTime = window.deck.duration - 0.4);
await locked.waitForURL('**/song/mock-six-stems', { timeout: 8000 });
await locked.waitForFunction(() => !window.deck.paused && window.deck.currentTime > 0.5, null, { timeout: 8000 }).catch(() => {});
const d3 = await deck();
check('next song starts by itself while locked', !d3.paused && d3.t > 0.5, JSON.stringify(d3));
await locked.screenshot({ path: shots ? `${shots}/locked.png` : undefined });
await phone.close();

// refreshing a song page must never flash the home page
const fresh = await browser.newPage();
fresh.on('pageerror', (e) => errors.push(e.message));
await fresh.addInitScript(() => {
  new MutationObserver(() => { if (document.querySelector('.hero')) window.sawHome = true; }).observe(document, { childList: true, subtree: true });
});
await fresh.goto(`${APP}/song/mock-six-stems`);
await fresh.locator('.status').getByText(/Stems ready|device cache/).waitFor();
check('reload on a song page never shows home', !(await fresh.evaluate(() => window.sawHome)));
await fresh.goto(`${APP}/?song=mock-four-stems`);
await fresh.locator('.status').getByText(/Stems ready|device cache/).waitFor();
check('old ?song= links redirect', new URL(fresh.url()).pathname === '/song/mock-four-stems');
await fresh.goto(`${APP}/nope`);
check('unknown address shows not found', await fresh.getByText('Page not found').isVisible());
check('no console errors or warnings', errors.length === 0, errors.join(' | '));
// the end of a song: replay, a countdown to the next one, or waiting to be asked
{
  const tab = await browser.newPage();
  await tab.goto(`${APP}/song/mock-six-stems`);
  await tab.locator('.status').getByText(/Stems ready|device cache/).waitFor({ state: 'attached' });
  const title = () => tab.locator('.np-top h1').textContent();
  const toEnd = async () => {
    const w = await tab.locator('.waveform').boundingBox();
    await tab.mouse.click(w.x + w.width * 0.95, w.y + w.height / 2);
    const play = tab.locator('.controls').getByRole('button', { name: 'Play', exact: true });
    if (await play.count()) await play.click();
    await tab.locator('.endcard').waitFor({ timeout: 8000 });
  };
  const first = await title();
  await toEnd();
  check('a countdown starts when a song ends', (await tab.locator('.ring').count()) === 1);
  await tab.locator('.endcard').getByRole('button', { name: 'Manual' }).click();
  await wait(6000);
  check('manual waits to be asked', (await title()) === first && (await tab.locator('.ring').count()) === 0);
  await tab.locator('.endcard').getByRole('button', { name: 'Replay' }).click();
  await wait(500);
  check('replay starts the song again', (await title()) === first && (await tab.locator('.endcard').count()) === 0);
  await toEnd();
  await tab.locator('.endcard').getByRole('button', { name: 'Auto' }).click();
  await tab.locator('.endcard').waitFor({ state: 'detached', timeout: 8000 });
  await wait(500);
  check('auto moves to the next song', (await title()) !== first, await title());
  await tab.close();
}

// the turntable on the home page: play, a band that mutes and solos, a waveform to seek with
{
  const tab = await browser.newPage({ viewport: { width: 390, height: 844 } });
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(APP);
  const record = tab.getByRole('button', { name: 'Play the record' });
  await record.waitFor();
  await record.click();
  await tab.getByRole('button', { name: 'Pause the record' }).waitFor();
  check('the record plays without leaving home', new URL(tab.url()).pathname === '/');
  const band = tab.locator('.bandmate');
  await tab.waitForTimeout(1500);
  await band.first().click();
  check('tapping a player silences them', (await band.first().getAttribute('aria-pressed')) === 'false');
  await band.first().click();
  await band.last().click({ delay: 700 });
  check('holding a player is a solo', (await tab.locator('.bandmate[data-solo]').count()) === 1 && (await tab.locator('.bandmate[data-off]').count()) === (await band.count()) - 1);
  const needle = tab.getByRole('slider', { name: 'Song position' });
  const before = Number(await needle.getAttribute('aria-valuenow'));
  await needle.press('ArrowRight');
  await tab.waitForTimeout(300);
  check('the strip moves through the song', Number(await needle.getAttribute('aria-valuenow')) >= before + 3);
  if (shots) await tab.screenshot({ path: `${shots}/home-turntable.png` });
  const faces = new Set();
  for (let i = 0; i < 45; i++) { faces.add(await tab.locator('.bandmate[data-solo] .face').innerHTML()); await tab.waitForTimeout(120); }
  check('the faces keep changing with the music', faces.size > 3, `${faces.size} faces`);

  // the singer's mouth opens for words and for nothing else (the six-stem fixture has a break from 6 s to 14 s)
  const singer = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await singer.goto(`${APP}/song/mock-six-stems`);
  await singer.getByRole('button', { name: 'Play', exact: true }).first().click();
  await singer.getByRole('link', { name: 'Stem Vault home' }).click();
  const scene = singer.locator('.scene');
  await scene.scrollIntoViewIfNeeded();
  const mouth = () => scene.locator('.stem-vocals .face').getAttribute('data-mouth');
  const seen = new Set();
  for (let i = 0; i < 20; i++) { seen.add(await mouth()); await singer.waitForTimeout(90); }
  check('the singer mouths the words', seen.has('open'));
  check('the word being sung is lit', await singer.locator('.sung .now').waitFor({ timeout: 3000 }).then(() => true, () => false));
  // jump to 7 s of the 32: inside the break
  const strip = await singer.getByRole('slider', { name: 'Song position' }).boundingBox();
  await singer.mouse.click(strip.x + strip.width * (7 / 32), strip.y + strip.height / 2);
  await singer.waitForTimeout(200);
  const quiet = new Set();
  for (let i = 0; i < 15; i++) { await singer.waitForTimeout(90); quiet.add(await mouth()); }
  check('and stays shut when nobody is singing', quiet.size === 1 && quiet.has('closed'), [...quiet].join());
  await singer.close();

  // the logo brings you back to the top from anywhere, on this page too
  await tab.evaluate(() => scrollTo(0, 700));
  await tab.getByRole('link', { name: 'Stem Vault home' }).click();
  await tab.waitForFunction(() => scrollY === 0, null, { timeout: 4000 }).catch(() => {});
  check('the logo scrolls home to the hero', (await tab.evaluate(() => scrollY)) === 0);

  // the closing poster has the whole screen to itself
  const navShown = () => tab.locator('.nav').evaluate((el) => getComputedStyle(el).visibility === 'visible');
  await tab.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await tab.waitForFunction(() => getComputedStyle(document.querySelector('.nav')).visibility === 'hidden', null, { timeout: 4000 }).catch(() => {});
  check('the navigation steps aside for the footer', !(await navShown()));
  await tab.getByRole('button', { name: 'Back to top' }).dispatchEvent('click'); // the card for a finished song may lie over it
  await tab.waitForFunction(() => scrollY === 0, null, { timeout: 4000 }).catch(() => {});
  await tab.waitForTimeout(600);
  check('and returns at the top', await navShown());

  // paragraphs: a section of the song is set apart from the next
  await tab.goto(`${APP}/song/mock-four-stems`);
  await tab.locator('.lyrics p[data-stanza]').first().waitFor();
  const gaps = await tab.locator('.lyrics p').evaluateAll((ps) => ps.slice(1).map((p, i) => ({ stanza: p.hasAttribute('data-stanza'), gap: p.getBoundingClientRect().top - ps[i].getBoundingClientRect().bottom })));
  const least = Math.min(...gaps.filter((g) => g.stanza).map((g) => g.gap)), most = Math.max(...gaps.filter((g) => !g.stanza).map((g) => g.gap));
  check('sections of the lyrics are set clearly apart', least > most * 2, `${most.toFixed(0)}px between lines, ${least.toFixed(0)}px between sections`);
  check('sections are named', (await tab.locator('.lyrics .section-name').first().textContent()) === 'Verse 1');

  // at the end the button offers the song again
  await tab.getByRole('button', { name: 'Play', exact: true }).first().click();
  const seek = tab.getByRole('slider', { name: 'Seek' }).first();
  const bar = await seek.boundingBox();
  await tab.mouse.click(bar.x + bar.width - 2, bar.y + bar.height / 2);
  await tab.mouse.move(2, 2);
  await tab.locator('.play.again').first().waitFor({ timeout: 8000 }).catch(() => {});
  check('a finished song offers a replay', (await tab.locator('.play.again').count()) > 0);
  await tab.waitForTimeout(900);
  if (shots) await tab.screenshot({ path: `${shots}/replay.png` });
  await tab.close();
}

// speed changes the tempo and leaves the pitch alone: the mock vocal stem is a steady 440 Hz tone
{
  const tab = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination && this instanceof GainNode) {
        const probe = (window.probe = this.context.createAnalyser());
        probe.fftSize = 32768;
        probe.smoothingTimeConstant = 0;
        connect.call(this, probe);
      }
      return connect.call(this, to, ...rest);
    };
  });
  await tab.goto(`${APP}/song/mock-six-stems`);
  await tab.locator('.status').getByText(/Stems ready|device cache/).waitFor({ state: 'attached' });
  await tab.getByRole('button', { name: 'Play', exact: true }).first().click();
  await tab.getByRole('button', { name: 'Solo vocals' }).click();
  const heard = [];
  for (const rate of ['0.5', '0.75', '1.25', '1.5', '1']) {
    await tab.locator('label.speed select').first().selectOption(rate);
    await tab.waitForTimeout(1600);
    heard.push(await tab.evaluate(() => {
      const bins = new Float32Array(window.probe.frequencyBinCount);
      window.probe.getFloatFrequencyData(bins);
      return Math.round((bins.indexOf(Math.max(...bins)) * window.probe.context.sampleRate) / window.probe.fftSize);
    }));
  }
  check('the pitch holds at every speed', heard.every((hz) => Math.abs(hz - 440) < 6), heard.join());

  // a full band on a wide screen: two at each side of the deck, singer and drummer behind it, mirrored
  await tab.getByRole('link', { name: 'Stem Vault home' }).click();
  await tab.locator('.scene[data-layout="flanked"]').waitFor();
  await tab.locator('.scene').scrollIntoViewIfNeeded();
  const deck = await tab.locator('.plinth').boundingBox();
  const spots = await tab.locator('.bandmate').evaluateAll((els) => els.map((el) => ({ behind: el.hasAttribute('data-behind'), x: el.getBoundingClientRect().x + el.getBoundingClientRect().width / 2 })));
  const middle = deck.x + deck.width / 2, off = spots.map((s) => Math.round(s.x - middle)).sort((a, b) => a - b);
  check('the line-up is symmetrical', off.length === 6 && off.every((x, i) => Math.abs(x + off[5 - i]) < 3), off.join());
  check('four players flank the turntable and two stand behind it', spots.filter((s) => s.behind).length === 2 && spots.every((s) => s.behind === Math.abs(s.x - middle) < deck.width * 0.35));
  await tab.close();
}

await browser.close();
process.exit(failed ? 1 : 0);
