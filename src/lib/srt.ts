import type { WordCue } from "@/types/edit-doc";

/**
 * Converts a frame number at a given fps into an SRT timestamp: HH:MM:SS,mmm
 */
export function framesToSrtTimestamp(frame: number, fps = 30): string {
  const safeFrame = Math.max(0, Math.floor(frame));
  const totalMs = Math.round((safeFrame / fps) * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const seconds = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

/**
 * Groups frame-timed WordCue items into valid SRT subtitle blocks (max 4 words per line).
 */
export function buildSrtFromWords(
  words: WordCue[],
  fps = 30,
  maxWordsPerLine = 4
): string {
  const cleanWords = words.filter((w) => w.text.trim().length > 0);
  if (cleanWords.length === 0) return "";

  const sorted = [...cleanWords].sort((a, b) => a.from - b.from);
  const blocks: string[] = [];

  for (let i = 0; i < sorted.length; i += maxWordsPerLine) {
    const chunk = sorted.slice(i, i + maxWordsPerLine);
    const first = chunk[0];
    const last = chunk[chunk.length - 1];
    if (!first || !last) continue;

    const index = Math.floor(i / maxWordsPerLine) + 1;
    const startTs = framesToSrtTimestamp(first.from, fps);
    const endTs = framesToSrtTimestamp(Math.max(last.to, first.from + 1), fps);
    const text = chunk.map((w) => w.text.trim()).join(" ");

    blocks.push(`${index}\n${startTs} --> ${endTs}\n${text}`);
  }

  return `${blocks.join("\n\n")}\n`;
}

/**
 * Triggers a client-side download of an .srt file.
 */
export function downloadSrtFile(fileName: string, content: string): void {
  const safeName = fileName.endsWith(".srt") ? fileName : `${fileName}.srt`;
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Converts a frame number at a given fps into a WebVTT timestamp: HH:MM:SS.mmm
 */
export function framesToVttTimestamp(frame: number, fps = 30): string {
  return framesToSrtTimestamp(frame, fps).replace(",", ".");
}

/**
 * Groups frame-timed WordCue items into valid WebVTT captions.
 */
export function buildVttFromWords(
  words: WordCue[],
  fps = 30,
  maxWordsPerLine = 4
): string {
  const cleanWords = words.filter((w) => w.text.trim().length > 0);
  if (cleanWords.length === 0) return "";

  const sorted = [...cleanWords].sort((a, b) => a.from - b.from);
  const blocks: string[] = [];

  for (let i = 0; i < sorted.length; i += maxWordsPerLine) {
    const chunk = sorted.slice(i, i + maxWordsPerLine);
    const first = chunk[0];
    const last = chunk[chunk.length - 1];
    if (!first || !last) continue;

    const startTs = framesToVttTimestamp(first.from, fps);
    const endTs = framesToVttTimestamp(Math.max(last.to, first.from + 1), fps);
    const text = chunk.map((w) => w.text.trim()).join(" ");

    blocks.push(`${startTs} --> ${endTs}\n${text}`);
  }

  return `WEBVTT\n\n${blocks.join("\n\n")}\n`;
}

export function downloadVttFile(fileName: string, content: string): void {
  const safeName = fileName.endsWith(".vtt") ? fileName : `${fileName}.vtt`;
  const blob = new Blob([content], { type: "text/vtt;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
