import { z } from "zod";
import { env } from "../config/env.js";
import { AppError } from "../middleware/error-handler.js";
import type { EditDoc } from "../types/edit-doc.js";

export const metadataResultSchema = z.object({
  title: z.string().trim().min(2).max(160),
  caption: z.string().trim().min(5).max(2200),
  hashtags: z
    .array(z.string().trim().min(2).max(60))
    .min(1)
    .max(20)
    .transform((tags) =>
      tags.map((t) => (t.startsWith("#") ? t : `#${t.replace(/\s+/g, "")}`))
    ),
});

export type GeneratedMetadata = z.infer<typeof metadataResultSchema>;

/**
 * Generates real reel title, caption, and hashtags strictly from the clip's word transcript
 * via the configured OpenAI-compatible LLM endpoint. Zero mock responses.
 */
export async function generateReelMetadataWithLlm(params: {
  editDoc: EditDoc;
  currentTitle: string;
  language: "auto" | "en" | "hi" | "gu";
  tone: "punchy" | "educational" | "casual" | "professional";
}): Promise<GeneratedMetadata> {
  const transcriptText = params.editDoc.words
    .map((w) => w.text.trim())
    .filter(Boolean)
    .join(" ");

  if (transcriptText.length < 3) {
    throw new AppError(
      400,
      "EMPTY_TRANSCRIPT",
      "This clip has no transcript words yet to generate metadata from."
    );
  }

  if (!env.LLM_API_KEY) {
    throw new AppError(
      503,
      "LLM_NOT_CONFIGURED",
      "LLM_API_KEY is not configured on the server."
    );
  }

  const languageDirective =
    params.language === "hi"
      ? "Write the title, caption, and hashtags in natural Hindi (Devanagari script)."
      : params.language === "gu"
        ? "Write the title, caption, and hashtags in natural Gujarati (Gujarati script)."
        : params.language === "en"
          ? "Write the title, caption, and hashtags in English."
          : "Write in the same language as the transcript (English, Hindi, or Gujarati).";

  const systemPrompt = [
    "You are an expert short-form social media strategist.",
    `Tone: ${params.tone}.`,
    languageDirective,
    "Given the reel transcript, produce:",
    '- "title": crisp 4-10 word hook title (no hashtags or quotes)',
    '- "caption": engaging 1-3 sentence vertical video caption ending with a subtle natural CTA',
    '- "hashtags": array of 5 to 8 relevant hashtags each starting with #',
    'Return ONLY valid JSON: { "title": string, "caption": string, "hashtags": string[] }.',
  ].join("\n");

  const endpoint = `${env.LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.LLM_MODEL,
      temperature: 0.45,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Current title: ${params.currentTitle}\nTranscript:\n${transcriptText.slice(0, 8000)}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new AppError(
      502,
      "LLM_METADATA_FAILED",
      `LLM request failed (${response.status}): ${errText.slice(0, 240)}`
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new AppError(502, "LLM_EMPTY_RESPONSE", "LLM returned an empty response.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(content);
  } catch {
    throw new AppError(502, "LLM_INVALID_JSON", "LLM did not return valid JSON.");
  }

  return metadataResultSchema.parse(parsedJson);
}
