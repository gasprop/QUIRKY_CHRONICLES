import type { Engine } from '../audio/engine';
import type { LyricCue } from './types';

/** What the player is holding, for decorations elsewhere that want to move with it. Read every frame, so not React state. */
export const nowPlaying: { current: { slug: string; engine: Engine; peaks: number[] | null; cues: LyricCue[]; progress: number } | null } = { current: null };
