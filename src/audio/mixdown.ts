/** Renders the current custom mix to an in-memory copy, so it can keep playing with the screen locked. */
import type { Engine } from './engine';

export function encodeWav(channels: Float32Array[], sampleRate: number): Blob {
  const frames = channels[0].length, count = channels.length;
  const buf = new ArrayBuffer(44 + frames * count * 2);
  const view = new DataView(buf);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, buf.byteLength - 8, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * count * 2, true);
  view.setUint16(32, count * 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, buf.byteLength - 44, true);
  const out = new Int16Array(buf, 44);
  channels.forEach((data, c) => {
    for (let i = 0; i < frames; i++) out[i * count + c] = Math.max(-1, Math.min(1, data[i])) * 32767;
  });
  return new Blob([buf], { type: 'audio/wav' });
}

export async function renderMix(engine: Engine): Promise<Blob | null> {
  const tracks = engine.tracks();
  if (!tracks.length) return null;
  const { length, sampleRate } = tracks[0].buffer;
  const ctx = new OfflineAudioContext(2, length, sampleRate);
  for (const t of tracks) {
    if (!t.gain) continue;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = t.buffer;
    gain.gain.value = t.gain;
    source.connect(gain).connect(ctx.destination);
    source.start();
  }
  const out = await ctx.startRendering();
  return encodeWav([out.getChannelData(0), out.getChannelData(1)], sampleRate);
}
