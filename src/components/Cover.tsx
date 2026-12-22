import type { CSSProperties } from 'react';
import { songArt } from '../lib/art';

/** Title size in % of the cover width, so short names are big and long names still fit. */
export function titleSize(title: string): number {
  const longest = Math.max(1, ...title.split(/\s+/).map((w) => w.length));
  const byLength = title.length > 40 ? 8.5 : title.length > 26 ? 11 : title.length > 14 ? 14.5 : 20;
  const size = Math.min(byLength, 150 / longest);
  // scripts outside Latin fall back to a wider font
  return Math.max(7.5, /[^\u0000-\u024f\u2000-\u206f]/.test(title) ? size * 0.75 : size);
}

export function Cover({ slug, index, title }: { slug: string; index: number; title?: string }) {
  return (
    <span className="cover" style={{ '--art': songArt(slug, index).image } as CSSProperties}>
      {title && <span className="cover-title" style={{ fontSize: `${titleSize(title)}cqw` }}><span>{title}</span></span>}
    </span>
  );
}
