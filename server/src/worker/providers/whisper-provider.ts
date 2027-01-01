import fs from "node:fs/promises";
import path from "node:path";
import { UnrecoverableError } from "bullmq";
import { z } from "zod";
import { env } from "../../config/env.js";
import type { TranscriptionProvider, TranscriptResult } from "./types.js";

/**
 * Validates the official OpenAI / Groq Whisper `verbose_json` response schema
 * when `timestamp_granularities[]=word` and `timestamp_granularities[]=segment` are passed.
 */
const whisperVerboseJsonSchema = z.object({
  text: z.string(),
  language: z.string().optional(),
  duration: z.number().nonnegative().optional(),
  words: z
    .array(
      z.object({
        word: z.string(),
        start: z.number().nonnegative(),
        end: z.number().nonnegative(),
      })
    )
    .default([]),
  segments: z
    .array(
      z.object({
        id: z.number().optional(),
        start: z.number().nonnegative(),
        end: z.number().nonnegative(),
        text: z.string(),
      })
    )
    .default([]),
});

/**
 * OpenAI & Groq Whisper-compatible transcription provider.
 * Uses `POST {baseUrl}/audio/transcriptions` with:
 * - `response_format=verbose_json`
 * - `timestamp_granularities[]=word`
 * - `timestamp_granularities[]=segment`
 */
export class WhisperTranscriptionProvider implements TranscriptionProvider {
  readonly name = "whisper-compatible";

  async transcribe(audioFilePath: string, signal?: AbortSignal): Promise<TranscriptResult> {
    if (!env.WHISPER_API_KEY) {
      throw new Error(
        "WHISPER_API_KEY is required when AI_PROVIDER_MODE=live"
      );
    }

    const buffer = await fs.readFile(audioFilePath);
    const fileName = path.basename(audioFilePath);
    const mimeType = fileName.endsWith(".wav") ? "audio/wav" : "audio/mpeg";

    const form = new FormData();
    form.append("file", new Blob([buffer], { type: mimeType }), fileName);
    form.append("model", env.WHISPER_MODEL);
    form.append("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "word");
    form.append("timestamp_granularities[]", "segment");

    const endpoint = `${env.WHISPER_BASE_URL.replace(/\/+$/, "")}/audio/transcriptions`;
    const timeoutSignal = AbortSignal.timeout(120_000);
    const combinedSignal = signal
      ? AbortSignal.any([signal, timeoutSignal])
      : timeoutSignal;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.WHISPER_API_KEY}`,
      },
      body: form,
      signal: combinedSignal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      const message = `Whisper transcription failed (${response.status}): ${errorText.slice(0, 400)}`;
      if (response.status === 429) {
        const retryAfterSec = Number(response.headers.get("retry-after"));
        const isHourlyLimit =
          errorText.includes("rate_limit_exceeded") ||
          errorText.includes("per hour") ||
          (Number.isFinite(retryAfterSec) && retryAfterSec > 30);
        if (isHourlyLimit) {
          throw new UnrecoverableError(message);
        }
      }
      throw new Error(message);
    }

    const raw = await response.json();
    const parsed = whisperVerboseJsonSchema.parse(raw);

    const lastEnd =
      parsed.duration ??
      parsed.segments[parsed.segments.length - 1]?.end ??
      parsed.words[parsed.words.length - 1]?.end ??
      0;

    return {
      text: parsed.text.trim(),
      language: parsed.language,
      durationSec: lastEnd,
      words: parsed.words.map((w) => ({
        word: w.word.trim(),
        start: w.start,
        end: Math.max(w.end, w.start),
      })),
      segments: parsed.segments.map((s, idx) => ({
        id: s.id ?? idx,
        start: s.start,
        end: Math.max(s.end, s.start),
        text: s.text.trim(),
      })),
    };
  }
}
