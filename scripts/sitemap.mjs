// Runs after `vite build`: writes sitemap.xml + robots.txt from the live catalogue (a snapshot
// taken at deploy time). Only pages a stranger can open are listed — /feed, /login and
// /playlist/<id> need a session, so they are kept out and disallowed in robots.txt too.
import { readFileSync, writeFileSync } from 'node:fs';

const SITE = (process.env.SITE_URL || 'https://stemv.in').replace(/\/$/, '');
const CATALOG = process.env.CATALOG_URL || 'https://huggingface.co/datasets/aryanhubhaimai/music-stem-vault/resolve/main/catalog.json';
let songs = [];
let updated = '';
try {
  const json = JSON.parse(
    process.env.CATALOG_FILE
      ? readFileSync(process.env.CATALOG_FILE, 'utf8')
      : await fetch(`${CATALOG}?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) }).then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.text();
        }),
  );
  songs = (json.songs || []).filter((s) => s && typeof s.slug === 'string');
  updated = typeof json.updatedAt === 'string' ? json.updatedAt.slice(0, 10) : '';
} catch (e) {
  console.warn(`sitemap: catalogue unreachable (${e.message}), static pages only`);
}

// apps.json is the same file the /apps page and its prerendered pages are built from.
let apps = [];
try {
  apps = JSON.parse(readFileSync('apps.json', 'utf8')).apps || [];
} catch (e) {
  console.warn(`sitemap: apps.json unreadable (${e.message}) — no app pages listed`);
}

// The founder's own profile is worth advertising once the address is known at build time.
const official = String(process.env.OFFICIAL_USERNAME || '').trim().toLowerCase();
const hasProfile = /^[a-z0-9_]{3,24}$/.test(official);

const paths = [
  '/', '/about', '/library', '/art', '/playlists', '/apps', '/help', '/faq',
  ...apps.map((a) => `/apps/${a.id}`),
  '/discover/songs', '/discover/playlists', '/discover/listeners', '/discover/users', '/discover/artists',
  ...(hasProfile ? [`/u/${official}`] : []),
  ...songs.map((s) => `/song/${encodeURIComponent(s.slug)}`),
];

const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const lastmod = updated ? `\n    <lastmod>${updated}</lastmod>` : '';

writeFileSync(
  'dist/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    paths.map((p) => `  <url>\n    <loc>${xml(SITE + p)}</loc>${lastmod}\n  </url>`).join('\n') +
    `\n</urlset>\n`,
);

/* The AI crawlers that answer questions about a site are named on purpose: a default
 * that blocks them somewhere upstream should not be able to hide the pages that say who
 * runs this. They fetch pages, not the API, so the private rules still apply below. */
const aiCrawlers = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'ClaudeBot', 'Claude-User', 'Google-Extended', 'Applebot-Extended'];

writeFileSync(
  'dist/robots.txt',
  [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /feed',
    'Disallow: /login',
    'Disallow: /playlist/',
    '',
    ...aiCrawlers.flatMap((bot) => [`User-agent: ${bot}`, 'Allow: /', '']),
    `Sitemap: ${SITE}/sitemap.xml`,
    '',
  ].join('\n'),
);

console.log(`sitemap: ${paths.length} pages`);
