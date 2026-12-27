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

/* Who runs the place. The About page, the footer and the structured data all say this,
 * so the name and the addresses come from one file rather than from four spellings. */
let IDENTITY;
try {
  IDENTITY = JSON.parse(readFileSync('identity.json', 'utf8'));
} catch (e) {
  throw new Error(`identity.json is missing or broken (${e.message}); the site cannot say who runs it`);
}

/* The three apps live in apps.json, which the page and the sitemap read too: adding a
 * store URL there is all it takes for this file to start advertising a real download. */
let apps = [];
try {
  apps = JSON.parse(readFileSync('apps.json', 'utf8')).apps || [];
} catch (e) {
  console.warn(`prerender: apps.json unreadable (${e.message}) — /apps will be a bare page`);
}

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
    `${s.title} by ${s.artist}${s.year ? ` (${s.year})` : ''}${s.album ? `, from ${s.album}` : ''}: ` +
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
  'A stem player and practice room by Aryan: vocals, drums, bass and the rest on their own faders, with synced lyrics, an A-B loop and a slow-down that keeps the pitch.';

const ABOUT_DESCRIPTION =
  'Stem Vault is built and run by Aryan, who also wrote the help pages. Why it exists, how it is put together, and how to reach him.';

/** Minimal inline styling: the body is on screen for the instant before React mounts. */
const PRE_STYLE =
  'max-width:60ch;margin:0 auto;padding:clamp(20px,5vw,56px) clamp(16px,4vw,32px);' +
  'font:16px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#1c1a16';

const pre = (inner) => `<div style="${PRE_STYLE}">${inner}</div>`;
const linkList = (items) => `<ul>${items.map(([href, label]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`).join('')}</ul>`;

function head({ title, description, path, robots = 'index,follow', type = 'website', image = `${SITE}/og-default.jpg`, preload = '', json }) {
  const url = `${SITE}${path}`;
  // Google shows about 158 characters; anything longer is cut on a word rather than mid-sentence
  const summary = clip(String(description).trim());
  return [
    `<title>${esc(fullTitle(title))}</title>`,
    `<meta name="description" content="${esc(summary)}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:site_name" content="${BRAND}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(summary)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:alt" content="${esc(title)}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(summary)}" />`,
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

/* ------------------------------------------------------------- who runs the place */

const ORG_ID = `${SITE}/#organization`;
const PERSON_ID = `${SITE}/#aryan`;
const SITE_ID = `${SITE}/#website`;
const personPath = `${SITE}/about`;

/**
 * One graph, three nodes, on every page that should be understood rather than only read.
 * The Organization points at the Person as its founder, the Person points back at the
 * Organization as the thing he works for, and the WebSite points at the Organization as
 * its publisher. A crawler can confirm the relationship from whichever end it lands on.
 */
const organization = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: BRAND,
  alternateName: ['stemv', 'stemv.in'],
  url: `${SITE}/`,
  description: `${BRAND} is a browser stem player and practice room: songs pulled apart into their parts, each on its own fader.`,
  logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png`, width: 512, height: 512 },
  foundingDate: IDENTITY.foundingDate,
  founder: { '@id': PERSON_ID },
  email: IDENTITY.emails,
  contactPoint: IDENTITY.emails.map((email) => ({ '@type': 'ContactPoint', email, contactType: 'customer support' })),
};

const person = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: IDENTITY.name,
  jobTitle: IDENTITY.role,
  url: personPath,
  mainEntityOfPage: personPath,
  description: IDENTITY.description,
  knowsAbout: IDENTITY.knowsAbout,
  worksFor: { '@id': ORG_ID },
  email: IDENTITY.emails,
};

const website = {
  '@type': 'WebSite',
  '@id': SITE_ID,
  name: BRAND,
  alternateName: ['Stem Vault', 'stemv'],
  url: `${SITE}/`,
  description: DEFAULT_DESCRIPTION,
  inLanguage: 'en-IN',
  publisher: { '@id': ORG_ID },
};

/** The graph, plus whatever page level node the address needs. */
const entityGraph = (page) =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [organization, website, person, ...(page ? [page] : [])],
  });

const breadcrumb = (trail) => ({
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, path], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: `${SITE}${path}`,
  })),
});

const aboutPageNode = {
  '@type': 'AboutPage',
  '@id': `${SITE}/about#page`,
  url: `${SITE}/about`,
  name: `About ${BRAND} and ${IDENTITY.name}, its founder`,
  description: ABOUT_DESCRIPTION,
  inLanguage: 'en-IN',
  isPartOf: { '@id': SITE_ID },
  about: [{ '@id': PERSON_ID }, { '@id': ORG_ID }],
  mainEntity: { '@id': PERSON_ID },
  author: { '@id': PERSON_ID },
  breadcrumb: breadcrumb([['Home', '/'], ['About', '/about']]),
};

const profilePageNode = (username) => ({
  '@type': 'ProfilePage',
  '@id': `${SITE}/u/${username}#page`,
  url: `${SITE}/u/${username}`,
  name: `${IDENTITY.name} (@${username}) on ${BRAND}`,
  description: `${IDENTITY.name}, the founder of ${BRAND}, on ${BRAND}: public playlists, followers and what he has been listening to.`,
  inLanguage: 'en-IN',
  isPartOf: { '@id': SITE_ID },
  mainEntity: { '@id': PERSON_ID },
  about: { '@id': PERSON_ID },
  breadcrumb: breadcrumb([['Home', '/'], ['People', '/discover/users'], [`@${username}`, `/u/${username}`]]),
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
        name: `${s.title} · ${s.artist}`,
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
      `<p>Built and run by <a href="/about">${esc(IDENTITY.name)}</a>, who also wrote the <a href="/help">help pages</a>.</p>` +
      (songs.length ? `<h2>Latest in the vault</h2>${linkList(songs.slice(0, 12).map((s) => [`/song/${encodeURIComponent(s.slug)}`, `${s.title} · ${s.artist}`]))}` : ''),
  ),
  head: head({
    title: `Stem Vault: pull any song apart, by ${IDENTITY.name}`,
    description: DEFAULT_DESCRIPTION,
    path: '/',
    json: entityGraph(),
  }),
});

/* The page a founder question can quote. Written in the same voice as the help page:
 * one person, speaking plainly, with the name in the first sentence. */
pages.push({
  path: '/about',
  body: pre(
    `<h1>About</h1>` +
      `<p>${esc(`${BRAND} is built and run by ${IDENTITY.name}, who also wrote the help pages and answers the mail.`)}</p>` +
      `<p>There is no company behind it, no team and no plan to sell it. One person, one catalogue of songs pulled apart into their pieces, and a player that lets you hear each piece on its own.</p>` +
      `<dl>` +
      `<div><dt>Founder and owner</dt><dd>${esc(IDENTITY.name)}</dd></div>` +
      `<div><dt>Running since</dt><dd>${esc(IDENTITY.foundingDate)}</dd></div>` +
      `<div><dt>Where</dt><dd>${esc(IDENTITY.location)}</dd></div>` +
      `<div><dt>Write to</dt><dd>${IDENTITY.emails.map((mail) => `<a href="mailto:${esc(mail)}">${esc(mail)}</a>`).join(' · ')}</dd></div>` +
      `<div><dt>The catalogue</dt><dd>Hugging Face, so a new song appears without a redeploy</dd></div>` +
      `</dl>` +
      `<h2>Why it exists</h2>` +
      `<p>I learn songs by taking them apart. A recording is usually a mix of five or six parts, and the part I cannot hear is the part I cannot play. ${BRAND} started as a way to fix that for myself: give every part its own fader, put the words on the screen, and let me slow the whole thing down without the voice turning into a growl.</p>` +
      `<p>The first version went up in ${esc(IDENTITY.foundingDate)}, and the idea has not moved since. A song arrives in the pieces it was mixed from. You drop the ones you do not want, loop four bars until they stop fighting you, and the words follow along.</p>` +
      `<h2>How it is put together</h2>` +
      `<p>The site is a browser app. The songs and their files live in a catalogue on Hugging Face, which is why an upload shows up here without anyone rebuilding the site. The server has one job: it remembers your account, your favourites, your playlists and who follows you. Everything else, the mixing, the slowing, the looping and the lyrics, happens on your own device.</p>` +
      `<p>The help page is written by the same person who writes the code, which is why it explains what the buttons actually do rather than what a marketing team hoped they did.</p>` +
      `<h2>What I do not do</h2>` +
      `<ul><li>No advertising, and nothing here is sold.</li><li>No recommendation engine deciding what you should hear next.</li><li>No account needed to listen, mix or practise.</li><li>No selling of the catalogue, and no watermark on the songs.</li></ul>` +
      `<h2>What I look after</h2>` +
      `<p>The player, the catalogue, the words on the help page, the accounts and the mail. When something is broken, it is usually me who fixes it, which is a good reason to tell me plainly what happened and what you were doing at the time.</p>` +
      `<h2>Write to me</h2>` +
      `<p>${IDENTITY.emails.map((mail) => `<a href="mailto:${esc(mail)}">${esc(mail)}</a>`).join(' · ')}. Both reach me. If a song is the problem, send its address so I can open the same one.</p>` +
      `<p><a href="/help">Help</a> · <a href="/faq">FAQ</a> · <a href="/discover/users">People</a> · <a href="/library">Library</a></p>`,
  ),
  head: head({
    title: `About ${BRAND} and ${IDENTITY.name}, its founder`,
    description: ABOUT_DESCRIPTION,
    path: '/about',
    type: 'profile',
    json: entityGraph(aboutPageNode),
  }),
});

/* The founder's own account, prerendered when the address is known at build time, so the
 * profile people already land on says the same thing the About page does. */
const official = String(process.env.OFFICIAL_USERNAME || '').trim().toLowerCase();
if (/^[a-z0-9_]{3,24}$/.test(official)) {
  pages.push({
    path: `/u/${official}`,
    body: pre(
      `<h1>${esc(IDENTITY.name)}</h1>` +
        `<p>@${esc(official)} on ${esc(BRAND)}: the founder's account. Public playlists, followers and what he has been listening to.</p>` +
        `<p>${esc(IDENTITY.description)}</p>` +
        `<p><a href="/about">More about ${esc(IDENTITY.name)}</a> · <a href="/discover/users">People</a> · <a href="/library">Library</a></p>`,
    ),
    head: head({
      title: `${IDENTITY.name} (@${official}) on ${BRAND}`,
      description: `${IDENTITY.name}, the founder of ${BRAND}, on ${BRAND}: public playlists, followers and what he has been listening to.`,
      path: `/u/${official}`,
      type: 'profile',
      json: entityGraph(profilePageNode(official)),
    }),
  });
}

pages.push({
  path: '/library',
  body: pre(
    `<h1>Library</h1>` +
      `<p>${songs.length ? `${songs.length} songs, ready to pull apart.` : 'Every song in the vault.'} Solo a stem, mute another, loop the hard part and sing along with synced lyrics.</p>` +
      linkList(songs.map((s) => [`/song/${encodeURIComponent(s.slug)}`, `${s.title} · ${s.artist}${s.year ? ` · ${s.year}` : ''}`])),
  ),
  head: head({
    title: 'Song library',
    description: songs.length ? `${songs.length} songs with stems, lyrics and loops. Solo a part, mute another, slow it down without changing the pitch.` : DEFAULT_DESCRIPTION,
    path: '/library',
    json: combine(crumbs([['Home', '/'], ['Library', '/library']]), libraryItemList),
  }),
});

const simplePages = [
  ['/art', 'Artwork', 'The cover designs of the vault: drawn, not photographed, one per song.', 'The cover designs of the vault: one per song, drawn rather than photographed.'],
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

/* ---------------------------------------------------------------- the apps pages */

if (apps.length) {
  const live = apps.filter((a) => a.url);
  const devLine = live.length ? `${live.length} of ${apps.length} are already available.` : 'None of them has a release date yet.';

  pages.push({
    path: '/apps',
    body: pre(
      `<h1>Stem Vault for iPhone, Android and Mac</h1>` +
        `<p>Native apps are in development. They will play the same library, keep songs on the device and work without a connection. The website stays as it is. ${devLine}</p>` +
        `<h2>What each app adds</h2>` +
        linkList(apps.map((a) => [`/apps/${a.id}`, `${a.name} (${a.system}): ${a.line}`])) +
        `<h2>Use the website on your phone now</h2>` +
        `<p>The site installs to your home screen and plays downloaded songs offline, so there is nothing to wait for. On a phone, open this site in the browser and add it to the home screen; on a computer, use the install icon in the address bar.</p>` +
        `<h2>What stays the same</h2>` +
        `<ul>` +
        `<li>Your account: playlists, favourites and listening history are stored on the server.</li>` +
        `<li>The library: every song in the vault, including songs added after an app is released.</li>` +
        `<li>No exclusive tracks: the apps are another way to use the site, not a second catalogue.</li>` +
        `<li>Price: the website stays free; pricing for the apps is not decided.</li>` +
        `</ul>` +
        `<p><a href="/library">Open the library</a></p>`,
    ),
    head: head({
      title: 'Apps for iPhone, Android and Mac',
      description: 'Stem Vault apps for iPhone, Android and Mac are in development: offline downloads, background playback and native media controls, with the same library and account.',
      path: '/apps',
      json: combine(
        crumbs([['Home', '/'], ['Apps', '/apps']]),
        JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Stem Vault apps',
          numberOfItems: apps.length,
          itemListElement: apps.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/apps/${a.id}`, name: `Stem Vault for ${a.name}` })),
        }),
      ),
    }),
  });

  for (const a of apps) {
    const others = apps.filter((o) => o.id !== a.id);
    pages.push({
      path: `/apps/${a.id}`,
      body: pre(
        `<h1>Stem Vault for ${esc(a.name)}</h1>` +
          `<p>${esc(a.line)}</p>` +
          `<p>${esc(a.system)} · ${a.url ? `available on ${esc(a.store)}` : `in development, no release date announced`}</p>` +
          `<h2>What the app adds</h2>` +
          `<ul>${(a.extras || []).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` +
          `<h2>Good to know</h2>` +
          `<ul>${(a.notes || []).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` +
          `<h2>Until it is released</h2>` +
          `<p>The website runs on the same system today, including downloads for offline listening.</p>` +
          (a.url ? `<p><a href="${esc(a.url)}" rel="noreferrer noopener">Get it on ${esc(a.store)}</a></p>` : '') +
          `<p>${others.map((o) => `<a href="/apps/${o.id}">${esc(o.name)}</a>`).join(' · ')} · <a href="/apps">All apps</a></p>`,
      ),
      head: head({
        title: `Stem Vault for ${a.name}`,
        description: `${a.line} ${a.system}. ${a.url ? `Available on ${a.store}.` : 'In development; no release date has been announced.'}`,
        path: `/apps/${a.id}`,
        json: combine(
          crumbs([['Home', '/'], ['Apps', '/apps'], [a.name, `/apps/${a.id}`]]),
          JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: `Stem Vault for ${a.name}`,
            applicationCategory: 'MultimediaApplication',
            operatingSystem: a.system,
            creator: { '@type': 'Organization', name: BRAND, url: `${SITE}/` },
            description: a.line,
            ...(a.url ? { downloadUrl: a.url, installUrl: a.url } : {}),
          }),
        ),
      }),
    });
  }
}

/* ------------------------------------------------------------- help and the FAQ */

/* help.json is the same file the two pages read, so the words a crawler is handed and
 * the words a person reads cannot drift apart. */
let docs = null;
try {
  const json = JSON.parse(readFileSync('help.json', 'utf8'));
  if (json.help && json.faq) docs = { help: json.help, faq: json.faq };
} catch (e) {
  console.warn(`prerender: help.json unreadable (${e.message}) — /help and /faq will be bare pages`);
}

const blocksHtml = (blocks) =>
  blocks
    .map((b) => {
      if (b.h3) return `<h3>${esc(b.h3)}</h3>`;
      if (b.p) return `<p>${esc(b.p)}</p>`;
      if (b.note) return `<p><em>Note: ${esc(b.note)}</em></p>`;
      if (b.ul) return `<ul>${b.ul.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      if (b.ol) return `<ol>${b.ol.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
      if (b.links) return `<p>${b.links.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join(' · ')}</p>`;
      if (b.table) {
        return (
          '<table><thead><tr>' +
          b.table.head.map((h) => `<th>${esc(h)}</th>`).join('') +
          '</tr></thead><tbody>' +
          b.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') +
          '</tbody></table>'
        );
      }
      return '';
    })
    .join('');

if (docs) {
  const { help, faq } = docs;

  pages.push({
    path: '/help',
    body: pre(
      `<h1>${esc(help.title)}</h1>` +
        `<p>${esc(help.heading)}</p>` +
        help.intro.map((p) => `<p>${esc(p)}</p>`).join('') +
        help.sections.map((sec) => `<h2 id="${esc(sec.id)}">${esc(sec.title)}</h2>${blocksHtml(sec.blocks)}`).join('') +
        `<h2>${esc(help.end.title)}</h2><p>${esc(help.end.p)}</p>` +
        `<p><a href="/faq">FAQ</a> · <a href="/library">Library</a> · <a href="/discover/users">People</a></p>`,
    ),
    head: head({
      title: help.title,
      description: help.description,
      path: '/help',
      json: crumbs([['Home', '/'], ['Help', '/help']]),
    }),
  });

  const questions = faq.groups.flatMap((g) => g.items);
  pages.push({
    path: '/faq',
    body: pre(
      `<h1>${esc(faq.title)}</h1>` +
        `<p>${esc(faq.heading)}</p><p>${esc(faq.intro)}</p>` +
        faq.groups
          .map(
            (g) =>
              `<h2 id="${esc(g.id)}">${esc(g.title)}</h2>` +
              g.items
                .map(
                  (item) =>
                    `<h3>${esc(item.q)}</h3><p>${esc(item.a)}</p>` +
                    `<p><a href="${esc(item.more.startsWith('#') ? `/help${item.more}` : item.more)}">Read the long version</a></p>`,
                )
                .join(''),
          )
          .join('') +
        `<p><a href="/help">Help</a> · <a href="/discover/users">People</a></p>`,
    ),
    head: head({
      title: faq.title,
      description: faq.description,
      path: '/faq',
      json: combine(
        crumbs([['Home', '/'], ['FAQ', '/faq']]),
        JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: questions.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        }),
      ),
    }),
  });
}

songs.forEach((s, i) => {
  const prev = songs[i - 1];
  const next = songs[i + 1];
  const sameArtist = songs.filter((o) => o.slug !== s.slug && o.artist === s.artist).slice(0, 8);
  pages.push({
    path: `/song/${encodeURIComponent(s.slug)}`,
    body: pre(
      `<h1>${esc(s.title)}</h1>` +
        `<p>${esc(credit(s))}${s.durationMs ? ` · ${Math.floor(s.durationMs / 60000)}:${String(Math.floor((s.durationMs % 60000) / 1000)).padStart(2, '0')}` : ''}</p>` +
        `<p>Every part on its own fader: vocals, drums, bass and the rest, with lyrics that light up as they are sung, an A-B loop and a slow-down that keeps the pitch.</p>` +
        `<p><a href="/discover/artists?artist=${encodeURIComponent(s.artist)}">More by ${esc(s.artist)}</a> · <a href="/library">Library</a></p>` +
        (sameArtist.length ? `<h2>Also by ${esc(s.artist)}</h2>${linkList(sameArtist.map((o) => [`/song/${encodeURIComponent(o.slug)}`, o.title]))}` : '') +
        (prev || next
          ? `<nav>${prev ? `<a href="/song/${encodeURIComponent(prev.slug)}">← ${esc(prev.title)}</a> ` : ''}${next ? `<a href="/song/${encodeURIComponent(next.slug)}">${esc(next.title)} →</a>` : ''}</nav>`
          : ''),
    ),
    head: head({
      title: `${s.title} · ${s.artist}`,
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
