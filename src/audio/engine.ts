import { positionAt, stemGain, type Loop } from './math';

const RAMP = 0.01; // 10 ms mute / solo / volume ramps
const FADE = 0.006; // start / stop declick
const LEAD = 0.02; // schedule-ahead so every source gets the identical start time

interface Voice { source: AudioBufferSourceNode; fade: GainNode }

/**
 * Sample-locked multi-stem transport: one context, one AudioBufferSourceNode per stem,
 * all started with the same (when, offset, rate, loop). Speed uses playbackRate (pitch follows speed).
 */
export class Engine {
  private stems = new Map<string, { buffer: AudioBuffer; gain: GainNode }>();
  private voices: Voice[] = [];
  private master: GainNode;
  private anchorPos = 0;
  private anchorTime = 0;
  private listeners = new Set<() => void>();

  /** called when a song plays through to its end */
  onEnded: (() => void) | null = null;
  playing = false;
  duration = 0;
  rate = 1;
  loop: Loop | null = null;
  volume: Record<string, number> = {};
  mute: ReadonlySet<string> = new Set();
  solo: ReadonlySet<string> = new Set();

  constructor(readonly ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    this.master.connect(limiter).connect(ctx.destination);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() { this.listeners.forEach((f) => f()); }

  get ready() { return this.stems.size > 0; }

  /** Installs the decoded stems. Shorter ones are padded so every source loops and ends on the same sample. */
  setBuffers(buffers: Record<string, AudioBuffer>) {
    this.stopVoices();
    this.stems.forEach((s) => s.gain.disconnect());
    this.stems.clear();
    const length = Math.max(...Object.values(buffers).map((b) => b.length));
    for (const [name, raw] of Object.entries(buffers)) {
      let buffer = raw;
      if (raw.length < length) {
        buffer = this.ctx.createBuffer(raw.numberOfChannels, length, raw.sampleRate);
        for (let c = 0; c < raw.numberOfChannels; c++) buffer.copyToChannel(raw.getChannelData(c), c);
      }
      const gain = this.ctx.createGain();
      gain.gain.value = stemGain(name, this.volume, this.mute, this.solo);
      gain.connect(this.master);
      this.stems.set(name, { buffer, gain });
    }
    this.duration = Math.max(...[...this.stems.values()].map((s) => s.buffer.duration));
    if (this.playing) this.startVoices(this.anchorPos); else this.emit();
  }

  position(): number {
    if (!this.playing || !this.voices.length) return this.anchorPos;
    return positionAt(this.anchorPos, this.ctx.currentTime - this.anchorTime, this.rate, this.duration || Infinity, this.loop);
  }

  /** May be called before decode finishes: playback then begins as soon as the buffers arrive. */
  play() {
    if (this.playing) return;
    if (this.duration && this.anchorPos >= this.duration - 0.05) this.anchorPos = this.loop?.a ?? 0;
    this.playing = true;
    if (this.ready) this.startVoices(this.anchorPos); else this.emit();
  }

  pause() {
    if (!this.playing) return;
    this.anchorPos = this.position();
    this.playing = false;
    this.stopVoices();
    this.emit();
  }

  seek(sec: number) {
    const to = Math.max(0, this.duration ? Math.min(sec, this.duration) : sec);
    if (this.loop && to >= this.loop.b) this.loop = null; // jumping past B leaves the loop
    this.anchorPos = to;
    if (this.playing && this.ready) this.startVoices(to); else this.emit();
  }

  setLoop(loop: Loop | null) {
    let at = this.position();
    this.loop = loop && loop.b - loop.a >= 0.05 ? loop : null;
    if (this.loop && at >= this.loop.b) at = this.loop.a;
    this.anchorPos = at;
    if (this.playing && this.ready) this.startVoices(at); else this.emit();
  }

  setRate(rate: number) {
    const r = Math.min(1.5, Math.max(0.5, rate));
    if (this.playing && this.voices.length) {
      // all sources switch at the same scheduled instant, so they stay sample-locked
      const t = Math.max(this.anchorTime, this.ctx.currentTime + LEAD);
      this.anchorPos = positionAt(this.anchorPos, t - this.anchorTime, this.rate, this.duration, this.loop);
      this.anchorTime = t;
      this.voices.forEach((v) => v.source.playbackRate.setValueAtTime(r, t));
    }
    this.rate = r;
    this.emit();
  }

  setMix(volume: Record<string, number>, mute: ReadonlySet<string>, solo: ReadonlySet<string>) {
    this.volume = volume;
    this.mute = mute;
    this.solo = solo;
    const now = this.ctx.currentTime;
    this.stems.forEach(({ gain }, name) => {
      const p = gain.gain;
      const current = p.value;
      p.cancelScheduledValues(now);
      p.setValueAtTime(current, now);
      p.linearRampToValueAtTime(stemGain(name, volume, mute, solo), now + RAMP);
    });
    this.emit();
  }

  dispose() {
    this.stopVoices();
    this.playing = false;
    this.master.disconnect();
    this.stems.clear();
    this.listeners.clear();
  }

  private startVoices(offset: number) {
    this.stopVoices();
    const when = this.ctx.currentTime + LEAD;
    this.anchorPos = offset;
    this.anchorTime = when;
    this.stems.forEach(({ buffer, gain }) => {
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = this.rate;
      if (this.loop) {
        source.loop = true;
        source.loopStart = this.loop.a;
        source.loopEnd = Math.min(this.loop.b, buffer.duration);
      }
      const fade = this.ctx.createGain();
      fade.gain.setValueAtTime(0, when);
      fade.gain.linearRampToValueAtTime(1, when + FADE);
      source.connect(fade).connect(gain);
      source.start(when, Math.min(offset, buffer.duration));
      this.voices.push({ source, fade });
    });
    const first = this.voices[0]?.source;
    if (first) {
      first.onended = () => {
        if (this.voices[0]?.source !== first) return; // replaced or stopped on purpose
        this.voices = [];
        this.playing = false;
        this.anchorPos = this.duration;
        this.emit();
        this.onEnded?.();
      };
    }
    this.emit();
  }

  private stopVoices() {
    const now = this.ctx.currentTime;
    for (const { source, fade } of this.voices) {
      source.onended = () => fade.disconnect();
      fade.gain.cancelScheduledValues(now);
      fade.gain.setValueAtTime(1, now);
      fade.gain.linearRampToValueAtTime(0, now + FADE);
      source.stop(now + FADE);
    }
    this.voices = [];
  }
}
