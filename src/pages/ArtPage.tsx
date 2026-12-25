import { useEffect, useRef, useState } from 'react';
import { INK_TOTAL, songArt, STYLES, loadAllStyles } from '../lib/art';
import type { Song } from '../lib/types';

/** How many of the designs were there before the latest batch. */
const EARLIER = 312;
const PAGE = 72;

/** Just the artwork. Songs take the designs one by one; their covers lead, then the newest designs, then the rest.
 *  Tiles join the page in batches as the reader scrolls, so a gallery of thousands never builds (or paints) all at once. */
export function ArtPage({ songs }: { songs: Song[] }) {
  const [count, setCount] = useState(STYLES.length);
  const [visible, setVisible] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => { void loadAllStyles().then(() => setCount(STYLES.length), () => {}); }, []);
  useEffect(() => setVisible(PAGE), [count]);
  // every generated design first by the usual ranking, then the Ink Atlas files in their order
  const order = Array.from({ length: count + INK_TOTAL }, (_, i) => i);
  const rank = (i: number) => (i < songs.length ? 0 : i >= EARLIER ? 1 : 2);
  order.sort((a, b) => rank(a) - rank(b) || a - b);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || visible >= order.length) return;
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVisible((v) => v + PAGE); }, { rootMargin: '900px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [visible, order.length]);
  return (
    <main className="page">
      <div className="page-head"><h1>Artwork</h1><small>{count + INK_TOTAL} designs</small></div>
      <ul className="gallery">
        {order.slice(0, visible).map((i) => (
          <li key={i}><img src={songArt(songs[i]?.slug ?? `art-${i}`, i).url} alt={`Artwork ${i + 1}`} loading="lazy" decoding="async" /></li>
        ))}
      </ul>
      {visible < order.length && <div ref={sentinel} aria-hidden="true" />}
    </main>
  );
}
