import { interpolate } from "remotion";
import type { WordCue } from "@/types/edit-doc";

export const MAX_WORDS_PER_LINE = 4;

/**
 * Splits a word cue list into lines with at most 4 words per line.
 */
export function chunkWordsIntoLines(
  words: WordCue[],
  maxPerLine = MAX_WORDS_PER_LINE
): WordCue[][] {
  const lines: WordCue[][] = [];
  for (let i = 0; i < words.length; i += maxPerLine) {
    lines.push(words.slice(i, i + maxPerLine));
  }
  return lines;
}

/**
 * Returns the active line (up to 4 words) for the current frame.
 */
export function getActiveWordLine(
  words: WordCue[],
  frame: number,
  maxPerLine = MAX_WORDS_PER_LINE
): WordCue[] {
  if (words.length === 0) return [];
  const activeIdx = words.findIndex((w) => frame >= w.from && frame <= w.to);
  const fallbackIdx = words.reduce((acc, w, idx) => (w.from <= frame ? idx : acc), 0);
  const targetIdx = activeIdx >= 0 ? activeIdx : Math.max(0, fallbackIdx);
  const lineIndex = Math.floor(targetIdx / maxPerLine);
  const start = lineIndex * maxPerLine;
  return words.slice(start, start + maxPerLine);
}

/**
 * Checks whether a word cue is active at the current frame.
 */
export function isWordActive(word: WordCue, frame: number): boolean {
  return frame >= word.from && frame <= word.to;
}

/**
 * Checks whether a word cue has already started at or before the current frame.
 */
export function isWordRevealed(word: WordCue, frame: number): boolean {
  return frame >= word.from;
}

/**
 * Smooth pop scale driven by frame delta when a word becomes active.
 * Safe to use outside Remotion context (e.g. inside live panel thumbnails).
 */
export function getWordPopScale(word: WordCue, frame: number, compact = false): number {
  if (compact) return isWordActive(word, frame) ? 1.06 : 1;
  if (!isWordActive(word, frame)) return 1;
  const elapsed = Math.min(1, Math.max(0, (frame - word.from) / 4));
  return interpolate(elapsed, [0, 1], [0.92, 1.08]);
}

/**
 * Picks crisp readable dark or light foreground colour for a hex background.
 */
export function getContrastText(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#0B0B0F";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#0B0B0F" : "#FFFFFF";
}

/**
 * Resolves word label with optional uppercase transform.
 */
export function formatWordLabel(text: string, uppercase: boolean): string {
  return uppercase ? text.toUpperCase() : text;
}
