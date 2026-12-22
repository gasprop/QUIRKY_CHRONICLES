/** The single shared AudioContext for the whole app, unlocked on the first user gesture (iOS Safari). */
let ctx: AudioContext | null = null;

export function audioContext(): AudioContext {
  if (!ctx) {
    const AC: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    try { ctx = new AC({ sampleRate: 44100, latencyHint: 'interactive' }); } catch { ctx = new AC(); }
  }
  return ctx;
}

export function unlockAudio() {
  const c = audioContext();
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
