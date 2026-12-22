export function fmt(sec: number, tenths = false): string {
  const t = Math.max(0, sec);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${(tenths ? (Math.floor(s * 10) / 10).toFixed(1) : String(Math.floor(s))).padStart(tenths ? 4 : 2, '0')}`;
}
export const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
