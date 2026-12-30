import {deckGain,output} from './output';
import { positionAt, stemGain, type Loop } from './math';
import { correction, loadStretch, type Shifter } from './stretch';

const RAMP = 0.01; // 10 ms mute / solo / volume ramps
const FADE = 0.006; // start / stop declick
const LEAD = 0.02; // schedule-ahead so every source gets the identical start time

interface Voice { source: AudioBufferSourceNode; fade: GainNode }

/** A plain <audio> element. Unlike Web Audio it starts streaming at once and keeps going with the screen locked. */
export type Deck = HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean };

/**
 * Sample-locked multi-stem transport: one context, one AudioBufferSourceNode per stem,
 * all started with the same (when, offset, rate, loop). Speed uses playbackRate on every
 * source, and the mixed bus is shifted back to the original pitch (audio/stretch.ts).
 *
 * While the mix is untouched (all stems at 100%, nothing looped) the finished MP3 plays on the "deck" instead,
 * so a song starts before its stems have arrived. In the background a custom mix moves to the deck too, as a
 * rendered copy (see audio/mixdown.ts).
 */
export class Engine {
  private stems = new Map<string, { buffer: AudioBuffer; gain: GainNode }>();
  private voices: Voice[] = [];
  private master: GainNode;
  private bus: GainNode;
  private prepared: AudioBufferSourceNode | null = null;
  comparing = false;
  private dry: GainNode; // the untouched path, used at 1×
  private wet: GainNode; // through the pitch corrector, used at every other speed
  private shifter: Shifter | null = null;
  private shifting = false;
  private disposed = false;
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
    this.bus = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0;
    this.master.connect(this.dry).connect(limiter).connect(this.bus).connect(output(ctx));
    this.wet.connect(limiter);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() { this.listeners.forEach((f) => f()); }

  get ready() { return this.stems.size > 0; }
  /** True when there is something to hear right now, stems or not. */
  get audible() { return this.ready || !!this.original || !!this.prepared; }
  /** Which output is live: the MP3 element or the separate stems. */
  get output(): 'deck' | 'stems' { return this.onDeck || this.prepared ? 'deck' : 'stems'; }
  /** All stems at full level: the finished MP3 sounds the same. */
  get neutral() { return !this.mute.size && !this.solo.size && Object.values(this.volume).every((v) => v === 1); }

  failed=false;
  setOriginal(url: string | null) {
    if (this.original === url) return;
    this.failed=false;this.original = url;
    if (this.playing && !this.prepared && (this.onDeck || this.wantDeck())) this.route(this.position()); else this.emit();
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
    this.duration = this.prepared?.buffer?.duration ?? Math.max(...[...this.stems.values()].map((s) => s.buffer.duration));
    // an untouched mix that is already playing from the MP3 carries straight on
    if (this.playing && !this.prepared && !(this.onDeck && this.wantDeck())) this.route(this.position()); else this.emit();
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
    if (!this.voices.length && !this.prepared) return this.anchorPos;
    // the pitch corrector holds the sound back a moment: report what is being heard, not what was just scheduled
    const lag = this.shifting ? this.shifter!.latency : 0;
    return positionAt(this.anchorPos, this.ctx.currentTime - this.anchorTime - lag, this.rate, this.duration || Infinity, this.loop);
  }

  /** Schedule the incoming audio on the shared Web Audio clock. A decoded
   * full mix keeps running through the React handover and stem loading. */
  schedule(when:number, fade:number, mix?:AudioBuffer) {
    this.playing=true;
    if (fade>0) {
      this.bus.gain.setValueAtTime(0,when);
      this.bus.gain.linearRampToValueAtTime(1,when+fade);
    }
    if (!mix) { this.startVoices(0,when); return; }
    this.duration=mix.duration;
    this.anchorTime=when;
    const source=this.prepared=this.ctx.createBufferSource();
    source.buffer=mix;
    source.connect(this.bus);
    source.onended=()=>{
      if(this.prepared!==source)return;
      this.prepared=null;
      this.finish();
    };
    source.start(when);
  }

  get secondsLeft(){
    const end=this.onDeck && this.deck && Number.isFinite(this.deck.duration)
      ? this.deck.duration : this.prepared?.buffer?.duration ?? this.duration;
    return (end-this.position())/this.rate;
  }

  fadeOut(when:number, seconds:number) {
    const params=[this.bus.gain,deckGain?.gain];
    for (const p of params) {
      if (!p) continue;
      p.setValueAtTime(1,when);
      p.linearRampToValueAtTime(0,when+seconds);
    }
    return ()=>{
      for(const p of params)if(p){
        p.cancelScheduledValues(this.ctx.currentTime);
        p.setValueAtTime(1,this.ctx.currentTime);
      }
    };
  }

  private stopPrepared(){
    if(!this.prepared)return;
    this.prepared.onended=null;
    this.prepared.stop();
    this.prepared.disconnect();
    this.prepared=null;
  }

  /** May be called before anything has loaded: playback then begins as soon as it can. */
  play() {
    if (this.playing) return;
    if (this.duration && this.anchorPos >= this.duration - 0.05) this.anchorPos = this.loop?.a ?? 0;
    if('resume' in this.ctx && this.ctx.state==='suspended')void (this.ctx as AudioContext).resume().catch(()=>{});
    this.playing = true;
    this.route(this.anchorPos);
  }

  pause() {
    if (!this.playing) return;
    this.anchorPos = this.position();
    this.playing = false;
    this.stopPrepared();
    this.stopVoices();
    this.stopDeck();
    this.fade(this.wet, 0); // cut what the corrector still holds
    this.emit();
  }

  seekSerial=0;
  undoPosition:number|null=null;
  jump(sec:number){
    this.undoPosition=this.position();
    this.seek(sec);
  }
  seek(sec: number) {
    this.seekSerial++;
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
    if(this.prepared){
      const pos=this.position();
      this.rate=r;
      this.route(pos);
      return;
    }
    if (this.playing && this.onDeck && this.deck) this.deck.playbackRate = r;
    else if (this.playing && this.voices.length) {
      // all sources switch at the same scheduled instant, so they stay sample-locked
      const t = Math.max(this.anchorTime, this.ctx.currentTime + LEAD);
      this.anchorPos = positionAt(this.anchorPos, t - this.anchorTime, this.rate, this.duration, this.loop);
      this.anchorTime = t;
      this.voices.forEach((v) => {
        v.source.playbackRate.cancelScheduledValues(t);
        v.source.playbackRate.setValueAtTime(r, t);
      });
    }
    this.rate = r;
    if (this.playing && !this.onDeck) void this.correctPitch();
    this.emit();
  }

  private fade(gain: GainNode, to: number) {
    const now = this.ctx.currentTime, p = gain.gain;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(to, now + RAMP);
  }

  /** Puts the corrector in the path, tuned to the present speed, or takes it out again at 1×. */
  private async correctPitch() {
    if (this.rate === 1) return this.bypass();
    if (!this.shifter) {
      const shifter = await loadStretch(this.ctx);
      if (!shifter || this.disposed || this.rate === 1 || !this.playing || this.onDeck) return;
      this.shifter = shifter;
    }
    const { node } = this.shifter;
    void node.schedule({ output: this.ctx.currentTime + LEAD, active: true, semitones: correction(this.rate), tonalityHz: 8000, formantCompensation: true });
    if (!this.shifting) {
      this.shifting = true;
      this.master.connect(node);
      node.connect(this.wet);
      this.fade(this.dry, 0);
    }
    this.fade(this.wet, 1);
    this.emit();
  }

  private bypass() {
    if (!this.shifting) return;
    this.shifting = false;
    this.fade(this.dry, 1);
    this.fade(this.wet, 0);
    setTimeout(() => { if (!this.shifting) this.unplug(); }, 60);
  }

  private unplug() {
    const node = this.shifter?.node;
    if (!node) return;
    // the node is shared between songs: take out only this engine's own connections
    try { this.master.disconnect(node); node.disconnect(this.wet); } catch { /* already out */ }
  }

  compare(original:boolean) {
    if(this.comparing===original || this.disposed)return;
    const at=this.position();
    this.comparing=original;
    // Bypass mix decisions without ever modifying the saved faders.
    this.applyGains();
    if(this.playing && !this.prepared && this.wantDeck()!==this.onDeck)this.route(at);
    else this.emit();
  }

  setMix(volume: Record<string, number>, mute: ReadonlySet<string>, solo: ReadonlySet<string>) {
    const at = this.position();
    this.volume = volume;
    this.mute = mute;
    this.solo = solo;
    this.rendered = null; // it was a copy of the old mix
    this.applyGains();
    if (this.playing && (this.prepared ? !this.neutral : this.wantDeck() !== this.onDeck)) this.route(at); else this.emit();
  }

  private applyGains() {
    const now = this.ctx.currentTime;
    this.stems.forEach(({ gain }, name) => {
      const p = gain.gain;
      const current = p.value;
      p.cancelScheduledValues(now);
      p.setValueAtTime(current, now);
      p.linearRampToValueAtTime(this.comparing ? 1 : stemGain(name, this.volume, this.mute, this.solo), now + RAMP);
    });
  }

  dispose() {
    this.stopPrepared();
    this.bus.disconnect();
    this.stopVoices();
    this.stopDeck();
    if (this.deck && Engine.deckOwner === this) {
      this.deck.onloadedmetadata = this.deck.onended = this.deck.onpause = this.deck.ontimeupdate = null;
      Engine.deckOwner = null;
    }
    this.playing = false;
    this.onEnded = null;
    this.disposed = true;
    this.unplug();
    this.shifting = false;
    this.wet.disconnect();
    this.master.disconnect();
    this.stems.clear();
    this.listeners.clear();
  }

  private wantDeck(): boolean {
    if (!this.deck) return false;
    // a remembered custom mix waits for its stems rather than playing the parts you muted (unless nobody could hear them)
    if (!this.ready) return !!this.original && (this.neutral || this.hidden || this.original.startsWith('blob:'));
    // until the copy of a custom mix exists, the MP3 that is already playing is better than silence
    if (this.hidden) return !!(this.neutral ? this.original : this.rendered ?? (this.onDeck && this.original));
    return (this.neutral || this.comparing) && !this.loop && !!this.original;
  }

  /** Sends playback, from \`at\`, to whichever output fits the current state. */
  private route(at: number) {
    this.stopPrepared();
    this.anchorPos = at;
    if (this.wantDeck()) {
      this.stopVoices();
      this.bypass(); // the MP3 element keeps its own pitch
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
    deck.onloadedmetadata = () => {
      if (this.onDeck && !this.ready && Number.isFinite(deck.duration) && deck.duration > 0) {
        this.duration = deck.duration;
        this.emit();
      }
    };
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
    deck.preservesPitch = deck.webkitPreservesPitch = true; // pitch stays put at every speed, like the stems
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
        if(!this.ready){this.pause();this.failed=true;this.emit()}else this.route(at);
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

  private startVoices(offset: number, when = this.ctx.currentTime + LEAD) {
    this.stopVoices();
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
    if (this.shifting) this.fade(this.wet, 1);
    void this.correctPitch();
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
