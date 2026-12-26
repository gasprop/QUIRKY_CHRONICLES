/**
 * After `vite build`: writes a real HTML file for every page in the vault.
 *
 * The app is a single-page app, which means the HTML on its own says nothing — not to
 * Bing, not to WhatsApp, not to a link preview. This script bakes the title, description,
 * canonical, share tags, structured data and a plain readable body into
 * `dist/<route>/index.html`. React mounts over that body and takes over as usual, so the
 * page a crawler reads and the page a person uses are the same page, with the same words.
 *
 * Nothing here needs a browser: the body is built from the catalogue the same way the
 * sitemap is, so the build stays fast.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { notFoundPage } from './not-found.mjs';

const SITE = (process.env.SITE_URL || 'https://stemv.in').replace(/\/+$/, '');
const BRAND = 'Stem Vault';
const CATALOG = process.env.CATALOG_URL || 'https://huggingface.co/datasets/aryanhubhaimai/music-stem-vault/resolve/main/catalog.json';
const shell = readFileSync('dist/index.html', 'utf8');

/* The display face is discovered only after the stylesheet is parsed; saying so up front
 * takes a whole round trip out of the first paint. Same for the hero illustration. */
const assets = existsSync('dist/assets') ? readdirSync('dist/assets') : [];
const anton = assets.find((f) => /^anton-.*\.woff2$/.test(f));
const fontPreload = anton
  ? `<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/${anton}" />`
  : '';
const heroPreload = `<link rel="preload" as="image" type="image/avif" fetchpriority="high" imagesrcset="/character-420.avif 420w, /character-720.avif 720w, /character-981.avif 981w" imagesizes="(max-width: 560px) 72vw, (max-width: 900px) 42vw, 360px" />`;

/* ------------------------------------------------------------------ catalogue */

let catalog = { updatedAt: '', songs: [] };
try {
  const raw = process.env.CATALOG_FILE
    ? readFileSync(process.env.CATALOG_FILE, 'utf8')
    : await fetch(`${CATALOG}?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) }).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      });
  const parsed = JSON.parse(raw);
  catalog = { updatedAt: parsed.updatedAt || '', songs: Array.isArray(parsed.songs) ? parsed.songs : [] };
} catch (e) {
  console.warn(`prerender: catalogue unavailable (${e.message}) — static pages only`);
}
const songs = catalog.songs.filter((s) => s && typeof s.slug === 'string' && typeof s.title === 'string');

/* ---------------------------------------------------------------------- text */

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s) => (s.length <= 158 ? s : `${s.slice(0, 155).replace(/[\s,·—–-]+\S*$/, '')}…`);
const fullTitle = (t) => (t.includes(BRAND) ? t : `${t} · ${BRAND}`);

/** Artist, then whatever else the catalogue knows — the same line <Player> prints. */
const credit = (s) => [s.artist, s.album, s.year, s.note].filter(Boolean).join(' · ');

const songDescription = (s) =>
  clip(
    `${s.title} by ${s.artist}${s.year ? ` (${s.year})` : ''}${s.album ? `, from ${s.album}` : ''} — ` +
      'vocals, drums, bass and the rest on their own faders, with synced lyrics and an A–B loop.',
  );

const duration = (ms) => {
  const total = Math.max(0, Math.round((ms || 0) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `PT${m ? `${m}M` : ''}${s ? `${s}S` : '0S'}`;
};

/* ------------------------------------------------------------------ head + body */

const DEFAULT_DESCRIPTION =
  'A stem player and practice room: vocals, drums, bass and the rest on their own faders, with synced lyrics, an A–B loop and a slow-down that keeps the pitch.';

/** Minimal inline styling: the body is on screen for the instant before React mounts. */
const PRE_STYLE =
  'max-width:60ch;margin:0 auto;padding:clamp(20px,5vw,56px) clamp(16px,4vw,32px);' +
  'font:16px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#1c1a16';

const pre = (inner) => `<div style="${PRE_STYLE}">${inner}</div>`;
const linkList = (items) => `<ul>${items.map(([href, label]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`).join('')}</ul>`;

function head({ title, description, path, robots = 'index,follow', type = 'website', image = `${SITE}/og-default.jpg`, preload = '', json }) {
  const url = `${SITE}${path}`;
  return [
    `<title>${esc(fullTitle(title))}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:site_name" content="${BRAND}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:alt" content="${esc(title)}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
    preload,
    json ? `<script type="application/ld+json">${json.replace(/</g, '\\u003c')}</script>` : '',
  ].join('');
}

const crumbs = (trail) =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, path], i) => ({
      '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}`,
    })),
  });

const website = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: BRAND,
  alternateName: 'Quirky Chronicles',
  url: `${SITE}/`,
  description: DEFAULT_DESCRIPTION,
  inLanguage: 'en-IN',
  publisher: {
    '@type': 'Organization',
    name: BRAND,
    url: `${SITE}/`,
    logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png`, width: 512, height: 512 },
  },
});

const libraryItemList = songs.length
  ? JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Song library',
      numberOfItems: songs.length,
      itemListElement: songs.slice(0, 50).map((s, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${SITE}/song/${encodeURIComponent(s.slug)}`,
        name: `${s.title} — ${s.artist}`,
      })),
    })
  : null;

const recording = (s) =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'MusicRecording',
    name: s.title,
    url: `${SITE}/song/${encodeURIComponent(s.slug)}`,
    byArtist: { '@type': 'Person', name: s.artist },
    ...(s.album ? { inAlbum: { '@type': 'MusicAlbum', name: s.album } } : {}),
    ...(s.year ? { datePublished: String(s.year) } : {}),
    ...(s.durationMs ? { duration: duration(s.durationMs) } : {}),
    description: songDescription(s),
  });

/* ---------------------------------------------------------------------- routes */

const pages = [];

pages.push({
  path: '/',
  body: pre(
    `<h1>${BRAND}</h1>` +
      `<p>${esc(DEFAULT_DESCRIPTION)}</p>` +
      `<p><a href="/library">Open the library</a> · <a href="/discover/songs">Top songs</a> · <a href="/playlists">Playlists</a></p>` +
      (songs.length ? `<h2>Latest in the vault</h2>${linkList(songs.slice(0, 12).map((s) => [`/song/${encodeURIComponent(s.slug)}`, `${s.title} — ${s.artist}`]))}` : ''),
  ),
  head: head({
    title: 'Stem Vault — pull any song apart',
    description: DEFAULT_DESCRIPTION,
    path: '/',
    json: website,
  }),
});

pages.push({
  path: '/library',
  body: pre(
    `<h1>Library</h1>` +
      `<p>${songs.length ? `${songs.length} songs, ready to pull apart.` : 'Every song in the vault.'} Solo a stem, mute another, loop the hard part and sing along with synced lyrics.</p>` +
      linkList(songs.map((s) => [`/song/${encodeURIComponent(s.slug)}`, `${s.title} — ${s.artist}${s.year ? ` · ${s.year}` : ''}`])),
  ),
  head: head({
    title: 'Song library',
    description: songs.length ? `${songs.length} songs with stems, lyrics and loops. Solo a part, mute another, slow it down without changing the pitch.` : DEFAULT_DESCRIPTION,
    path: '/library',
    json: combine(crumbs([['Home', '/'], ['Library', '/library']]), libraryItemList),
  }),
});

const simplePages = [
  ['/art', 'Artwork', 'The cover designs of the vault — drawn, not photographed, one per song.', 'The cover designs of the vault: one per song, drawn rather than photographed.'],
  ['/playlists', 'Playlists', 'Playlists in the vault: build your own, copy someone else’s, keep the ones you love at the top.', 'Make a playlist, copy a friend’s, and keep the ones you love at the top.'],
  ['/discover/songs', 'Top songs', 'The most played songs in the vault, and how long people stayed.', 'The most played songs in the vault, and how long people stayed.'],
  ['/discover/playlists', 'Top playlists', 'The public playlists people actually listen to, most played first.', 'The public playlists people actually listen to, most played first.'],
  ['/discover/listeners', 'Top listeners', 'Who has spent the most time listening, over the last week or all time.', 'Who has spent the most time listening, over the last week or all time.'],
  ['/discover/users', 'People', 'Everyone who has been in the vault lately, with the playlists they keep public.', 'Everyone who has been in the vault lately, with the playlists they keep public.'],
  ['/discover/artists', 'Artists', 'Every artist in the vault, and the songs of theirs you can pull apart.', 'Every artist in the vault, with the songs of theirs you can pull apart.'],
];

for (const [path, title, description, bodyLine] of simplePages) {
  pages.push({
    path,
    body: pre(
      `<h1>${esc(title)}</h1><p>${esc(bodyLine)}</p>` +
        `<p><a href="/library">Library</a> · <a href="/discover/songs">Top songs</a> · <a href="/discover/artists">Artists</a></p>`,
    ),
    head: head({
      title,
      description,
      path,
      json: crumbs([['Home', '/'], [title, path]]),
    }),
  });
}

// /discover is the songs tab; it claims the canonical address of that tab.
pages.push({
  path: '/discover',
  body: pre('<h1>Top songs</h1><p>The most played songs in the vault.</p><p><a href="/library">Library</a></p>'),
  head: head({
    title: 'Top songs',
    description: 'The most played songs in the vault, and how long people stayed.',
    path: '/discover/songs',
    json: crumbs([['Home', '/'], ['Top songs', '/discover/songs']]),
  }),
});

songs.forEach((s, i) => {
  const prev = songs[i - 1];
  const next = songs[i + 1];
  const sameArtist = songs.filter((o) => o.slug !== s.slug && o.artist === s.artist).slice(0, 8);
  pages.push({
    path: `/song/${encodeURIComponent(s.slug)}`,
    body: pre(
      `<h1>${esc(s.title)}</h1>` +
        `<p>${esc(credit(s))}${s.durationMs ? ` · ${Math.floor(s.durationMs / 60000)}:${String(Math.floor((s.durationMs % 60000) / 1000)).padStart(2, '0')}` : ''}</p>` +
        `<p>Every part on its own fader — vocals, drums, bass and the rest — with lyrics that light up as they are sung, an A–B loop and a slow-down that keeps the pitch.</p>` +
        `<p><a href="/discover/artists?artist=${encodeURIComponent(s.artist)}">More by ${esc(s.artist)}</a> · <a href="/library">Library</a></p>` +
        (sameArtist.length ? `<h2>Also by ${esc(s.artist)}</h2>${linkList(sameArtist.map((o) => [`/song/${encodeURIComponent(o.slug)}`, o.title]))}` : '') +
        (prev || next
          ? `<nav>${prev ? `<a href="/song/${encodeURIComponent(prev.slug)}">← ${esc(prev.title)}</a> ` : ''}${next ? `<a href="/song/${encodeURIComponent(next.slug)}">${esc(next.title)} →</a>` : ''}</nav>`
          : ''),
    ),
    head: head({
      title: `${s.title} — ${s.artist}`,
      description: songDescription(s),
      path: `/song/${encodeURIComponent(s.slug)}`,
      type: 'music.song',
      json: combine(
        crumbs([['Home', '/'], ['Library', '/library'], [s.title, `/song/${encodeURIComponent(s.slug)}`]]),
        recording(s),
      ),
    }),
  });
});

function combine(...blocks) {
  return `[${blocks.filter(Boolean).join(',')}]`;
}

/* ----------------------------------------------------------------------- write */

let written = 0;
for (const page of pages) {
  const html = shell
    .replace(/<title>[^<]*<\/title>/, '')
    .replace(/<meta name="description"[^>]*>/, '')
    .replace(/<link rel="canonical"[^>]*>/, '')
    .replace(/<meta name="robots"[^>]*>/, '')
    .replace(/<meta (?:property|name)="(?:og|twitter):[^"]*"[^>]*>/g, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')
    .replace('</head>', `${fontPreload}${page.path === '/' ? heroPreload : ''}${page.head}</head>`)
    .replace('<div id="root"></div>', `<div id="root">${page.body}</div>`);
  const file = join('dist', page.path.replace(/^\//, ''), 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  written += 1;
}

/* A real 404: Vercel serves this with a 404 status when nothing matches. */
writeFileSync('dist/404.html', notFoundPage({ site: SITE, font: anton ? `/assets/${anton}` : '' }));

console.log(`prerender: ${written} pages + 404 (${songs.length} songs in the catalogue)`);
