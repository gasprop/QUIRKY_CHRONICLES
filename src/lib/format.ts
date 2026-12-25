export function fmt(sec: number, tenths = false): string {
  const t = Math.max(0, sec);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${(tenths ? (Math.floor(s * 10) / 10).toFixed(1) : String(Math.floor(s))).padStart(tenths ? 4 : 2, '0')}`;
}
export const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Artist, then whatever else the catalog knows: album, year and a short note. */
export const credit = (s: { artist: string; album?: string; year?: number; note?: string }) =>
  [s.artist, s.album, s.year, s.note].filter(Boolean).join(' · ');

/** 1200 → "1.2k", 12 400 → "12k", 3 400 000 → "3.4m" — counters stay one short token. */
export function compact(n: number): string {
  const v = Math.max(0, Math.round(n));
  if (v < 1000) return String(v);
  if (v < 1e6) return `${(v / 1000).toFixed(v < 1e4 ? 1 : 0).replace(/\.0$/, '')}k`;
  return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}m`;
}
