import { artistArtUrl, artistInitials } from '../lib/artists';

/** A singer's face: the portrait when we have one, initials on a disc when we don't. */
export function ArtistFace({ name, size = 64 }: { name: string; size?: number }) {
  const art = artistArtUrl(name);
  return (
    <span className="artist-face" style={{ width: size, height: size }}>
      {art
        ? <img src={art} alt="" loading="lazy" width={size} height={size} />
        : <span className="artist-initials" aria-hidden="true">{artistInitials(name)}</span>}
    </span>
  );
}
