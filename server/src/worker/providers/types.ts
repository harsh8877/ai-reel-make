export interface TranscriptWord {
  word: string;
  start: number; // seconds
  end: number;   // seconds
}

export interface TranscriptSegment {
  id: number;
  start: number; // seconds
  end: number;   // seconds
  text: string;
}

export interface TranscriptResult {
  text: string;
  language?: string;
  durationSec: number;
  words: TranscriptWord[];
  segments: TranscriptSegment[];
}

export interface MomentCandidate {
  title: string;
  start: number;  // seconds
  end: number;    // seconds
  reason: string;
}

/**
 * Provider interface for word-level speech transcription (Whisper, Groq, Deepgram, etc.).
 */
export interface TranscriptionProvider {
  readonly name: string;
  transcribe(audioFilePath: string, signal?: AbortSignal): Promise<TranscriptResult>;
}

/**
 * Provider interface for LLM-based highlight / moment selection.
 */
export interface MomentSelectionProvider {
  readonly name: string;
  selectMoments(
    transcript: TranscriptResult,
    videoDurationSec: number,
    signal?: AbortSignal
  ): Promise<MomentCandidate[]>;
}
