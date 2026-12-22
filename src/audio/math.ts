export interface Loop { a: number; b: number }

/** Buffer position after `elapsed` wall seconds from `from`, matching AudioBufferSourceNode looping. */
export function positionAt(from: number, elapsed: number, rate: number, duration: number, loop: Loop | null): number {
  const p = from + Math.max(0, elapsed) * rate;
  if (loop && from < loop.b && p >= loop.b) return loop.a + ((p - loop.a) % (loop.b - loop.a));
  return Math.min(p, duration);
}

/** Gain per stem from mute / solo / volume. Mute wins over solo. */
export function stemGain(name: string, volume: Record<string, number>, mute: ReadonlySet<string>, solo: ReadonlySet<string>): number {
  if (mute.has(name) || (solo.size > 0 && !solo.has(name))) return 0;
  return volume[name] ?? 1;
}
