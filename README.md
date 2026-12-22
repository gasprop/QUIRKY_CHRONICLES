# QUIRKY_CHRONICLES — Stem Vault

A static stem mixer and practice room (React + Vite + Web Audio). No backend, no database, no proxy:
the browser streams everything straight from the public Hugging Face dataset

`https://huggingface.co/datasets/aryanhubhaimai/music-stem-vault/resolve/main/`

**Live:** https://quirky-chronicles.vercel.app

## How new songs appear

The site reads `catalog.json` from the dataset **at runtime** (`cache: 'no-store'` plus a timestamp).
Upload songs and update `catalog.json`; no commit or redeploy is needed.

- A page load or returning to the tab re-reads the catalog; an empty vault is re-checked every 30 s.
- **Bump `updatedAt` on every change.** It is the cache key for stems in IndexedDB
  (`<slug>:<updatedAt>:<stem>`), so a bump also means stems are downloaded again on the next visit.
- Upload the media first and `catalog.json` last, so listed songs are always complete.

## Pages

`/` home · `/library` search, filters and sorting · `/song/<slug>` player. The top bar has Home, Library and Listening.
`sitemap.xml` is written at build time from the catalog, so songs added later appear in it after the next deploy
(their pages work immediately).

## Layout

- **Phone:** now-playing screen with bottom tabs (Lyrics, Video, Mixer, Practice, Downloads); a mini player on the library page.
- **900 px and up:** lyrics in the middle, video and mixer on the right, player bar with waveform at the bottom; from 1200 px a song list on the left.
- Each song's cover and lyrics backdrop are drawn in code (`src/lib/art.ts`).

## Behaviour to know

- **Speed (0.5×–1.5×) uses standard `playbackRate`: pitch changes with speed.** Pitch preservation is not implemented.
- **Sync:** all stems are `AudioBufferSourceNode`s on one `AudioContext`, started with the same time, offset,
  rate and native loop points. Mute / solo / volume use 10 ms linear ramps.
- **Video** is muted and follows the mixer clock; you always hear the stem mix.
- **Memory:** stems are fully decoded (about 21 MB per stereo stem per minute). Very long songs with six stems
  may be too much for older phones.
- Downloads are plain links with `?download=true` that open in a new tab; nothing is fetched until clicked.

## Listening and practice

- **Sync lyrics:** scrolling the lyrics stops the auto-scroll; a button shows the line being sung and jumps back to it.
- **Line by line:** previous / next line, and repeat one line.
- A countdown during instrumental breaks, four lyric text sizes, favourites, and a share link that starts at the current time.
- Mix, speed and place are remembered per song. At the end of a song: stop, play the next, or repeat.
- The screen is kept awake while playing (where the browser supports it).
- Favourites and memory live in this browser only; they do not sync between devices.

Keys: `Space` play/pause · `←` `→` 5 s · `,` `.` previous/next line · `R` repeat line · `A` / `B` loop points · `L` loop · `S` sync lyrics · `F` favourite · `?` list · `/` search the library.

## Develop

```bash
npm install
npm run dev        # real dataset
npm run dev:mock   # isolated fixture (VITE_USE_MOCK=1), placeholder names and in-memory test tones
npm test
npm run build
```

Center character: replace `public/character.webp`, or set `VITE_CHARACTER_IMAGE` (see `.env.example`).

## Checks

- `scripts/e2e-mock.mjs` — browser test of the UI and engine, including a null test for stem drift.
- `scripts/verify-live.mjs` — `APP_URL=https://… node scripts/verify-live.mjs` checks CORS, HTTP 206 and the deployed site.
- `.github/workflows/verify.yml` runs both on every push (and on demand from the Actions tab).

**Never commit media files**; `.gitignore` blocks them.
