// After `vite build`: list the built files in the service worker, so the app opens offline.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

// Huge assets (an artwork bundle, say) are loaded on demand instead: precaching one would make
// installing the service worker download tens of megabytes before anything can work offline.
const PRECACHE_MAX = 1_500_000;
// Chunks the app imports on demand (the time-stretch engine, the long tail of artwork) are
// left out too: installing the worker should not download them on the off-chance.
const ON_DEMAND = /^(SignalsmithStretch|designs-more|mock)-/;
const assets = readdirSync('dist/assets')
  .filter((f) => statSync(`dist/assets/${f}`).size <= PRECACHE_MAX && !ON_DEMAND.test(f))
  .map((f) => `/assets/${f}`);

const files = ['/', ...assets,
  '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png',
  // Just the two pictures the first screen needs. The bigger renditions load on demand, so
  // installing the worker does not eat the bandwidth the first paint is waiting for.
  '/character-420.avif'];
const version = createHash('sha1').update(files.join()).digest('hex').slice(0, 8);
const source = readFileSync('dist/sw.js', 'utf8')
  .replace("const FILES = ['/'];", `const FILES = ${JSON.stringify(files)};`)
  .replace("'sv-app-v1'", `'sv-app-${version}'`);
writeFileSync('dist/sw.js', source);
console.log(`sw.js: ${files.length} files, version ${version}`);
