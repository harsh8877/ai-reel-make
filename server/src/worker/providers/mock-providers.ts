import type {
  MomentCandidate,
  MomentSelectionProvider,
  TranscriptionProvider,
  TranscriptResult,
  TranscriptWord,
} from "./types.js";

const SAMPLE_SENTENCES = [
  "Most creators lose viewers before the very first breath because they open with a slow greeting.",
  "Start directly with the sharpest tension or claim, then earn the context right after.",
  "Every cut on your timeline needs a clear reason or it quietly steals momentum from the speaker.",
  "Keep the speaker centered on the upper third so vertical captions never compete with expressions.",
  "Record once with full clarity and repurpose the best standalone insights across every vertical feed.",
];

export class MockTranscriptionProvider implements TranscriptionProvider {
  readonly name = "mock-whisper";

  async transcribe(): Promise<TranscriptResult> {
    const words: TranscriptWord[] = [];
    const segments = [];
    let cursor = 0;

    for (let sIdx = 0; sIdx < SAMPLE_SENTENCES.length * 4; sIdx++) {
      const text = SAMPLE_SENTENCES[sIdx % SAMPLE_SENTENCES.length]!;
      const segStart = cursor;
      const tokens = text.split(/\s+/);

      for (const token of tokens) {
        const dur = 0.42;
        words.push({
          word: token,
          start: Number(cursor.toFixed(2)),
          end: Number((cursor + dur).toFixed(2)),
        });
        cursor += dur + 0.06;
      }

      segments.push({
        id: sIdx,
        start: Number(segStart.toFixed(2)),
        end: Number(cursor.toFixed(2)),
        text,
      });
      cursor += 0.4;
    }

    return {
      text: segments.map((s) => s.text).join(" "),
      language: "en",
      durationSec: Number(cursor.toFixed(2)),
      words,
      segments,
    };
  }
}

export class MockMomentProvider implements MomentSelectionProvider {
  readonly name = "mock-llm";

  async selectMoments(
    _transcript: TranscriptResult,
    videoDurationSec: number
  ): Promise<MomentCandidate[]> {
    const safeTotal = Math.max(40, videoDurationSec);
    const clipLen = Math.min(45, Math.max(30, Math.floor(safeTotal / 3)));

    const starts = [
      0,
      Math.min(Math.floor(safeTotal * 0.32), Math.max(0, safeTotal - clipLen)),
      Math.min(Math.floor(safeTotal * 0.64), Math.max(0, safeTotal - clipLen)),
    ];

    const labels = [
      { title: "Opening Hook", reason: "High-clarity contrarian opening suited for vertical retention." },
      { title: "Core Editing Principle", reason: "Self-contained takeaway with tight pacing and strong phrasing." },
      { title: "Framing & Distribution Tip", reason: "Practical advice viewers tend to save and rewatch." },
    ];

    return starts.map((start, idx) => ({
      title: labels[idx]!.title,
      start,
      end: Math.min(safeTotal, start + clipLen),
      reason: labels[idx]!.reason,
    }));
  }
}
