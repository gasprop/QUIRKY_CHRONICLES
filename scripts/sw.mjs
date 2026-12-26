// After `vite build`: list the built files in the service worker, so the app opens offline.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

// Huge assets (an artwork bundle, say) are loaded on demand instead: precaching one would make
// installing the service worker download tens of megabytes before anything can work offline.
const PRECACHE_MAX = 1_500_000;
const assets = readdirSync('dist/assets').filter((f) => statSync(`dist/assets/${f}`).size <= PRECACHE_MAX).map((f) => `/assets/${f}`);

const files = ['/', ...assets,
  '/manifest.webmanifest', '/favicon.svg', '/character-420.avif', '/character-720.avif', '/character.webp', '/listener-640.avif', '/listener.webp', '/icon-192.png', '/icon-512.png'];
const version = createHash('sha1').update(files.join()).digest('hex').slice(0, 8);
const source = readFileSync('dist/sw.js', 'utf8')
  .replace("const FILES = ['/'];", `const FILES = ${JSON.stringify(files)};`)
  .replace("'sv-app-v1'", `'sv-app-${version}'`);
writeFileSync('dist/sw.js', source);
console.log(`sw.js: ${files.length} files, version ${version}`);
