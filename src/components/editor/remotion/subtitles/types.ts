import type { SubtitleStyleConfig, WordCue } from "@/types/edit-doc";

/**
 * Shared props contract implemented by all 6 Remotion subtitle style components.
 */
export interface SubtitleStyleProps {
  /** Current cue words (guaranteed max 4 words per line). */
  words: WordCue[];
  /** Current frame number (at fps = 30) used for exact word-timestamp highlighting. */
  frame: number;
  /** Subtitle typography, colour, casing, and position configuration from EditDoc. */
  style: SubtitleStyleConfig;
  /** When true, scales down cleanly for live style thumbnails in the left panel. */
  compact?: boolean;
}
