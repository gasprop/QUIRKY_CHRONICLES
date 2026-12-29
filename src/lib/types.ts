export interface SongPaths {
  stems: Record<string, string>;
  video: string | null;
  mp3?: string | null;
  wav?: string | null;
  srt?: string | null;
  lyrics?: string | null;
  peaks?: string | null;
  checkpoints?: string | null;
  /** clean words, and clean words with hold information; `lyrics` stays the stretched edit format */
  lyricsPure?: string | null;
  lyricsPractice?: string | null;
  srtPure?: string | null;
  lyricsLines?: string | null;
}
export interface Song {
  slug: string;
  title: string;
  artist: string;
  year?: number;
  album?: string;
  note?: string;
  durationMs: number;
  hasVideo: boolean;
  stems: string[];
  paths: SongPaths;
  /**
   * How far the separation got: `yes` = all six stems are separate, `partial` = the full mix
   * plays but the stems are still being made. Older entries predate the field and count as `yes`.
   */
  stem?: 'yes' | 'partial';
  /** Which model made the stems — shown in the Downloads tab, not used for playback. */
  stemEngine?: string;
  /** When this one song changed. The cache key for its audio is built from it (see songVersion). */
  updatedAt?: string;
}
export interface Catalog {
  version: number;
  updatedAt: string;
  songs: Song[];
}
export interface LyricCue {
  i: number; startMs: number; endMs: number; text: string;
  isHeld?: boolean; holdLabel?: string | null; timestamp?: string;
  /** which stanza and which line of the song this word belongs to (pure and practice files) */
  section?: string; sectionIndex?: number; globalLineIndex?: number;
}
export interface Peaks { bars: number; durationMs: number; peaks: number[] }
export interface Checkpoint { label: string; timeMs: number }
