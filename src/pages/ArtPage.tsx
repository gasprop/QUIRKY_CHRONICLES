import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { INK_TOTAL, songArt, STYLES, loadAllStyles } from '../lib/art';
import type { Song } from '../lib/types';

/** How many of the designs were there before the latest batch. */
const EARLIER = 312;
/** Tiles kept in the page at once: the window that moves with the scroll position. */
const WINDOW = 360;
const GAP = 10;

/** Just the artwork. Songs take the designs one by one; their covers lead, then the newest designs, then the rest.
 *  Only the rows near the screen are in the page at any moment (the rest is two spacer blocks holding
 *  their height), so a gallery of thousands stays light however far anyone scrolls: no thousands of
 *  decoded pictures pinned in memory, no mounting-all-at-once jank. */
export function ArtPage({ songs }: { songs: Song[] }) {
  const [count, setCount] = useState(STYLES.length);
  const [start, setStart] = useState(0);
  const [m, setM] = useState({ cols: 6, row: 170, top: 0 });
  const list = useRef<HTMLUListElement>(null);
  const startRef = useRef(0);
  startRef.current = start;
  useEffect(() => { void loadAllStyles().then(() => setCount(STYLES.length), () => {}); }, []);

  // every generated design first by the usual ranking, then the Ink Atlas files in their order
  const total = count + INK_TOTAL;
  const order = Array.from({ length: total }, (_, i) => i);
  const rank = (i: number) => (i < songs.length ? 0 : i >= EARLIER ? 1 : 2);
  order.sort((a, b) => rank(a) - rank(b) || a - b);

  // measure the grid: tiles per row and the pitch of a row (tile height + gap), and where the list begins
  const measure = () => {
    const ul = list.current;
    if (!ul) return;
    const tiles = ul.querySelectorAll('li');
    const first = tiles[0] as HTMLElement | undefined;
    if (!first) return;
    let cols = 0;
    for (const li of tiles) { if ((li as HTMLElement).offsetTop === first.offsetTop) cols++; else break; }
    cols = Math.max(1, cols);
    const row = first.clientWidth + GAP; // tiles are square: width is the row pitch, whatever has loaded yet
    // the invariant top of the whole gallery (spacer included), so window maths holds as it slides
    const top = ul.getBoundingClientRect().top + scrollY - (startRef.current / cols) * row;
    const next = { cols, row, top };
    setM((prev) => (prev.cols === next.cols && Math.abs(prev.row - next.row) < 1 && Math.abs(prev.top - next.top) < 1 ? prev : next));
  };
  useLayoutEffect(measure);
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const seen = new ResizeObserver(measure);
    seen.observe(ul);
    return () => seen.disconnect();
  }, []);

  // keep the start snapped to a row boundary, and never past the last full window
  const maxStart = Math.max(0, Math.floor((total - WINDOW) / m.cols) * m.cols);
  useEffect(() => {
    setStart((s) => {
      const snapped = Math.floor(s / m.cols) * m.cols;
      return Math.min(Math.max(0, snapped), maxStart);
    });
  }, [m.cols, maxStart]);

  // as the reader scrolls, slide the mounted window so its rows always cover the screen (with margin)
  useEffect(() => {
    let queued = false;
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const firstRow = Math.floor((scrollY - m.top) / m.row);
        const want = Math.min(Math.max(0, (firstRow - 4) * m.cols), maxStart);
        if (want !== startRef.current) setStart(want);
      });
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, [m, maxStart]);

  const mounted = order.slice(start, start + WINDOW);
  const rowsAbove = start / m.cols;
  const rowsBelow = Math.max(0, Math.ceil(total / m.cols) - rowsAbove - Math.ceil(mounted.length / m.cols));

  return (
    <main className="page">
      <div className="page-head"><h1>Artwork</h1><small>{total} designs</small></div>
      <div aria-hidden="true" style={{ height: rowsAbove * m.row }} />
      <ul className="gallery" ref={list}>
        {mounted.map((i) => (
          <li key={i}><img src={songArt(songs[i]?.slug ?? `art-${i}`, i).thumb} alt={`Artwork ${i + 1}`} loading="lazy" decoding="async" /></li>
        ))}
      </ul>
      <div aria-hidden="true" style={{ height: rowsBelow * m.row }} />
    </main>
  );
}
