/** The purpose-made playlist artworks (public/playlist-art), chosen by cover key `art:<name>`. */
export const PLAYLIST_ART = [
  'tram-road', 'sun-ridges', 'lake-sunrise', 'cable-car',
  'sailboat-sea', 'balloon-dawn', 'lighthouse-dusk', 'viaduct-train',
  'paper-plane', 'lone-pine', 'desert-caravan', 'misty-bridge',
  'misty-river-bend', 'misty-lake-rowboat', 'misty-valley-river', 'misty-sea-stacks', 'misty-terraces',
] as const;

export const playlistArtCover = (name: string) => `art:${name}`;
export const playlistArtUrl = (name: string) => `/playlist-art/${name}.jpg`;

/** The artwork a cover key names, or null when the cover is a catalogue design / collage / first song. */
export function poolArtOf(cover?: string | null): string | null {
  if (!cover?.startsWith('art:')) return null;
  const name = cover.slice(4);
  return (PLAYLIST_ART as readonly string[]).includes(name) ? name : null;
}

/** A stable pool index from any string — a playlist's own face until shuffled. */
export function poolIndexFor(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % PLAYLIST_ART.length;
}

export const randomPoolArt = (except?: string | null): string => {
  let name = PLAYLIST_ART[Math.floor(Math.random() * PLAYLIST_ART.length)];
  if (name === except) name = PLAYLIST_ART[(PLAYLIST_ART.indexOf(name as never) + 1) % PLAYLIST_ART.length];
  return name;
};
