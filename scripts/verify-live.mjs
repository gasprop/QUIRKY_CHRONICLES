// Live checks: Hugging Face CORS / Range, then the deployed site in real Chrome (which decodes AAC + H.264).
//   APP_URL=https://<site> node scripts/verify-live.mjs
import { chromium } from 'playwright-core';
import './report.mjs';

const BASE = 'https://huggingface.co/datasets/aryanhubhaimai/music-stem-vault/resolve/main/';
const APP = process.env.APP_URL;
if (!APP) throw new Error('Set APP_URL');
const origin = new URL(APP).origin;
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };
const note = (m) => console.log(`NOTE  ${m}`);

async function ranged(path) {
  const res = await fetch(BASE + path, { headers: { Origin: origin, Range: 'bytes=0-99' } });
  const bytes = (await res.arrayBuffer()).byteLength;
  const acao = res.headers.get('access-control-allow-origin');
  check(`Range 206 + CORS: ${path}`, res.status === 206 && (acao === '*' || acao === origin), `status=${res.status} bytes=${bytes} acao=${acao}`);
}

const catRes = await fetch(`${BASE}catalog.json?t=${Date.now()}`, { headers: { Origin: origin } });
let songs = [];
if (catRes.status === 404) {
  note('catalog.json is not uploaded yet; checking Range/CORS on .gitattributes and the empty state only');
  await ranged('.gitattributes');
} else {
  const acao = catRes.headers.get('access-control-allow-origin');
  check('catalog.json 200 + CORS', catRes.ok && (acao === '*' || acao === origin), `status=${catRes.status} acao=${acao}`);
  songs = (await catRes.json()).songs ?? [];
  note(`${songs.length} song(s) in catalog`);
  for (const s of songs) {
    for (const stem of s.stems) await ranged(s.paths.stems[stem]);
    if (s.hasVideo && s.paths.video) await ranged(s.paths.video);
    for (const key of ['mp3', 'wav', 'srt', 'lyrics', 'peaks', 'checkpoints']) {
      if (!s.paths[key]) continue;
      const r = await fetch(BASE + s.paths[key], { method: 'HEAD', headers: { Origin: origin } });
      check(`exists: ${s.paths[key]}`, r.ok, `status=${r.status}`);
    }
  }
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  // Chrome itself logs the 404 while the dataset has no catalog.json
  if (!songs.length && m.location().url.includes('catalog.json')) return;
  errors.push(`${m.text()} ${m.location().url}`);
});
page.on('pageerror', (e) => errors.push(e.message));
const res = await page.goto(APP, { waitUntil: 'networkidle' });
check('site responds publicly', res.ok() && (await page.title()).includes('Stem Vault'), `status=${res.status()}`);
check('no mock data in production', (await page.getByText('MOCK DATA').count()) === 0);

for (const path of ['/library', '/sitemap.xml', '/robots.txt', ...(songs[0] ? [`/song/${songs[0].slug}`] : [])]) {
  const r = await fetch(APP + path);
  check(`page served: ${path}`, r.ok, `status=${r.status}`);
}
const map = await (await fetch(`${APP}/sitemap.xml`)).text();
check('sitemap lists every song', songs.every((s) => map.includes(`/song/${encodeURIComponent(s.slug)}<`)));

if (!songs.length) {
  await page.getByText('No songs yet').waitFor({ timeout: 20000 });
  check('empty-vault state renders', true);
} else {
  const seconds = async () => {
    const [m, s] = (await page.locator('.time > span').first().textContent()).split(':');
    return Number(m) * 60 + Number(s);
  };
  for (const song of songs.slice(0, 3)) {
    await page.goto(`${APP}/song/${encodeURIComponent(song.slug)}`);
    await page.getByText(/Stems ready|device cache/).waitFor({ timeout: 120000 });
    check(`${song.slug}: stems decode`, true);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(3000);
    const t = await seconds();
    check(`${song.slug}: plays`, t > 2 && t < 4.5, `t=${t}`);
    if (song.hasVideo) {
      const drift = await page.evaluate(() => {
        const v = document.querySelector('video');
        const [m, s] = document.querySelector('.time > span').textContent.split(':');
        return v ? Math.abs(v.currentTime - (Number(m) * 60 + Number(s))) : null;
      });
      check(`${song.slug}: video follows`, drift !== null && drift < 0.5, `offset=${drift}`);
    }
    if (await page.locator('.word').count() > 30) {
      const sync = page.getByRole('button', { name: /Sync lyrics/ });
      await page.locator('.lyrics').hover();
      await page.mouse.wheel(0, 20000);
      const offered = await sync.waitFor({ timeout: 5000 }).then(() => true, () => false);
      check(`${song.slug}: scrolling away offers Sync lyrics`, offered, offered ? (await sync.textContent()).slice(0, 60) : '');
      if (offered) {
        await sync.click();
        await page.waitForTimeout(1200);
        check(`${song.slug}: sync returns to the sung word`, (await sync.count()) === 0);
      }
    }
    const view = (name) => page.locator('.side-tabs').getByRole('button', { name }).click();
    await view('Practice');
    const loops = page.getByRole('button', { name: /^Loop / }).filter({ hasText: '⟲' });
    if (await loops.count()) {
      await loops.first().click();
      check(`${song.slug}: checkpoint loop arms`, (await page.getByRole('button', { name: 'Loop A–B' }).getAttribute('aria-pressed')) === 'true');
    }
    await view('Downloads');
    const link = page.locator('.downloads a').first();
    if (await link.count()) {
      const before = page.url();
      const popup = page.context().waitForEvent('page', { timeout: 15000 }).then(() => true, () => false);
      await link.click();
      check(`${song.slug}: download opens a new tab, site stays put`, (await popup) && page.url() === before);
      for (const extra of page.context().pages()) if (extra !== page) await extra.close().catch(() => {});
    }
    const href = await page.getByRole('link', { name: /Full MP3/, includeHidden: true }).getAttribute('href').catch(() => null);
    if (href) {
      const d = await fetch(href, { method: 'HEAD', redirect: 'follow' });
      check(`${song.slug}: MP3 downloads as attachment`, /attachment/i.test(d.headers.get('content-disposition') ?? ''), `status=${d.status}`);
    }
    await page.reload();
    await page.getByText('Loaded from your device cache').waitFor({ timeout: 60000 });
    check(`${song.slug}: repeat visit uses IndexedDB`, true);
  }
}
if (songs.length) {
  const fresh = await browser.newContext();
  const tab = await fresh.newPage();
  tab.on('pageerror', (e) => errors.push(e.message));
  const first = songs[0];
  const clock = async () => {
    const [m, s] = (await tab.locator('.time > span').first().textContent()).split(':');
    return Number(m) * 60 + Number(s);
  };

  // instant play: the stems are held back, the MP3 must already be playing
  let release;
  const held = new Promise((r) => { release = r; });
  await tab.route(/\/stems\//, async (route) => { await held; await route.continue(); });
  await tab.goto(`${APP}/song/${encodeURIComponent(first.slug)}`);
  await tab.getByRole('button', { name: 'Play', exact: true }).click();
  await tab.waitForTimeout(6000);
  check('plays before the stems arrive', (await clock()) > 1, `t=${await clock()}`);
  release();
  await tab.getByText(/Stems ready|device cache/).waitFor({ state: 'attached', timeout: 120000 });
  await tab.unroute(/\/stems\//);

  // search by a few words of a real song
  const cues = await (await fetch(BASE + (first.paths.lyricsPure ?? first.paths.lyrics))).json().catch(() => []);
  if (cues.length > 8) {
    await tab.goto(`${APP}/library`);
    await tab.getByRole('button', { name: 'Lyrics', exact: true }).click();
    await tab.getByRole('searchbox', { name: 'Search lyrics' }).fill(cues.slice(2, 4).map((c) => c.text).join(' '));
    const found = await tab.locator('.hits button').first().waitFor({ timeout: 30000 }).then(() => true, () => false);
    check('lyric search finds a real line', found);
  }

  // save for offline, then cut the connection
  await tab.goto(`${APP}/library`);
  await tab.evaluate(() => navigator.serviceWorker.ready);
  await tab.getByRole('button', { name: `More for ${first.title}` }).click();
  await tab.getByRole('button', { name: 'Save for offline' }).click();
  const saved = await tab.getByRole('button', { name: 'Remove download' }).waitFor({ timeout: 120000 }).then(() => true, () => false);
  check('saves a song for offline', saved);
  if (saved) {
    await fresh.setOffline(true);
    await tab.goto(`${APP}/song/${encodeURIComponent(first.slug)}`);
    const opened = await tab.getByText(/Loaded from your device cache/).waitFor({ state: 'attached', timeout: 60000 }).then(() => true, () => false);
    check('saved song opens without a connection', opened);
    if (opened) {
      await tab.getByRole('button', { name: 'Play', exact: true }).click();
      await tab.waitForTimeout(3000);
      check('saved song plays without a connection', (await clock()) > 1.5 && (await tab.locator('.word').count()) > 0, `t=${await clock()}`);
    }
  }
  await fresh.close();
}
// every song: inline video, the three lyric formats, both SRT files
for (const song of songs) {
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const tab = await fresh.newPage();
  tab.on('console', (m) => { if (m.type() === 'error') errors.push(`${song.slug}: ${m.text()} ${m.location().url}`); });
  tab.on('pageerror', (e) => errors.push(e.message));
  const json = async (path) => (path ? (await fetch(BASE + path)).json() : null);
  const [long, pure, practice] = await Promise.all([song.paths.lyrics, song.paths.lyricsPure, song.paths.lyricsPractice].map(json));
  await tab.goto(`${APP}/song/${encodeURIComponent(song.slug)}`);
  const loader = song.hasVideo && (await tab.locator('.stem-loader').waitFor({ state: 'attached', timeout: 20000 }).then(() => true, () => false));
  await tab.getByText(/Stems ready|device cache/).waitFor({ state: 'attached', timeout: 120000 });
  if (song.hasVideo) check(`${song.slug}: stem loader covers the video, then fades away`, loader && (await tab.locator('.stem-loader').waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false)));
  const clock = async () => {
    const [m, s] = (await tab.locator('.time > span').first().textContent()).split(':');
    return Number(m) * 60 + Number(s);
  };
  if (song.hasVideo) {
    await tab.getByRole('button', { name: 'Play', exact: true }).click();
    await tab.waitForTimeout(5000);
    const v = await tab.evaluate(() => { const v = document.querySelector('video'); return v && { t: v.currentTime, ready: v.readyState, error: v.error?.code ?? 0, width: v.videoWidth }; });
    check(`${song.slug}: MP4 plays inline`, !!v && !v.error && v.width > 0 && v.t > 2, JSON.stringify(v));
    await tab.getByRole('button', { name: 'Pause', exact: true }).click();
  }
  const held = (practice ?? []).filter((c) => c.isHeld).length;
  for (const [mode, list] of [['Pure', pure], ['Practice', practice], ['Edit (Stretched)', long]]) {
    if (!list) continue;
    await tab.getByRole('group', { name: 'Lyrics mode' }).getByRole('button', { name: mode, exact: true }).click();
    await tab.waitForTimeout(300);
    const shown = await tab.locator('.lyrics .word').count();
    const at = Math.min(list.length - 1, Math.floor(list.length / 2));
    await tab.locator('.lyrics .word').nth(at).click();
    await tab.waitForTimeout(300);
    const want = [...list].sort((a, b) => a.startMs - b.startMs)[at].startMs / 1000;
    check(`${song.slug}: ${mode} shows its own words and seeks`, shown === list.length && Math.abs((await clock()) - want) < 0.35, `${shown}/${list.length} words, at ${await clock()} want ${want.toFixed(2)}`);
    if (mode === 'Practice') check(`${song.slug}: held words carry a badge`, (await tab.locator('.hold').count()) === held, `${held} held`);
  }
  if (song === songs[0]) {
    await tab.locator('.nav a', { hasText: 'Library' }).first().click();
    const r = await tab.locator('.mini .seek-track').boundingBox();
    await tab.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    check('mini player: timestamp on hover', /^\d+:\d\d\.\d$/.test(await tab.locator('.mini .tip').textContent()));
    await tab.mouse.click(r.x + r.width * 0.98, r.y + r.height / 2);
    const play = tab.locator('.mini').getByRole('button', { name: 'Play', exact: true });
    if (await play.count()) await play.click();
    await tab.locator('.endcard').waitFor({ timeout: 30000 }).catch(() => {});
    check('end of song: replay and countdown', (await tab.locator('.endcard .ring').count()) === 1);
    await tab.getByRole('button', { name: 'Stay on this song' }).click().catch(() => {});
    await tab.locator('.mini-open').click();
  }
  await tab.locator('.side-tabs').getByRole('button', { name: 'Downloads' }).click();
  for (const [label, file] of [['Pure SRT', song.paths.srtPure], ['Stretched / Edit SRT', song.paths.srt]]) {
    if (!file) continue;
    const [d] = await Promise.all([
      tab.waitForEvent('download', { timeout: 30000 }).catch(() => null),
      tab.locator('.downloads a', { hasText: label }).click(),
    ]);
    const path = d && (await d.path());
    const text = path ? (await import('node:fs')).readFileSync(path, 'utf8') : '';
    const want = await (await fetch(BASE + file)).text();
    check(`${song.slug}: ${label} saves the file`, !!d && text === want && text.includes('-->'), `${d?.suggestedFilename()} ${text.length}/${want.length} chars`);
  }
  await fresh.close();
}
const clip = songs.find((s) => s.hasVideo && s.paths.video);
if (clip) {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto(`${APP}/song/${encodeURIComponent(clip.slug)}`);
  await page.getByText(/Stems ready|device cache/).waitFor({ state: 'attached', timeout: 120000 });
  await page.locator('.tabs').getByRole('button', { name: 'Video' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForTimeout(4000);
  const m = await page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    const v = document.querySelector('video');
    const [min, sec] = document.querySelector('.time > span').textContent.split(':');
    return { video: box('video').height, lyrics: box('.stage').height, bottom: box('.tabs').bottom, drift: Math.abs(v.currentTime - (Number(min) * 60 + Number(sec))) };
  });
  check(`phone ${clip.slug}: video above lyrics on one screen`, m.video > 100 && m.lyrics > 120 && m.bottom <= 761, JSON.stringify(m));
  check(`phone ${clip.slug}: video in step`, m.drift < 0.5, `offset=${m.drift.toFixed(2)}`);
}
check('no console errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
