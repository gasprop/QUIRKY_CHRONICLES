/** How one player acts: listens to their own stem, keeps time, blinks, looks about and pulls faces. */
import { CHARACTERS } from './characters';
import { drawFace, pick, type Face, type Mood } from './faces';

export interface Heard { level: number; bright: number }

/** How loud one stem is at `at` seconds (0…1, against its own loudest moments) and how hissy the sound is. */
const loudest = new WeakMap<AudioBuffer, number>();
export function listen(buffer: AudioBuffer, at: number): Heard {
  const data = buffer.getChannelData(0);
  const window = (from: number) => {
    let sum = 0, n = 0, crossings = 0, last = 0;
    for (let i = Math.max(0, from); i < Math.min(data.length, from + 1024); i++) {
      const v = data[i];
      sum += v * v; n++;
      if ((v < 0) !== (last < 0)) crossings++;
      last = v;
    }
    return { rms: n ? Math.sqrt(sum / n) : 0, bright: n ? crossings / n : 0 };
  };
  let top = loudest.get(buffer);
  if (top == null) {
    top = 0.01;
    for (let i = 0; i < 300; i++) top = Math.max(top, window(Math.floor((i / 300) * data.length)).rms);
    loudest.set(buffer, top);
  }
  const { rms, bright } = window(Math.floor(at * buffer.sampleRate));
  return { level: Math.min(1, rms / top), bright };
}

export interface Now { time: number; playing: boolean; off: boolean; poked: boolean; still: boolean; look: { x: number; y: number } }

export class Player {
  private level = 0; private usual = 0; private energy = 0; private beat = 0; private side = 1; private lean = 0;
  private hits = [0, 0]; private hand = 0; private lastBeat = 0;
  private face: Face = pick('idle'); private mood: Mood = 'idle'; private changeAt = 0; private blinkAt = 0; private drawn = '';
  private slot: SVGGElement;
  constructor(private stem: string, private el: HTMLElement) { this.slot = el.querySelector('.face')!; }

  update(heard: Heard, now: Now) {
    const { time, playing, off } = now;
    const loud = playing && !off ? heard.level : 0;
    this.level = Math.max(loud, this.level * 0.82);
    this.energy += (loud - this.energy) * 0.04;
    // a beat: clearly louder than a moment ago
    if (loud - this.usual > 0.14 && loud > 0.22 && time - this.lastBeat > 170) {
      this.lastBeat = time; this.beat = 1; this.side *= -1;
      this.hand ^= 1; this.hits[this.hand] = 1;
    }
    this.usual += (loud - this.usual) * 0.22;
    this.beat *= 0.86; this.hits[0] *= 0.8; this.hits[1] *= 0.8;
    this.lean += ((playing && !off ? this.side * Math.min(1, this.energy * 2) : 0) - this.lean) * 0.14;

    const mood: Mood = now.poked ? 'poked' : off ? 'off' : !playing ? 'idle'
      : this.energy < 0.08 ? 'rest' : this.energy < 0.25 ? 'mellow' : this.energy < 0.45 ? 'groove' : this.energy < 0.65 ? 'hype' : 'peak';
    // a new face when the mood turns, on the beat, and now and then by itself
    const onBeat = this.beat === 0.86 && time > this.changeAt;
    if (mood !== this.mood || onBeat || time > this.changeAt + (playing ? 1400 : 2600)) {
      this.mood = mood;
      this.face = pick(mood);
      this.changeAt = time + 420 + Math.random() * 900;
    }
    if (time > this.blinkAt + 130) this.blinkAt = time + 1600 + Math.random() * 3200;
    const blinking = time > this.blinkAt && this.face.eyes !== 'happy' && this.face.eyes !== 'squeeze';

    let { mouth } = this.face, open = Math.round(Math.min(1, this.level * 1.3) * 5) / 5;
    // the singer's mouth takes the shape of the sound
    if (this.stem === 'vocals' && loud > 0.1) mouth = heard.bright > 0.14 ? 'ee' : heard.bright < 0.035 ? 'oo' : loud > 0.6 ? 'ah' : loud > 0.35 ? 'laugh' : 'oh';
    else open = Math.round(Math.min(1, 0.45 + this.level * 0.6) * 5) / 5;

    const look = { x: Math.round(now.look.x * 3) / 3, y: Math.round(now.look.y * 3) / 3 };
    const face: Face = { ...this.face, mouth, eyes: blinking ? 'shut' : this.face.eyes };
    const key = `${face.eyes}${face.brows}${face.mouth}${face.extra}${open}${look.x}${look.y}`;
    if (key !== this.drawn) {
      this.drawn = key;
      this.slot.innerHTML = drawFace(face, (CHARACTERS[this.stem] ?? CHARACTERS.other).face, look, open);
    }
    const s = this.el.style;
    s.setProperty('--l', now.still ? '0' : this.level.toFixed(3));
    s.setProperty('--b', now.still ? '0' : this.beat.toFixed(3));
    s.setProperty('--s', now.still ? '0' : this.lean.toFixed(3));
    s.setProperty('--hl', now.still ? '0' : this.hits[0].toFixed(3));
    s.setProperty('--hr', now.still ? '0' : this.hits[1].toFixed(3));
  }
}
