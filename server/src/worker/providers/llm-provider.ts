import { z } from "zod";
import { env } from "../../config/env.js";
import type {
  MomentCandidate,
  MomentSelectionProvider,
  TranscriptResult,
} from "./types.js";

/**
 * Strict Zod schema for LLM moment selection output.
 * Requires 3 to 5 self-contained moments, each 30 to 60 seconds.
 */
export const momentCandidateSchema = z
  .object({
    title: z.string().trim().min(3).max(90),
    start: z.number().nonnegative(),
    end: z.number().positive(),
    reason: z.string().trim().min(5).max(240),
  })
  .refine((m) => m.end > m.start, {
    message: "Moment end must be greater than start",
  })
  .refine((m) => m.end - m.start >= 25 && m.end - m.start <= 68, {
    // Allow tiny slack before sentence-boundary snapping enforces tight bounds
    message: "Moment duration should be approximately 30 to 60 seconds",
  });

export const momentsResponseSchema = z.object({
  moments: z.array(momentCandidateSchema).min(3).max(5),
});

function formatTimestampedTranscript(transcript: TranscriptResult): string {
  if (transcript.segments.length > 0) {
    return transcript.segments
      .map((s) => `[${s.start.toFixed(1)}s - ${s.end.toFixed(1)}s] ${s.text}`)
      .join("\n");
  }
  return transcript.words
    .map((w) => `[${w.start.toFixed(1)}s] ${w.word}`)
    .join(" ");
}

/**
 * OpenAI-compatible Chat Completions JSON-mode moment selector.
 */
export class OpenAICompatibleMomentProvider implements MomentSelectionProvider {
  readonly name = "openai-compatible-llm";

  async selectMoments(
    transcript: TranscriptResult,
    videoDurationSec: number,
    signal?: AbortSignal
  ): Promise<MomentCandidate[]> {
    if (!env.LLM_API_KEY) {
      throw new Error("LLM_API_KEY is required when AI_PROVIDER_MODE=live");
    }

    const endpoint = `${env.LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`;
    const formatted = formatTimestampedTranscript(transcript).slice(0, 32_000);

    const systemPrompt = [
      "You are an expert short-form video editor.",
      "Select 3 to 5 self-contained, high-retention vertical reel moments from the timestamped transcript.",
      "Each moment MUST be between 30 and 60 seconds long and start/end near complete sentences.",
      'Respond strictly with valid JSON matching: { "moments": [{ "title": string, "start": number, "end": number, "reason": string }] }.',
      "Do not include markdown code fences or extra commentary.",
    ].join(" ");

    const userPrompt = [
      `Total video duration: ${videoDurationSec.toFixed(1)} seconds.`,
      "Timestamped transcript:",
      formatted,
    ].join("\n\n");

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `LLM moment selection failed (${response.status}): ${errorText.slice(0, 400)}`
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const rawContent = payload.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error("LLM returned an empty response body");
    }

    let json: unknown;
    try {
      json = JSON.parse(rawContent);
    } catch {
      throw new Error("LLM response was not valid JSON");
    }

    const validated = momentsResponseSchema.parse(json);
    return validated.moments;
  }
}
