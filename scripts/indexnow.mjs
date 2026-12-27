#!/usr/bin/env node
/**
 * Tells IndexNow (Bing, Yandex, Seznam, Naver) that the vault changed, so a new or edited
 * page is fetched the same day instead of whenever the next crawl happens to fall.
 *
 *   node scripts/indexnow.mjs
 *
 * It reads the live sitemap first, so it can only ever submit addresses the site already
 * advertises. Google does not take part in IndexNow and is reached through Search Console.
 */
const HOST = 'stemv.in';
const KEY = 'dddf73c7a2362b91871b44f9450c296d';
const SITEMAP = `https://${HOST}/sitemap.xml`;

const xml = await fetch(SITEMAP).then((r) => {
  if (!r.ok) throw new Error(`sitemap HTTP ${r.status}`);
  return r.text();
});
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
if (!urlList.length) throw new Error('the sitemap listed nothing');

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});
const detail = await res.text();
console.log(`indexnow: HTTP ${res.status} for ${urlList.length} URLs${detail ? ` (${detail.slice(0, 200)})` : ''}`);
if (res.status !== 200 && res.status !== 202) process.exit(1);
