import { positionAt, stemGain, type Loop } from './math';

const RAMP = 0.01; // 10 ms mute / solo / volume ramps
const FADE = 0.006; // start / stop declick
const LEAD = 0.02; // schedule-ahead so every source gets the identical start time

interface Voice { source: AudioBufferSourceNode; fade: GainNode }

/** A plain <audio> element. Unlike Web Audio it starts streaming at once and keeps going with the screen locked. */
export type Deck = HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean };

/**
 * Sample-locked multi-stem transport: one context, one AudioBufferSourceNode per stem,
 * all started with the same (when, offset, rate, loop). Speed uses playbackRate (pitch follows speed).
 *
 * While the mix is untouched (all stems at 100%, nothing looped) the finished MP3 plays on the "deck" instead,
 * so a song starts before its stems have arrived. In the background a custom mix moves to the deck too, as a
 * rendered copy (see audio/mixdown.ts).
 */
export class Engine {
  private stems = new Map<string, { buffer: AudioBuffer; gain: GainNode }>();
  private voices: Voice[] = [];
  private master: GainNode;
  private anchorPos = 0;
  private anchorTime = 0;
  private listeners = new Set<() => void>();
  private onDeck = false;
  private original: string | null = null;
  private rendered: string | null = null;
  private hidden = false;
  private static deckOwner: Engine | null = null;

  /** called when a song plays through to its end */
  onEnded: (() => void) | null = null;
  playing = false;
  duration = 0;
  rate = 1;
  loop: Loop | null = null;
  volume: Record<string, number> = {};
  mute: ReadonlySet<string> = new Set();
  solo: ReadonlySet<string> = new Set();

  constructor(readonly ctx: BaseAudioContext, private deck: Deck | null = null) {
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
  /** True when there is something to hear right now, stems or not. */
  get audible() { return this.ready || !!this.original; }
  /** Which output is live: the MP3 element or the separate stems. */
  get output(): 'deck' | 'stems' { return this.onDeck ? 'deck' : 'stems'; }
  /** All stems at full level: the finished MP3 sounds the same. */
  get neutral() { return !this.mute.size && !this.solo.size && Object.values(this.volume).every((v) => v === 1); }

  setOriginal(url: string | null) {
    this.original = url;
    if (this.playing) this.route(this.position()); else this.emit();
  }

  /** A rendered copy of the current custom mix, for playing in the background. */
  setRendered(url: string | null) {
    this.rendered = url;
    if (this.playing && this.hidden && this.wantDeck()) this.route(this.position()); // the copy arrived late
  }

  /** The page went to the background or came back (phones only). */
  setHidden(hidden: boolean) {
    this.hidden = hidden;
    if (this.playing && this.wantDeck() !== this.onDeck) this.route(this.position());
  }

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
    // an untouched mix that is already playing from the MP3 carries straight on
    if (this.playing && !(this.onDeck && this.wantDeck())) this.route(this.position()); else this.emit();
  }

  /** The decoded stems with the level each one has right now (for artwork and mixdowns). */
  tracks(): { name: string; buffer: AudioBuffer; gain: number }[] {
    return [...this.stems].map(([name, s]) => ({ name, buffer: s.buffer, gain: stemGain(name, this.volume, this.mute, this.solo) }));
  }

  position(): number {
    if (!this.playing) return this.anchorPos;
    if (this.onDeck && this.deck) {
      const t = this.deck.currentTime;
      if (this.loop && t >= this.loop.b) return (this.deck.currentTime = this.loop.a);
      return t;
    }
    if (!this.voices.length) return this.anchorPos;
    return positionAt(this.anchorPos, this.ctx.currentTime - this.anchorTime, this.rate, this.duration || Infinity, this.loop);
  }

  /** May be called before anything has loaded: playback then begins as soon as it can. */
  play() {
    if (this.playing) return;
    if (this.duration && this.anchorPos >= this.duration - 0.05) this.anchorPos = this.loop?.a ?? 0;
    this.playing = true;
    this.route(this.anchorPos);
  }

  pause() {
    if (!this.playing) return;
    this.anchorPos = this.position();
    this.playing = false;
    this.stopVoices();
    this.stopDeck();
    this.emit();
  }

  seek(sec: number) {
    const to = Math.max(0, this.duration ? Math.min(sec, this.duration) : sec);
    if (this.loop && to >= this.loop.b) this.loop = null; // jumping past B leaves the loop
    this.anchorPos = to;
    if (!this.playing) this.emit();
    else if (this.onDeck && this.deck) { this.deck.currentTime = to; this.emit(); }
    else this.route(to);
  }

  setLoop(loop: Loop | null) {
    let at = this.position();
    this.loop = loop && loop.b - loop.a >= 0.05 ? loop : null;
    if (this.loop && at >= this.loop.b) at = this.loop.a;
    this.anchorPos = at;
    if (this.playing) this.route(at); else this.emit();
  }

  setRate(rate: number) {
    const r = Math.min(1.5, Math.max(0.5, rate));
    if (this.playing && this.onDeck && this.deck) this.deck.playbackRate = r;
    else if (this.playing && this.voices.length) {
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
    const at = this.position();
    this.volume = volume;
    this.mute = mute;
    this.solo = solo;
    this.rendered = null; // it was a copy of the old mix
    const now = this.ctx.currentTime;
    this.stems.forEach(({ gain }, name) => {
      const p = gain.gain;
      const current = p.value;
      p.cancelScheduledValues(now);
      p.setValueAtTime(current, now);
      p.linearRampToValueAtTime(stemGain(name, volume, mute, solo), now + RAMP);
    });
    if (this.playing && this.wantDeck() !== this.onDeck) this.route(at); else this.emit();
  }

  dispose() {
    this.stopVoices();
    this.stopDeck();
    if (this.deck && Engine.deckOwner === this) {
      this.deck.onended = this.deck.onpause = this.deck.ontimeupdate = null;
      Engine.deckOwner = null;
    }
    this.playing = false;
    this.onEnded = null;
    this.master.disconnect();
    this.stems.clear();
    this.listeners.clear();
  }

  private wantDeck(): boolean {
    if (!this.deck) return false;
    // a remembered custom mix waits for its stems rather than playing the parts you muted (unless nobody could hear them)
    if (!this.ready) return !!this.original && (this.neutral || this.hidden);
    // until the copy of a custom mix exists, the MP3 that is already playing is better than silence
    if (this.hidden) return !!(this.neutral ? this.original : this.rendered ?? (this.onDeck && this.original));
    return this.neutral && !this.loop && !!this.original;
  }

  /** Sends playback, from \`at\`, to whichever output fits the current state. */
  private route(at: number) {
    this.anchorPos = at;
    if (this.wantDeck()) {
      this.stopVoices();
      this.startDeck(at);
    } else {
      this.stopDeck();
      if (this.ready) this.startVoices(at); else this.emit();
    }
  }

  private startDeck(at: number) {
    const deck = this.deck!;
    const src = (this.ready && !this.neutral ? this.rendered ?? this.original : this.original)!;
    if (Engine.deckOwner !== this || deck.dataset.src !== src) {
      deck.dataset.src = src;
      deck.src = src;
    }
    Engine.deckOwner = this;
    this.onDeck = true;
    deck.onended = () => {
      if (!this.onDeck || !this.playing) return;
      if (this.loop) { deck.currentTime = this.loop.a; void deck.play(); return; }
      this.onDeck = false;
      this.finish();
    };
    // paused from outside: headphones pulled out, a phone call, the system's own controls
    deck.onpause = () => {
      if (!this.onDeck || !this.playing || !deck.paused || deck.ended) return;
      this.anchorPos = deck.currentTime;
      this.playing = false;
      this.onDeck = false;
      this.emit();
    };
    deck.ontimeupdate = () => { if (this.loop) this.position(); };
    deck.preservesPitch = deck.webkitPreservesPitch = false; // same sound as the stems at every speed
    deck.currentTime = at;
    deck.playbackRate = this.rate;
    deck.play()?.catch((e: DOMException) => {
      if (deck.dataset.src !== src || !this.onDeck || e.name === 'AbortError') return;
      if (e.name === 'NotAllowedError') { // the browser wants a tap first
        this.playing = false;
        this.onDeck = false;
        this.emit();
      } else { // the MP3 is missing or broken: the stems will do
        this.original = null;
        this.route(at);
      }
    });
    this.emit();
  }

  private stopDeck() {
    if (!this.onDeck) return;
    this.onDeck = false;
    this.deck?.pause();
  }

  private finish() {
    this.playing = false;
    this.anchorPos = this.duration;
    this.emit();
    this.onEnded?.();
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
        this.finish();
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
