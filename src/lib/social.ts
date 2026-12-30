/**
 * The small social facts around a song: who keeps it, who is on it now, and which
 * playlists carry it. One request for all three, because they are read together.
 */
import { incognito } from './prefs';

export interface SocialPerson {
  username: string;
  name: string;
  isOfficial: boolean;
  avatar: number;
  /** When they gave the heart, or null for one given before dates were kept. */
  at: string | null;
  /** I follow them. */
  following: boolean;
  /** They follow me. */
  followsMe: boolean;
  you?: boolean;
}

export interface SocialPlaylist {
  id: string;
  /** The address used for a link somebody else can open: /p/<serverId>. */
  serverId: string;
  /** True when the playlist is mine, so it opens in place instead. */
  mine: boolean;
  name: string;
  cover: string | null;
  songs: number;
  likes: number;
  owner: { username: string; name: string } | null;
}

export interface SongSocial {
  slug: string;
  likes: number;
  likers: { count: number; people: SocialPerson[]; hidden: number };
  live: { count: number; people: SocialPerson[] };
  playlists: { count: number; items: SocialPlaylist[] };
}

export const emptySocial = (slug: string): SongSocial => ({
  slug,
  likes: 0,
  likers: { count: 0, people: [], hidden: 0 },
  live: { count: 0, people: [] },
  playlists: { count: 0, items: [] },
});

export async function loadSongSocial(slug: string): Promise<SongSocial> {
  const res = await fetch(`/api/song?slug=${encodeURIComponent(slug)}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Could not read the song');
  const data = await res.json() as SongSocial;
  return data?.live && data.playlists && data.likers ? data : emptySocial(slug);
}

/**
 * One quiet beat while a song plays, so "listening now" means now. Everwhere else the
 * player already says what it is doing; this says it to other people.
 */
export function notePresence(slug: string) {
  if (incognito.get()) return;
  try {
    fetch('/api/song', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    }).catch(() => {});
  } catch { /* nothing about listening depends on this */ }
}

export { sinceLabel, peopleCount } from './socialText';
