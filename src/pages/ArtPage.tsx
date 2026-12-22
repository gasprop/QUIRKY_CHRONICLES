import { songArt, STYLES } from '../lib/art';
import { inApp, songPath } from '../lib/router';
import type { Song } from '../lib/types';

/** Every artwork in order. Songs take them one by one, so the empty ones are waiting for the next uploads. */
export function ArtPage({ songs, onOpen }: { songs: Song[]; onOpen: (slug: string) => void }) {
  return (
    <main className="page">
      <div className="page-head"><h1>Artwork</h1></div>
      <p className="muted">{STYLES.length} designs, drawn in code. Each new song gets the next one.</p>
      <ul className="gallery">
        {STYLES.map((_, i) => {
          const song = songs[i];
          const img = <img src={songArt(song?.slug ?? `art-${i}`, i).url} alt={song ? `Artwork of ${song.title}` : `Artwork ${i + 1}`} loading="lazy" decoding="async" />;
          return (
            <li key={i}>
              {song
                ? <a href={songPath(song.slug)} onClick={(e) => inApp(e, () => onOpen(song.slug))}>{img}<span>{song.title}</span></a>
                : img}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
