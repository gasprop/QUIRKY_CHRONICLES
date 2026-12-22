import { useEffect, useState } from 'react';
import { songArt, STYLES, TOTAL, loadAllStyles } from '../lib/art';
import type { Song } from '../lib/types';

/** How many of the designs were there before the latest batch. */
const EARLIER = 312;

/** Just the artwork. Songs take the designs one by one; their covers lead, then the newest designs, then the rest. */
export function ArtPage({ songs }: { songs: Song[] }) {
  const [, setCount] = useState(STYLES.length);
  useEffect(() => { void loadAllStyles().then(() => setCount(STYLES.length), () => {}); }, []);
  const order = STYLES.map((_, i) => i);
  const rank = (i: number) => (i < songs.length ? 0 : i >= EARLIER ? 1 : 2);
  order.sort((a, b) => rank(a) - rank(b) || a - b);
  return (
    <main className="page">
      <div className="page-head"><h1>Artwork</h1><small>{TOTAL} designs</small></div>
      <ul className="gallery">
        {order.map((i) => (
          <li key={i}><img src={songArt(songs[i]?.slug ?? `art-${i}`, i).url} alt={`Artwork ${i + 1}`} loading="lazy" decoding="async" /></li>
        ))}
      </ul>
    </main>
  );
}
