// After `vite build`: list the built files in the service worker, so the app opens offline.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const files = ['/', ...readdirSync('dist/assets').map((f) => `/assets/${f}`),
  '/manifest.webmanifest', '/favicon.svg', '/character.webp', '/listener.webp', '/icon-192.png', '/icon-512.png'];
const version = createHash('sha1').update(files.join()).digest('hex').slice(0, 8);
const source = readFileSync('dist/sw.js', 'utf8')
  .replace("const FILES = ['/'];", `const FILES = ${JSON.stringify(files)};`)
  .replace("'sv-app-v1'", `'sv-app-${version}'`);
writeFileSync('dist/sw.js', source);
console.log(`sw.js: ${files.length} files, version ${version}`);
