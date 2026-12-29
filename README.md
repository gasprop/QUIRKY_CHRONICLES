# Stem Vault

A browser stem player and practice room, built and run by **Aryan**.
Live at **https://stemv.in** · About the person behind it: **https://stemv.in/about** · Mail: thatonearyan@gmail.com

The repository name is the old project name; the product, the domain and the service worker all say Stem Vault.

A stem mixer and practice room (React + Vite + Web Audio). The browser streams the audio straight from
the public Hugging Face dataset; a small serverless API keeps accounts, favourites, playlists and follows.

`https://huggingface.co/datasets/aryanhubhaimai/music-stem-vault/resolve/main/`

## How new songs appear

The site reads `catalog.json` from the dataset **at runtime** (`cache: 'no-store'` plus a timestamp).
Upload songs and update `catalog.json`; no commit or redeploy is needed.

- A page load or returning to the tab re-reads the catalog; an empty vault is re-checked every 30 s.
- **Cached audio is keyed per song.** The stems, MP3, words and peaks for one song live under
  `<slug>:<version>:…` in IndexedDB, where `<version>` is that song's own entry (`songVersion()` in
  `src/lib/offline.ts`): its files, stem names, length and stem state. Adding or editing one song
  therefore re-downloads that song alone — it no longer wipes what every other song already cached.
- **Replacing media under the same name:** give that song its own `"updatedAt"` in `catalog.json`
  (an ISO stamp). It is folded into the version, so only that song refreshes. The top-level
  `updatedAt` still dates the catalogue as a whole and no longer takes the cache with it.
- **`"stem"` on each song** says how far the separation got: `"yes"` (all six stems, wears the
  STEM ✓ mark on its artwork) or `"partial"` (the full mix plays, the mixer shows
  "Full mix · Stems pending"). A song with `stem: "partial"` and no `stems` array is listed and
  playable — upload its MP3 and data files first, then flip it to `"yes"` when the stems land.
- Upload the media first and `catalog.json` last, so listed songs are always complete.

## Pages

`/` home · `/library` search (by song or by lyrics), filters and sorting · `/playlists` · `/playlist/<id>` · `/art` all artwork · `/login` accounts · `/users` people · `/u/<username>` profiles · `/top` leaderboards · `/p/<id>` shared playlists ·
`/song/<slug>` player · `/apps` the three apps, with a ticket each at `/apps/ios`, `/apps/android`, `/apps/mac`.
`sitemap.xml` is written at build time from the catalog, so songs added later appear in it after the
next deploy (their pages work immediately).

## Help and FAQ

`/help` is the manual: accounts, library, listening, practice, downloads, offline, playlists, people,
artists, the keyboard, privacy and what to do when something breaks. `/faq` is the same ground in short
questions. Both read `help.json` at the repository root — the single source, used by the two pages,
`scripts/prerender.mjs` (which bakes the words and the `FAQPage` structured data into the HTML) and
`scripts/sitemap.mjs`. A corrected answer is one edit in that file.

`public/e68bdba4fd91e73af3c4aa529328baa9.txt` is the IndexNow key. The file must stay at the site root:
it proves the domain to Bing, Yandex and the other engines that read the protocol, and the file name is
the key those engines are given. Deleting it stops submissions working.

## The apps page

`/apps` is where the iPhone, Android and Mac apps are described while they are in development, and it is
built to be finished later rather than rebuilt: `apps.json` at the repository root is the only place the three
are described, and the page, `scripts/prerender.mjs` and `scripts/sitemap.mjs` all read it. Change an app's
`url` from `null` to its store link and its card links to the store, its page gains the link, its prerendered
HTML starts advertising the download — no other edit, no new route. While `url` is null the page says the app
is in development and no store badge is drawn at all.

Each app has its own page (`/apps/ios`, `/apps/android`, `/apps/mac`) listing what the app adds — background
playback, offline downloads, notification and lock-screen controls, a menu-bar player — and what to know
before installing. The hub also says what does not change (same account, same library, no exclusive tracks,
the website stays free) and offers the website itself as the thing that already installs to the home screen
and plays downloaded songs offline.

## Layout

- **Phone:** now-playing screen with bottom tabs (Lyrics, Video, Mixer, Practice, Downloads); a mini player on the library page.
- **900 px and up:** lyrics in the middle, video and mixer on the right, player bar with waveform at the bottom; from 1200 px a song list on the left.
- Each song gets its own cover and colours: 362 designs drawn in code (`src/lib/art.ts`, `src/lib/designs.ts`, `src/lib/designs-more/`), then the Ink Atlas set — 3,900 SVG files in `public/art/`, listed in `src/lib/inkManifest.ts` (regenerate with `node scripts/import-ink-atlas.mjs <unzipped-backup-dir>`). Tiles and list covers show pre-rendered 320px WebP thumbnails in `public/art-thumb/` (`node scripts/make-thumbs.mjs`): a painted bitmap scrolls for free, unlike re-rasterizing each SVG's paper-grain filter per tile; the full SVG is fetched only for the large player view. Artwork files are fetched only when their tile scrolls into view; library and gallery pages render in batches as you scroll, and off-screen rows are skipped by the browser (`content-visibility`).

## Behaviour to know

- **Speed (0.5×–1.5×) keeps the original pitch.** Stems are resampled together and the mixed bus is shifted back by one [Signalsmith Stretch](https://signalsmith-audio.co.uk/code/stretch/) node (AudioWorklet + WASM), which is bypassed at 1×. Where that cannot load, speed still works but pitch follows it.
- **Sync:** all stems are `AudioBufferSourceNode`s on one `AudioContext`, started with the same time, offset,
  rate and native loop points. Mute / solo / volume use 10 ms linear ramps.
- **Video** is muted and follows the mixer clock; you always hear the stem mix.
- **Memory:** stems are fully decoded (about 21 MB per stereo stem per minute). Very long songs with six stems
  may be too much for older phones.
- Downloads are plain links with `?download=true` that open in a new tab; nothing is fetched until clicked.

## Listening and practice

- **Three lyric modes** (remembered): **Pure** clean words (`paths.lyricsPure`), **Practice** with hold length and start time on
  sustained words (`paths.lyricsPractice`), **Edit (Stretched)** (`paths.lyrics`). Songs without the newer files show `paths.lyrics`.
  Search and lyric cards use the clean words. Downloads offer the Pure and the Stretched SRT.
- **Timelines:** hover (or drag) the player bar or the mini player to read the exact moment before jumping there.
- **When a song ends:** replay, or the next one starts in 5 seconds. **Manual** (remembered) waits instead. With the screen
  locked, Auto moves on at once.
- **Words:** tap any word to jump to it; the word being sung fills up in time. Scrolling away shows a **Sync** button.
- **Line by line:** previous / next line, repeat one line, A–B loop, sections. A countdown during instrumental breaks.
- The song's artwork sits behind the words; **Living artwork** makes it move with the stems. **Lyric cards** turn a line into a shareable image. Full screen, four text sizes.
- **Queue, shuffle, repeat, playlists, favourites.** Playlists can be renamed inline, duplicated, exported/imported as files, and deleted or edited with Undo; songs reorder by dragging, are added many at a time from a picker, and each playlist carries its own artwork (or a collage/first-song cover) with its name printed on it, the self-filling Favourites, Recently played and Downloaded lists included. Mix, speed and place are remembered per song.
- **Accounts (optional).** Listening never needs one. Signing up (name, username, password — or an 8-character code, `XXX-XXXXX`, shown once) syncs playlists/favourites/history to MongoDB via the Vercel functions in `api/`, unlocks public/private playlists with likes, views and save-a-copy, profiles at `/u/<username>`, a Users page, following, and a Top page. The official account is chosen server-side by `OFFICIAL_USERNAME`; `MONGODB_URI` and `AUTH_SECRET` live in Vercel env, never in the repo.
- **Instant play:** while the mix is untouched the finished MP3 plays, so a song starts before its stems have arrived.
- **Locked screen:** phones silence Web Audio in the background, so playback moves to an `<audio>` element
  (for a custom mix, a copy rendered in memory). Lock-screen and headphone buttons work.
- **Offline:** the site can be installed; "Save for offline" (in a song's ⋯ menu) keeps stems, MP3 and lyrics on the device.
- Playlists, favourites and history live in this browser and, once you have an account, sync to the server copy (MongoDB) so they follow you between devices; guests keep the local-only behaviour. Downloads stay on the device. Each account keeps its own library on a device (`sv:playlists@<username>` and friends), parked there on sign-out rather than deleted or handed to the next person. Deleting a playlist moves it to a Trash it can be restored from, and the trash doubles as the tombstone that stops a stale copy from resurrecting it. Each playlist remembers the account copy it last agreed with, so a rename that has not been pushed yet is kept rather than overwritten by a pull; windows of the same browser follow each other's changes, and a change still waiting in the debounce is sent when the window goes to the background.

Keys: `Space` play/pause · `←` `→` 5 s · `,` `.` previous/next line · `R` repeat line · `A` / `B` loop points · `L` loop · `S` sync lyrics · `F` favourite · `Q` queue · `V` living artwork · `Esc` leave full screen · `?` list · `/` search the library.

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
