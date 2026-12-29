// GET /api/share?id=<playlist> — the playlist page served with real share tags.
// Vercel only routes crawlers here (see vercel.json), so people still get the plain
// app shell; link unfurls in WhatsApp, X, Telegram, Slack and Discord get a proper
// title, description and artwork. The same layer will carry SEO metadata later.
import { ObjectId, db, handler } from './_db.js';

/** public/playlist-art — kept in step with src/lib/playlistArt.ts. */
const ART = new Set([
  'tram-road', 'sun-ridges', 'lake-sunrise', 'cable-car',
  'sailboat-sea', 'balloon-dawn', 'lighthouse-dusk', 'viaduct-train',
  'paper-plane', 'lone-pine', 'desert-caravan', 'misty-bridge',
  'misty-river-bend', 'misty-lake-rowboat', 'misty-valley-river', 'misty-sea-stacks', 'misty-terraces',
]);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Plain Node responses — this endpoint writes HTML, not the JSON the shared helper sends. */
function page(res, status, body, cacheSeconds = 0) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cacheSeconds
    ? `public, max-age=0, s-maxage=${cacheSeconds}, stale-while-revalidate=600`
    : 'no-store');
  res.end(body);
}

/** A playlist that is gone (or was never there) answers 404 so it never joins the index. */
function notFound(res) {
  const html = '<!doctype html><html lang="en-IN"><head><meta charset="utf-8" />'
    + '<title>Playlist not found · Stem Vault</title><meta name="robots" content="noindex,follow" />'
    + '</head><body style="font:16px/1.5 system-ui;padding:40px;background:#e3ddcd;color:#1c1a16">'
    + '<h1 style="font-size:1.4rem">That playlist is not in the vault</h1>'
    + '<p><a href="/library">Open the library</a> · <a href="/">Home</a></p></body></html>';
  return page(res, 404, html);
}

let shellCache = null;

/** The built index.html, so the injected page is still the real app. */
async function shell(origin) {
  if (shellCache) return shellCache;
  const res = await fetch(`${origin}/index.html`);
  if (!res.ok) throw new Error(`shell ${res.status}`);
  shellCache = await res.text();
  return shellCache;
}

export default handler(async (req, res) => {
  if (req.method !== 'GET') return page(res, 405, 'Method not allowed');
  const url = new URL(req.url || '/', 'http://x');
  const id = String(url.searchParams.get('id') || '');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'quirky-chronicles.vercel.app';
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = `${proto}://${host}`;

  if (!/^[0-9a-fA-F]{24}$/.test(id)) return notFound(res);

  let title = 'Stem Vault — Quirky Chronicles';
  let description = 'A stem mixer and practice room: listen, loop and sing along.';
  let image = `${origin}/og-default.jpg`;
  let canonical = `${origin}/`;
  let tracks = 0;
  let author = '';
  let found = false;

  {
    try {
      const d = await db();
      const doc = await d.collection('playlists').findOne({ _id: new ObjectId(id) });
      if (doc && doc.visibility !== 'private') {
        found = true;
        const owner = await d.collection('users').findOne({ _id: doc.ownerId }, { projection: { username: 1, name: 1 } });
        const n = Array.isArray(doc.slugs) ? doc.slugs.length : 0;
        title = `${doc.name} · Stem Vault`;
        description = [
          `${n} song${n === 1 ? '' : 's'}`,
          owner ? `by ${owner.name} (@${owner.username})` : '',
          doc.originBy ? `copied from @${doc.originBy}` : '',
        ].filter(Boolean).join(' · ');
        const art = typeof doc.cover === 'string' && doc.cover.startsWith('art:') ? doc.cover.slice(4) : null;
        if (art && ART.has(art)) image = `${origin}/playlist-art/${art}.jpg`;
        canonical = `${origin}/p/${id}`;
        tracks = n;
        author = owner ? owner.name : '';
      }
    } catch { return page(res, 503, 'Unavailable'); } // a cold database must not look like a dead playlist
  }

  if (!found) return notFound(res);

  let html;
  try { html = await shell(origin); } catch { return page(res, 502, 'Unavailable'); }

  const meta = [
    `<meta property="og:type" content="music.playlist" />`,
    `<meta property="og:site_name" content="Stem Vault" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:alt" content="${esc(title)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
    `<meta name="description" content="${esc(description)}" />`,
    `<meta name="robots" content="index,follow" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'MusicPlaylist',
      name: title.replace(/ · Stem Vault$/, ''),
      url: canonical,
      numTracks: tracks,
      ...(author ? { author: { '@type': 'Person', name: author } } : {}),
      description,
      image,
    }).replace(/</g, '\\u003c')}</script>`,
  ].join('');

  const document = html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, '')
    .replace('</head>', `${meta}</head>`);

  return page(res, 200, document, 60);
});
