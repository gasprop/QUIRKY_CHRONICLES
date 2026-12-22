import type { Engine } from '../audio/engine';

/** What the player is holding, for decorations elsewhere that want to move with it. Read every frame, so not React state. */
export const nowPlaying: { current: { engine: Engine; peaks: number[] | null } | null } = { current: null };
