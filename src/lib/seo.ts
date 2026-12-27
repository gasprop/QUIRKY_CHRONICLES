/**
 * One place deciding what a page is called, what it says it is, and which address it
 * claims. The same shape is emitted at build time by scripts/prerender.mjs, so a crawler
 * that never runs JavaScript sees the identical answer to a person in a browser.
 */
import { useEffect } from 'react';
import { appById, appPath } from './apps';
import { IDENTITY } from './identity';
import type { Route } from './router';
import type { Song } from './types';

/** Baked in at build from SITE_URL; previews fall back to the canonical domain. */
export const SITE = (import.meta.env.VITE_SITE_URL || 'https://stemv.in').replace(/\/+$/, '');
export const BRAND = 'Stem Vault';
export const DEFAULT_IMAGE = `${SITE}/og-default.jpg`;

/** Baked in by vite.config.ts from the same variable the server uses. */
declare const __OFFICIAL_USERNAME__: string;
const OFFICIAL = (typeof __OFFICIAL_USERNAME__ === 'string' ? __OFFICIAL_USERNAME__ : '').toLowerCase();

export interface Seo {
  title: string;
  description: string;
  /** Absolute path this page claims. `null` = not a page worth indexing (kept out of the index). */
  path: string | null;
  robots: string;
  image: string;
  type: string;
}

/** Google truncates around 158 characters; cut on a word, never mid-credit. */
const clip = (s: string) => (s.length <= 158 ? s : `${s.slice(0, 155).replace(/[\s,·—–-]+\S*$/, '')}…`);

export const songDescription = (s: Song) =>
  clip(
    `${s.title} by ${s.artist}${s.year ? ` (${s.year})` : ''}${s.album ? `, from ${s.album}` : ''}: ` +
    'vocals, drums, bass and the rest on their own faders, with synced lyrics and an A-B loop.',
  );

export const songTitle = (s: Song) => `${s.title} · ${s.artist}`;

const LIBRARY_DESCRIPTION =
  'Every song in the vault, ready to pull apart: solo a stem, mute another, loop the hard part and sing along with synced lyrics.';

/** The description that names the person, used on the two pages where it belongs. */
export const FOUNDER_LINE = 'Built and run by Aryan.';

const indexable = (title: string, description: string, path: string): Seo => ({
  title, description: clip(description), path, robots: 'index,follow', image: DEFAULT_IMAGE, type: 'website',
});

/** `robots` without `index` keeps a page out of search without breaking the app or its links. */
const hidden = (title: string, description: string, path: string | null = null): Seo => ({
  title, description: clip(description), path, robots: 'noindex,follow', image: DEFAULT_IMAGE, type: 'website',
});

export function seoFor(route: Route, songs: Song[]): Seo {
  switch (route.page) {
    case 'home':
      return {
        ...indexable(
          'Stem Vault: pull any song apart, by Aryan',
          'A stem player and practice room by Aryan: vocals, drums, bass and the rest on their own faders, with synced lyrics, an A-B loop and a slow-down that keeps the pitch.',
          '/',
        ),
        image: DEFAULT_IMAGE,
        type: 'website',
      };

    case 'library':
      return indexable(
        'Song library',
        songs.length ? `${songs.length} songs. ${LIBRARY_DESCRIPTION}` : LIBRARY_DESCRIPTION,
        '/library',
      );

    case 'song': {
      const song = songs.find((s) => s.slug === route.slug);
      if (!song) return hidden('Song not in the vault', 'That song is not in the vault.', null);
      return {
        title: songTitle(song),
        description: songDescription(song),
        path: `/song/${encodeURIComponent(song.slug)}`,
        robots: 'index,follow',
        image: DEFAULT_IMAGE,
        type: 'music.song',
      };
    }

    case 'playlists':
      return indexable(
        'Playlists',
        'Playlists in the vault: build your own, copy someone else’s, and keep the ones you love at the top.',
        '/playlists',
      );

    case 'playlist':
      return hidden('Playlist', 'One of your playlists.', null);

    case 'art':
      return indexable(
        'Artwork',
        'The cover designs of the vault: drawn, not photographed, one per song.',
        '/art',
      );

    case 'apps':
      return indexable(
        'Apps for iPhone, Android and Mac',
        'Stem Vault apps for iPhone, Android and Mac are in development: offline downloads, background playback and native media controls, with the same library and account.',
        '/apps',
      );

    case 'about':
      return indexable(
        'About Stem Vault and Aryan, its founder',
        'Stem Vault is built and run by Aryan, who also wrote the help pages. Why it exists, how it is put together, and how to reach him.',
        '/about',
      );

    case 'help':
      return indexable(
        'Help',
        'How to play, practise, download and keep songs on Stem Vault: stems, lyric modes, loops, playlists, offline listening, accounts and what to do when something goes wrong.',
        '/help',
      );

    case 'faq':
      return indexable(
        'FAQ',
        'Short answers about Stem Vault: accounts, favourites, stems, slowing songs down, downloads, offline listening, playlists, privacy and the apps.',
        '/faq',
      );

    case 'app': {
      const app = appById(route.id);
      if (!app) return hidden('App not found', 'That app is not one of the three.', null);
      return indexable(
        `Stem Vault for ${app.name}`,
        `${app.line} ${app.system}. ${app.url ? `Available on ${app.store}.` : 'In development; no release date has been announced.'}`,
        appPath(app.id),
      );
    }

    case 'discover': {
      const titles: Record<string, [string, string]> = {
        songs: ['Top songs', 'The most played songs in the vault, and how long people stayed.'],
        playlists: ['Top playlists', 'The public playlists people actually listen to, most played first.'],
        listeners: ['Top listeners', 'Who has spent the most time listening, over the last week or all time.'],
        users: ['People', 'Everyone who has been in the vault lately, with the playlists they keep public.'],
        artists: ['Artists', 'Every artist in the vault, and the songs of theirs you can pull apart.'],
      };
      const [title, description] = titles[route.tab] ?? titles.songs;
      if (route.tab === 'artists' && route.artist) {
        return indexable(`${route.artist}: stems and lyrics`, `Songs by ${route.artist} in the vault: stems, synced lyrics and a practice loop.`, '/discover/artists');
      }
      return indexable(title, description, `/discover/${route.tab}`);
    }

    case 'feed':
      return hidden('Feed', 'What people have been playing, liking and copying lately.');

    case 'user':
      // the founder's own page is worth naming, because it is the address people land on
      if (OFFICIAL && route.username === OFFICIAL) {
        return indexable(
          `${IDENTITY.name} (@${route.username}) on ${BRAND}`,
          `${IDENTITY.name}, the founder of ${BRAND}, on ${BRAND}: public playlists, followers and what he has been listening to.`,
          `/u/${route.username}`,
        );
      }
      return indexable(
        `@${route.username}`,
        `@${route.username} on Stem Vault: their public playlists, followers and listening.`,
        `/u/${route.username}`,
      );

    case 'login':
      return hidden('Account', 'Sign in to Stem Vault.');

    case 'shared':
      return indexable('Shared playlist', 'A playlist someone shared from the vault.', `/p/${route.id}`);

    default:
      return hidden('Page not found', 'That page is not in the vault.');
  }
}

/* ---------------------------------------------------------------- the head itself */

const attr = (el: Element, name: string, value: string) => {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};

/** Finds the tag a prerendered page already carries, so nothing is ever duplicated. */
function tag(selector: string, create: () => HTMLElement): HTMLElement {
  const found = document.head.querySelector<HTMLElement>(selector);
  if (found) return found;
  const el = create();
  document.head.appendChild(el);
  return el;
}

const meta = (key: string, value: string) => {
  const isName = key.startsWith('twitter:') || key === 'description' || key === 'robots';
  const selector = isName ? `meta[name="${key}"]` : `meta[property="${key}"]`;
  const el = tag(selector, () => {
    const m = document.createElement('meta');
    m.setAttribute(isName ? 'name' : 'property', key);
    return m;
  });
  attr(el, 'content', value);
};

/** Keeps title, description, canonical, share tags and the robots directive in step with the route. */
export function useSeo(seo: Seo): void {
  useEffect(() => {
    document.title = seo.title.includes(BRAND) ? seo.title : `${seo.title} · ${BRAND}`;
    meta('description', seo.description);
    meta('robots', seo.robots);
    meta('og:type', seo.type);
    meta('og:site_name', BRAND);
    meta('og:title', seo.title);
    meta('og:description', seo.description);
    meta('og:image', seo.image);
    meta('twitter:card', 'summary_large_image');
    meta('twitter:title', seo.title);
    meta('twitter:description', seo.description);
    meta('twitter:image', seo.image);

    const canonical = tag('link[rel="canonical"]', () => {
      const l = document.createElement('link');
      l.setAttribute('rel', 'canonical');
      return l;
    });
    // A page with no claim (a private view, a 404) points at the section it belongs to
    // rather than dropping the tag, which would let every stray query string index itself.
    attr(canonical, 'href', `${SITE}${seo.path ?? '/'}`);
    meta('og:url', `${SITE}${seo.path ?? '/'}`);
  }, [seo]);
}
