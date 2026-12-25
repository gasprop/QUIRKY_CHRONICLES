import { artInk } from '../lib/artInk';

/**
 * The playlist's name, set into its artwork. Live text over the image, never baked
 * in: one `art:` file can back several playlists, so renaming has to update instantly.
 */
export function ArtLabel({ art, name }: { art: string; name: string }) {
  const { ink, plate } = artInk(art);
  return <span className="art-label" style={{ color: ink, background: plate }}>{name}</span>;
}
