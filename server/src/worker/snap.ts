import type { MomentCandidate, TranscriptResult } from "./providers/types.js";

const SENTENCE_END_RE = /[.!?]["')\]]*$/;

/**
 * Extracts sentence boundary timestamps (starts and ends) from word-level punctuation
 * with fallback to transcript segment boundaries.
 */
function getSentenceBoundaries(transcript: TranscriptResult): {
  starts: number[];
  ends: number[];
} {
  const starts: number[] = [];
  const ends: number[] = [];

  if (transcript.words.length > 0) {
    starts.push(transcript.words[0]!.start);
    for (let i = 0; i < transcript.words.length; i++) {
      const current = transcript.words[i]!;
      if (SENTENCE_END_RE.test(current.word)) {
        ends.push(current.end);
        const next = transcript.words[i + 1];
        if (next) starts.push(next.start);
      }
    }
    ends.push(transcript.words[transcript.words.length - 1]!.end);
    return { starts, ends };
  }

  for (const seg of transcript.segments) {
    starts.push(seg.start);
    ends.push(seg.end);
  }
  return { starts, ends };
}

function findNearest(target: number, candidates: number[], maxDeltaSec = 8): number {
  if (candidates.length === 0) return target;
  let best = candidates[0]!;
  let bestDist = Math.abs(best - target);

  for (const candidate of candidates) {
    const dist = Math.abs(candidate - target);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }

  return bestDist <= maxDeltaSec ? best : target;
}

/**
 * Snaps each LLM-proposed moment to the nearest sentence start/end boundary
 * while clamping to `[0, videoDurationSec]` and keeping valid 30–60s bounds where possible.
 */
export function snapMomentsToSentences(
  moments: MomentCandidate[],
  transcript: TranscriptResult,
  videoDurationSec: number
): MomentCandidate[] {
  const { starts, ends } = getSentenceBoundaries(transcript);

  const snapped = moments.map((moment) => {
    let start = findNearest(moment.start, starts);
    let end = findNearest(moment.end, ends);

    start = Math.max(0, Math.min(start, Math.max(0, videoDurationSec - 2)));
    end = Math.min(videoDurationSec, Math.max(start + Math.min(10, videoDurationSec), end));

    // Gently enforce max 60s target if snapping pushed it slightly over
    if (end - start > 60) {
      const targetEnd = start + 60;
      const shorterEnds = ends.filter((t) => t >= start + 30 && t <= targetEnd);
      end = shorterEnds.length > 0 ? shorterEnds[shorterEnds.length - 1]! : targetEnd;
    }

    return {
      ...moment,
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
    };
  });

  return snapped
    .filter((m) => m.end > m.start + 2)
    .sort((a, b) => a.start - b.start);
}
