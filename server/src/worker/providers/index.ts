import { env } from "../../config/env.js";
import type { MomentSelectionProvider, TranscriptionProvider } from "./types.js";
import { WhisperTranscriptionProvider } from "./whisper-provider.js";
import { OpenAICompatibleMomentProvider } from "./llm-provider.js";
import { MockMomentProvider, MockTranscriptionProvider } from "./mock-providers.js";

export interface AIProviders {
  transcription: TranscriptionProvider;
  momentSelection: MomentSelectionProvider;
}

/**
 * Resolves AI provider implementations from environment configuration.
 * Swap or add providers without modifying the worker pipeline.
 */
export function createAIProviders(): AIProviders {
  if (env.AI_PROVIDER_MODE === "mock") {
    return {
      transcription: new MockTranscriptionProvider(),
      momentSelection: new MockMomentProvider(),
    };
  }

  return {
    transcription: new WhisperTranscriptionProvider(),
    momentSelection: new OpenAICompatibleMomentProvider(),
  };
}

export type {
  MomentCandidate,
  MomentSelectionProvider,
  TranscriptionProvider,
  TranscriptResult,
  TranscriptSegment,
  TranscriptWord,
} from "./types.js";
