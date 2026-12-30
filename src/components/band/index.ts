/** The band: who plays what, and the shared timekeeping that feeds each member its moment of music. */
import type { LyricCue } from '../../lib/types';
import { bass } from './bass';
import { drums } from './drums';
import { CALM, drawFace, type Face } from './face';
import { guitar } from './guitar';
import type { Member, Music } from './kit';
import { other } from './other';
import { piano } from './piano';
import { vocals } from './vocals';

export const MEMBERS: Record<string, Member> = { vocals, drums, bass, guitar, piano, other };
export const memberSvg = (stem: string) => `<svg viewBox="0 0 200 240" overflow="visible" aria-hidden="true">${(MEMBERS[stem] ?? other).draw()}</svg>`;

/** How loud one stem is at `at` seconds, 0 … 1 against its own loud moments. */
const loudest = new WeakMap<AudioBuffer, number>();
export function loudness(buffer: AudioBuffer, at: number): number {
  const data = buffer.getChannelData(0);
  const rms = (from: number) => {
    let sum = 0, count = 0;
    for (let i = Math.max(0, from); i < Math.min(data.length, from + 1024); i++) { sum += data[i] * data[i]; count++; }
    return count ? Math.sqrt(sum / count) : 0;
  };
  let top = loudest.get(buffer);
  if (top == null) {
    top = 0.01;
    for (let i = 0; i < 300; i++) top = Math.max(top, rms(Math.floor((i / 300) * data.length)));
    loudest.set(buffer, top);
  }
  return Math.min(1, rms(Math.floor(at * buffer.sampleRate)) / top);
}

export interface Moment { now: number; at: number; playing: boolean; off: boolean; poked: boolean; still: boolean; loud: number; word: LyricCue | null }

export class Performer {
  private member: Member;
  private face: Face = { ...CALM };
  private level = 0; private usual = 0; private energy = 0; private hit = 0; private hits = 0; private lastHit = 0;
  private hand: [number, number] = [0, 0];
  private blinkAt = 0; private drawn = '';
  private slot: SVGGElement;
  private parts = new Map<string, SVGElement>();

  constructor(private stem: string, private el: HTMLElement) {
    this.member = MEMBERS[stem] ?? other;
    this.slot = el.querySelector('.face')!;
    el.querySelectorAll<SVGElement>('[data-part]').forEach((p) => this.parts.set(p.dataset.part!, p));
  }

  update(o: Moment) {
    const loud = o.playing && !o.off ? o.loud : 0;
    this.level = Math.max(loud, this.level * 0.85);
    this.energy += (loud - this.energy) * 0.035;
    // a fresh note: clearly louder than a moment ago
    if (loud - this.usual > 0.13 && loud > 0.2 && o.now - this.lastHit > 180) {
      this.lastHit = o.now; this.hit = 1; this.hits++;
      this.hand[this.hits % 2] = 1;
    }
    this.usual += (loud - this.usual) * 0.22;
    this.hit *= 0.87; this.hand[0] *= 0.82; this.hand[1] *= 0.82;

    const music: Music = {
      now: o.now, at: o.at, playing: o.playing && !o.off, off: o.off, level: this.level, energy: this.energy,
      hit: this.hit, hits: this.hits, hand: this.hand, word: o.playing && !o.off ? o.word : null,
    };
    let want: Face = { ...CALM, ...this.member.face(music) };
    if (o.off) want = { ...CALM, lid: 1, smile: 0.15 };
    if (o.poked) want = { ...want, lid: 0, brow: 0.9, gazeX: 0, gazeY: 0, smile: 0.7 };
    // glide towards it; the mouth is quicker than the rest so it keeps up with the words
    for (const key of Object.keys(want) as (keyof Face)[]) {
      const quick = key === 'open' || key === 'wide' || key === 'round';
      this.face[key] += (want[key] - this.face[key]) * (o.still ? 1 : quick ? 0.5 : 0.16);
    }
    if (!music.word) this.face.open = 0; // no word, no open mouth
    if (o.now > this.blinkAt + 140) this.blinkAt = o.now + 2600 + Math.random() * 3200;
    const shown: Face = { ...this.face, lid: o.now > this.blinkAt ? 1 : this.face.lid };
    const key = Object.values(shown).map((v) => Math.round(v * 24)).join();
    if (key !== this.drawn) {
      this.drawn = key;
      this.slot.innerHTML = drawFace(shown, this.member.layout, `face-${this.stem}`);
      this.slot.dataset.mouth = shown.open >= 0.07 ? 'open' : 'closed';
    }

    if (o.still) return;
    this.member.move(music, (name, value, attribute = 'transform') => {
      const part = this.parts.get(name);
      if (part && part.getAttribute(attribute) !== value) part.setAttribute(attribute, value);
    });
    this.el.style.setProperty('--nod', (music.playing ? this.hit * Math.min(1, this.energy * 2.5) : 0).toFixed(3));
    this.el.style.setProperty('--sway', (music.playing ? Math.sin(o.now / 620) * Math.min(1, this.energy * 2) : 0).toFixed(3));
  }
}
