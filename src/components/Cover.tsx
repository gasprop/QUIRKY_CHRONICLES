import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { paletteFor, songArt } from '../lib/art';

/** Title size in % of the cover width, so short names are big and long names still fit. */
export function titleSize(title: string): number {
  const longest = Math.max(1, ...title.split(/\s+/).map((w) => w.length));
  const byLength = title.length > 40 ? 8.5 : title.length > 26 ? 11 : title.length > 14 ? 14.5 : 20;
  const size = Math.min(byLength, 150 / longest);
  // scripts outside Latin fall back to a wider font
  return Math.max(7.5, /[^\u0000-\u024f\u2000-\u206f]/.test(title) ? size * 0.75 : size);
}

export function Cover({ slug, index, title }: { slug: string; index: number; title?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [warm, setWarm] = useState(false);
  // the artwork is generated only when the tile scrolls near the screen: a library of thousands
  // must not build (and rasterize) every cover up front. Until then the cover's own palette
  // colour stands in, which costs nothing to draw.
  useEffect(() => {
    if (warm) return;
    const el = ref.current;
    if (!el) return;
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setWarm(true); seen.disconnect(); }
    }, { rootMargin: '600px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [warm]);
  // list covers show the cheap small version: the full artwork (with its paper grain)
  // is reserved for the one large view in the player
  const style: CSSProperties = warm
    ? ({ '--art': songArt(slug, index).flat } as CSSProperties)
    : ({ '--art': 'none', backgroundColor: paletteFor(index).deep } as CSSProperties);
  return (
    <span ref={ref} className="cover" style={style}>
      {title && <span className="cover-title" style={{ fontSize: `${titleSize(title)}cqw` }}><span>{title}</span></span>}
    </span>
  );
}
