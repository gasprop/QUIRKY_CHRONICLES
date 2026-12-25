// Runs after `vite build`: writes sitemap.xml + robots.txt from the live catalog (a snapshot taken at deploy time).
import { writeFileSync } from 'node:fs';

const SITE = (process.env.SITE_URL || 'https://quirky-chronicles.vercel.app').replace(/\/$/, '');
const CATALOG = 'https://huggingface.co/datasets/aryanhubhaimai/music-stem-vault/resolve/main/catalog.json';
let slugs = [];
try {
  const res = await fetch(`${CATALOG}?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) });
  if (res.ok) slugs = (await res.json()).songs.map((s) => s.slug).filter((s) => typeof s === 'string');
  else console.warn(`sitemap: catalog HTTP ${res.status}, static pages only`);
} catch (e) {
  console.warn(`sitemap: catalog unreachable (${e.message}), static pages only`);
}
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const paths = [
  '/', '/library', '/art', '/playlists', '/feed',
  '/discover/songs', '/discover/playlists', '/discover/listeners', '/discover/users',
  ...slugs.map((s) => `/song/${encodeURIComponent(s)}`),
];
writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${xml(SITE + p)}</loc></url>`).join('\n')}\n</urlset>\n`);
writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`sitemap: ${paths.length} pages`);
