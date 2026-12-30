import {musicBase} from './scripts/music-source.mjs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The official account is configured once, on the server, as OFFICIAL_USERNAME. The page
 * for it should say the same thing to a crawler and to React, so the value is baked in
 * at build time for the client-side head as well.
 */
const official = String(process.env.OFFICIAL_USERNAME || '').trim().toLowerCase();

export default defineConfig({
  plugins: [react()],
  define: { __PUBLIC_MUSIC_BASE__: JSON.stringify(musicBase), __OFFICIAL_USERNAME__: JSON.stringify(official) },
  server: { host: '0.0.0.0', allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
});
