import {connectOutput} from './output';
/** The single shared AudioContext for the whole app, unlocked on the first user gesture (iOS Safari). */
let ctx: AudioContext | null = null;

export function audioContext(): AudioContext {
  if (!ctx) {
    const AC: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = new AC(); }
  }
  return ctx;
}

/** One <audio> element for the whole app, so phones keep allowing it to start the next song by itself. */
let deck: HTMLAudioElement | null = null;
export function audioDeck(): HTMLAudioElement {
  if (!deck) {
    deck = document.createElement('audio');
    deck.crossOrigin = 'anonymous';
    deck.preload = 'auto';connectOutput(audioContext(),deck);
  }
  return deck;
}

export function unlockAudio() {
  const c = audioContext();
  const d = audioDeck();
  if (!d.src) d.load(); // iOS remembers that this element was touched by a tap
  // iOS 17+: play even when the ring/silent switch is on silent
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) nav.audioSession.type = 'playback';
  if (c.state !== 'running') {
    void c.resume().catch(() => {});
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, c.sampleRate);
    s.connect(c.destination);
    s.start();
  }
}

export function installUnlock() {
  const events = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'] as const;
  const handler = () => {
    unlockAudio();
    if (ctx?.state === 'running') events.forEach((e) => removeEventListener(e, handler, true));
  };
  events.forEach((e) => addEventListener(e, handler, true));
}
