/**
 * Pitch correction for slowed and sped-up stems: one Signalsmith Stretch node (WASM in an AudioWorklet) per
 * audio context, fed by the mixed stereo bus. The worklet is shipped as its own file, because the library
 * would otherwise rebuild it from its own (by then minified) source.
 */
import workletUrl from '../../node_modules/signalsmith-stretch/SignalsmithStretch.mjs?url';

export interface Stretch extends AudioNode {
  schedule(change: { output?: number; active: boolean; semitones?: number; tonalityHz?: number; formantCompensation?: boolean }): Promise<unknown>;
  latency(): Promise<number>;
}
export interface Shifter { node: Stretch; latency: number }

/** Semitones that undo what playing at `rate` does to the pitch. */
export const correction = (rate: number) => -12 * Math.log2(rate);

const made = new WeakMap<BaseAudioContext, Promise<Shifter | null>>();

/** Null where it cannot run (no AudioWorklet or WASM): playback then carries on without correction. */
export function loadStretch(ctx: BaseAudioContext): Promise<Shifter | null> {
  let shifter = made.get(ctx);
  if (!shifter) {
    const load = async () => {
      if (!ctx.audioWorklet || typeof WebAssembly !== 'object') return null;
      const { default: create } = await import('signalsmith-stretch');
      create.moduleUrl = workletUrl;
      const node = await create(ctx);
      return { node, latency: await node.latency() };
    };
    const gaveUp = new Promise<null>((done) => setTimeout(done, 8000, null));
    shifter = Promise.race([load(), gaveUp]).catch(() => null);
    made.set(ctx, shifter);
    void shifter.then((s) => { if (!s) made.delete(ctx); }); // the next change of speed tries again
  }
  return shifter;
}
