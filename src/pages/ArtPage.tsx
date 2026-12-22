import { songArt, STYLES } from '../lib/art';
import type { Song } from '../lib/types';

/** Just the artwork. Songs take the designs one by one, so the first ones are the covers in the library. */
export function ArtPage({ songs }: { songs: Song[] }) {
  return (
    <main className="page">
      <div className="page-head"><h1>Artwork</h1></div>
      <ul className="gallery">
        {STYLES.map((_, i) => (
          <li key={i}><img src={songArt(songs[i]?.slug ?? `art-${i}`, i).url} alt={`Artwork ${i + 1}`} loading="lazy" decoding="async" /></li>
        ))}
      </ul>
    </main>
  );
}
