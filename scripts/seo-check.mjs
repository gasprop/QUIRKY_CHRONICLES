#!/usr/bin/env node
/**
 * Guards the indexing surface: every page in the sitemap must answer 200 with a unique
 * title, a description of a sane length, a self-referencing canonical, exactly one <h1>
 * and parseable structured data. Unknown addresses must answer 404, not a 200 shell.
 *
 *   node scripts/seo-check.mjs                     # against https://stemv.in
 *   BASE_URL=http://localhost:4173 node scripts/seo-check.mjs
 *
 * Exits non-zero on the first problem, so CI stops a regression before it ships.
 */
import { readFileSync } from 'node:fs';

const BASE = (process.env.BASE_URL || 'https://stemv.in').replace(/\/+$/, '');
const UA = 'StemVaultSeoCheck/1.0 (+https://stemv.in)';

const problems = [];
const fail = (url, message) => problems.push(`${url} — ${message}`);

const get = async (path) => {
  const res = await fetch(BASE + path, { headers: { 'user-agent': UA }, redirect: 'follow' });
  return { res, body: await res.text() };
};

const pick = (html, re) => {
  const m = re.exec(html);
  return m ? m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim() : '';
};
const titleOf = (html) => pick(html, /<title>([^<]*)<\/title>/);
const descOf = (html) => pick(html, /<meta name="description" content="([^"]*)"/);
const canonicalOf = (html) => pick(html, /<link rel="canonical" href="([^"]*)"/);
const robotsOf = (html) => pick(html, /<meta name="robots" content="([^"]*)"/);
const h1Count = (html) => (html.match(/<h1[\s>]/g) || []).length;

const jsonLd = (html) => {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  const types = [];
  const nodes = [];
  for (const [, raw] of blocks) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { ok: false, types, nodes };
    }
    const list = Array.isArray(parsed) ? parsed : [parsed];
    for (const node of list) {
      if (!node) continue;
      for (const part of node['@graph'] || [node]) {
        if (part && part['@type']) {
          types.push(part['@type']);
          nodes.push(part);
        }
      }
    }
  }
  return { ok: true, types, nodes };
};

/** The name the site is supposed to give for "who runs this". One file, one spelling. */
const identity = JSON.parse(readFileSync(new URL('../identity.json', import.meta.url), 'utf8'));

/** Every page the sitemap advertises, plus the two that must never be advertised. */
const check = async () => {
  const { res: robotsRes, body: robots } = await get('/robots.txt');
  if (!robotsRes.ok) fail('/robots.txt', `HTTP ${robotsRes.status}`);
  if (!/Sitemap:\s*https?:\/\/\S+/.test(robots)) fail('/robots.txt', 'no Sitemap line');
  for (const must of ['/api/', '/feed', '/login']) {
    if (!robots.includes(must)) fail('/robots.txt', `does not disallow ${must}`);
  }

  const { res: mapRes, body: map } = await get('/sitemap.xml');
  if (!mapRes.ok) throw new Error(`sitemap.xml HTTP ${mapRes.status}`);
  const urls = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (urls.length < 10) fail('/sitemap.xml', `only ${urls.length} URLs`);
  if (urls.some((u) => /\/(feed|login|playlist)\//.test(u) || /\/(feed|login)$/.test(u))) {
    fail('/sitemap.xml', 'advertises a page that needs a session');
  }
  if (!urls.includes(`${BASE}/about`)) fail('/sitemap.xml', 'does not advertise /about');
  const repeated = urls.filter((u, i) => urls.indexOf(u) !== i);
  if (repeated.length) fail('/sitemap.xml', `lists ${[...new Set(repeated)].slice(0, 3).join(', ')} more than once`);
  for (const path of ['/', '/library', '/art', '/playlists', '/apps', '/help', '/faq', '/discover/songs']) {
    if (!urls.includes(BASE + path)) fail('/sitemap.xml', `does not advertise ${path}`);
  }

  /* Files a browser or a crawler asks for by name. A 404 on any of these is silent. */
  const icon = await fetch(BASE + '/favicon.ico', { headers: { 'user-agent': UA } });
  if (icon.status !== 200) fail('/favicon.ico', `HTTP ${icon.status}`);
  const iconType = icon.headers.get('content-type') || '';
  if (!/icon/.test(iconType)) fail('/favicon.ico', `content-type is ${iconType || 'missing'}`);
  const llms = await get('/llms.txt');
  if (!llms.res.ok || !llms.body.startsWith('# ')) fail('/llms.txt', `HTTP ${llms.res.status}`);
  if (robots.includes('llms.txt')) fail('/robots.txt', 'blocks /llms.txt');
  const key = await get('/dddf73c7a2362b91871b44f9450c296d.txt');
  if (!key.res.ok) fail('/dddf73c7a2362b91871b44f9450c296d.txt', `HTTP ${key.res.status}`);
  else if (key.body.trim() !== 'dddf73c7a2362b91871b44f9450c296d') fail('/dddf73c7a2362b91871b44f9450c296d.txt', 'does not contain the key');
  if (robots.includes('dddf73c7a2362b91871b44f9450c296d')) fail('/robots.txt', 'blocks the IndexNow key file');

  /* A page behind a session must say noindex in the shell as well as in the app, because
   * a crawler that does not run JavaScript only ever sees the shell. */
  for (const path of ['/feed', '/login']) {
    const res = await fetch(BASE + path, { headers: { 'user-agent': UA } });
    const body = await res.text();
    const header = res.headers.get('x-robots-tag') || '';
    if (!/noindex/i.test(header) && !/noindex/i.test(robotsOf(body))) {
      fail(path, `is indexable (header "${header}", meta "${robotsOf(body) || 'none'}")`);
    }
  }

  const seen = new Map();
  const rows = [];
  for (const url of urls) {
    const path = url.startsWith(BASE) ? url.slice(BASE.length) || '/' : url;
    const { res, body } = await get(path);
    if (res.status !== 200) {
      fail(path, `HTTP ${res.status}`);
      continue;
    }
    const title = titleOf(body);
    const description = descOf(body);
    const canonical = canonicalOf(body);
    const robotsMeta = robotsOf(body);
    const h1 = h1Count(body);
    const ld = jsonLd(body);

    if (!title) fail(path, 'no <title>');
    if (/[\u2014\u2013]/.test(title) || /[\u2014\u2013]/.test(description)) fail(path, 'em dash in the title or description');
    if (seen.has(title)) fail(path, `duplicate title with ${seen.get(title)}`);
    else seen.set(title, path);
    if (description.length < 50 || description.length > 165) fail(path, `description is ${description.length} chars`);
    if (canonical !== url) fail(path, `canonical is ${canonical || 'missing'}, expected ${url}`);
    if (robotsMeta.includes('noindex')) fail(path, 'is noindex but advertised in the sitemap');
    if (h1 !== 1) fail(path, `${h1} <h1> elements`);
    if (!ld.ok) fail(path, 'structured data does not parse');
    if (!body.includes('id="root"')) fail(path, 'no app root — React cannot mount');

    /* The source repository is private. A crawler that finds it in the structured data
     * or in the markup learns an address nobody outside the project can reach. */
    const sameAs = ld.nodes.flatMap((n) => [].concat(n.sameAs || []));
    if (sameAs.some((u) => /github\.com/i.test(u))) fail(path, 'points sameAs at the private repository');
    if (/gasprop/i.test(body)) fail(path, 'mentions the private repository');

    const org = ld.nodes.find((n) => n['@type'] === 'Organization');
    const who = ld.nodes.find((n) => n['@type'] === 'Person');
    if (path === '/' || path === '/about') {
      if (!org) fail(path, 'no Organization in the structured data');
      if (!who || who.name !== identity.name) fail(path, `no Person named ${identity.name}`);
      const founderId = org && org.founder && org.founder['@id'];
      if (!founderId || !who || founderId !== who['@id']) fail(path, 'the Organization does not point at the person as its founder');
      if (!body.includes(identity.name)) fail(path, `the words ${identity.name} never appear on the page`);
    }
    if (path === '/about' && !/founder/i.test(title)) fail(path, 'the title does not say founder');

    rows.push({ path, title: title.slice(0, 48), description: description.length, schema: ld.types.join('+') });
  }

  // A made-up address must be a real 404, and a made-up song must not pretend to exist.
  // (A local preview server answers 200 with the shell for anything, so this only runs remotely.)
  for (const path of process.env.SKIP_404 ? [] : ['/definitely-not-a-page', '/song/definitely-not-a-song']) {
    const res = await fetch(BASE + path, { headers: { 'user-agent': UA }, redirect: 'manual' });
    if (res.status !== 404) fail(path, `HTTP ${res.status}, expected 404`);
  }

  console.table(rows.slice(0, 12));
  console.log(`${rows.length} pages checked · ${urls.length} in the sitemap`);
  if (problems.length) {
    console.error(`\n${problems.length} problem(s):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log('seo: all checks passed');
};

check().catch((e) => {
  console.error(`seo-check failed: ${e.message}`);
  process.exit(1);
});
