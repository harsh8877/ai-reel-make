import type { EditDoc, WordCue } from "../types/edit-doc.js";

export type DetectedCutKind = "pause" | "filler";

export interface DetectedCut {
  id: string;
  kind: DetectedCutKind;
  label: string;
  detail: string;
  from: number; // integer frame
  to: number;   // integer frame
  durationSec: number;
  wordIndices: number[];
}

export interface DetectCutsOptions {
  minPauseSec: number;
  padFrames: number;
  includePauses: boolean;
  includeFillers: boolean;
  customFillers?: string[];
}

const DEFAULT_SINGLE_FILLERS = new Set([
  "um",
  "umm",
  "uh",
  "uhh",
  "er",
  "erm",
  "ah",
  "ahh",
  "hmm",
  "hm",
  "like",
  "basically",
  "literally",
  "actually",
  "matlab",
  "yaani",
  "yani",
  "achha",
  "toh",
]);

const DEFAULT_PHRASE_FILLERS = [
  ["you", "know"],
  ["i", "mean"],
  ["kind", "of"],
  ["sort", "of"],
] as const;

function normalizeWord(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[^a-z0-9\u0900-\u097F\u0A80-\u0AFF]+|[^a-z0-9\u0900-\u097F\u0A80-\u0AFF]+$/gi, "")
    .trim();
}

/**
 * Deterministically detects long pauses and filler words directly from EditDoc word timestamps.
 * Zero mock data — operates strictly on real Whisper/EditDoc frame timestamps.
 */
export function detectPausesAndFillers(
  doc: EditDoc,
  options: DetectCutsOptions
): {
  suggestions: DetectedCut[];
  stats: {
    pauseCount: number;
    fillerCount: number;
    totalSavedFrames: number;
    totalSavedSec: number;
  };
} {
  const fps = doc.fps || 30;
  const words: WordCue[] = [...doc.words].sort((a, b) => a.from - b.from);
  const suggestions: DetectedCut[] = [];

  if (words.length === 0) {
    return {
      suggestions: [],
      stats: { pauseCount: 0, fillerCount: 0, totalSavedFrames: 0, totalSavedSec: 0 },
    };
  }

  const minPauseFrames = Math.max(4, Math.round(options.minPauseSec * fps));
  const pad = Math.max(0, Math.round(options.padFrames));

  const customSet = new Set(
    (options.customFillers ?? []).map((f) => normalizeWord(f)).filter(Boolean)
  );

  // 1. Long pauses between consecutive words
  if (options.includePauses) {
    for (let i = 0; i < words.length - 1; i++) {
      const current = words[i]!;
      const next = words[i + 1]!;
      const gapFrames = next.from - current.to;

      if (gapFrames >= minPauseFrames) {
        const cutFrom = current.to + pad;
        const cutTo = next.from - pad;
        if (cutTo - cutFrom >= 4) {
          const durationSec = Number(((cutTo - cutFrom) / fps).toFixed(2));
          suggestions.push({
            id: `pause-${i}-${cutFrom}-${cutTo}`,
            kind: "pause",
            label: `Long pause (${durationSec.toFixed(1)}s)`,
            detail: `Silence between "${current.text}" and "${next.text}"`,
            from: cutFrom,
            to: cutTo,
            durationSec,
            wordIndices: [],
          });
        }
      }
    }
  }

  // 2. Single-word & multi-word fillers
  if (options.includeFillers) {
    const consumedIndices = new Set<number>();

    // Check 2-word filler phrases first
    for (let i = 0; i < words.length - 1; i++) {
      const a = normalizeWord(words[i]!.text);
      const b = normalizeWord(words[i + 1]!.text);

      const matchedPhrase = DEFAULT_PHRASE_FILLERS.find(([p1, p2]) => p1 === a && p2 === b);
      if (matchedPhrase) {
        const from = words[i]!.from;
        const to = words[i + 1]!.to;
        if (to > from) {
          const durationSec = Number(((to - from) / fps).toFixed(2));
          suggestions.push({
            id: `filler-phrase-${i}-${from}`,
            kind: "filler",
            label: `Filler: "${matchedPhrase.join(" ")}"`,
            detail: `Frames ${from}–${to} (${durationSec.toFixed(2)}s)`,
            from,
            to,
            durationSec,
            wordIndices: [i, i + 1],
          });
          consumedIndices.add(i);
          consumedIndices.add(i + 1);
        }
      }
    }

    // Check single-word fillers
    for (let i = 0; i < words.length; i++) {
      if (consumedIndices.has(i)) continue;
      const word = words[i]!;
      const norm = normalizeWord(word.text);
      if (!norm) continue;

      if (DEFAULT_SINGLE_FILLERS.has(norm) || customSet.has(norm)) {
        const from = word.from;
        const to = Math.max(from + 2, word.to);
        const durationSec = Number(((to - from) / fps).toFixed(2));
        suggestions.push({
          id: `filler-${i}-${from}`,
          kind: "filler",
          label: `Filler: "${word.text}"`,
          detail: `Frames ${from}–${to} (${durationSec.toFixed(2)}s)`,
          from,
          to,
          durationSec,
          wordIndices: [i],
        });
      }
    }
  }

  suggestions.sort((a, b) => a.from - b.from);

  const pauseCount = suggestions.filter((s) => s.kind === "pause").length;
  const fillerCount = suggestions.filter((s) => s.kind === "filler").length;
  const totalSavedFrames = suggestions.reduce((sum, s) => sum + (s.to - s.from), 0);

  return {
    suggestions,
    stats: {
      pauseCount,
      fillerCount,
      totalSavedFrames,
      totalSavedSec: Number((totalSavedFrames / fps).toFixed(2)),
    },
  };
}
