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

    const isShortVideo = videoDurationSec < 95;
    const isSingleClipVideo = videoDurationSec <= 60;
    const minCount = isSingleClipVideo ? 1 : isShortVideo ? 1 : 3;
    const maxCount = isSingleClipVideo ? 1 : isShortVideo ? 3 : 5;
    const minDurationSec = isSingleClipVideo
      ? Math.max(2, Math.floor(videoDurationSec * 0.5))
      : isShortVideo
        ? 15
        : 25;

    const dynamicCandidateSchema = z
      .object({
        title: z.string().trim().min(3).max(90),
        start: z.number().nonnegative(),
        end: z.number().positive(),
        reason: z.string().trim().min(5).max(240),
      })
      .refine((m) => m.end > m.start, {
        message: "Moment end must be greater than start",
      })
      .refine((m) => m.end - m.start >= minDurationSec && m.end - m.start <= 68, {
        message: `Moment duration should be between ${minDurationSec} and 68 seconds`,
      });

    const dynamicResponseSchema = z.object({
      moments: z.array(dynamicCandidateSchema).min(minCount).max(maxCount),
    });

    // For very short clips with sparse/no speech, build a clean full-length reel directly
    if (isSingleClipVideo && formatted.trim().length < 12) {
      return [
        {
          title: "Full Reel Highlight",
          start: 0,
          end: Number(videoDurationSec.toFixed(2)),
          reason: "Short video converted directly into a 9:16 vertical reel.",
        },
      ];
    }

    const systemPrompt = isSingleClipVideo
      ? [
          "You are an expert short-form video editor.",
          `This is a short ${videoDurationSec.toFixed(1)}-second video.`,
          `Return strictly 1 moment spanning the clip (start: 0, end: ${videoDurationSec.toFixed(1)}) with a catchy title and a short reason.`,
          'Respond strictly with valid JSON matching: { "moments": [{ "title": string, "start": number, "end": number, "reason": string }] }.',
          "Do not include markdown code fences or extra commentary.",
        ].join(" ")
      : [
          "You are an expert short-form video editor.",
          `Select ${minCount} to ${maxCount} self-contained, high-retention vertical reel moments from the timestamped transcript.`,
          isShortVideo
            ? "Each moment should be 15 to 60 seconds long and start/end near complete sentences."
            : "Each moment MUST be between 30 and 60 seconds long and start/end near complete sentences.",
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

    const validated = dynamicResponseSchema.safeParse(json);
    if (validated.success) {
      return validated.data.moments;
    }

    // Safe fallback for short videos if the LLM slightly misses duration bounds
    if (isSingleClipVideo) {
      const loose = json as { moments?: Array<{ title?: string; reason?: string }> };
      const first = loose.moments?.[0];
      return [
        {
          title:
            typeof first?.title === "string" && first.title.trim().length >= 3
              ? first.title.trim().slice(0, 90)
              : "Full Reel Highlight",
          start: 0,
          end: Number(videoDurationSec.toFixed(2)),
          reason:
            typeof first?.reason === "string" && first.reason.trim().length >= 5
              ? first.reason.trim().slice(0, 240)
              : "Short clip formatted into a ready-to-edit 9:16 vertical reel.",
        },
      ];
    }

    throw validated.error;
  }
}
