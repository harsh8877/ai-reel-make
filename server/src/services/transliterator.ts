import { z } from "zod";
import { env } from "../config/env.js";
import { AppError } from "../middleware/error-handler.js";
import type { EditDoc, WordCue } from "../types/edit-doc.js";

const transliterateResultSchema = z.object({
  words: z.array(z.string().trim().min(1).max(80)).min(1),
  englishLines: z.array(z.string().trim().min(1).max(200)).optional(),
  emphasisWords: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

export interface TransliterationOutput {
  words: WordCue[];
  bilingualWords?: WordCue[];
  emphasisWords: string[];
  targetScript: "hinglish" | "gujlish";
}

/**
 * Aligns translated phrase lines proportionally across the exact frame spans of existing word chunks.
 */
function buildAlignedBilingualWords(
  sourceWords: WordCue[],
  englishLines: string[]
): WordCue[] {
  const chunkSize = 4;
  const result: WordCue[] = [];
  const totalChunks = Math.ceil(sourceWords.length / chunkSize);

  for (let c = 0; c < totalChunks; c++) {
    const chunk = sourceWords.slice(c * chunkSize, (c + 1) * chunkSize);
    if (chunk.length === 0) continue;
    const from = chunk[0]!.from;
    const to = Math.max(from + 2, chunk[chunk.length - 1]!.to);
    const lineText = (englishLines[c] ?? "").trim();
    if (!lineText) continue;

    const tokens = lineText.split(/\s+/).filter(Boolean);
    const step = Math.max(1, (to - from) / Math.max(1, tokens.length));
    tokens.forEach((tok, idx) => {
      const wf = Math.round(from + idx * step);
      const wt = Math.max(wf + 1, Math.round(from + (idx + 1) * step));
      result.push({
        text: tok,
        from: wf,
        to: Math.min(to, wt),
      });
    });
  }

  return result;
}

/**
 * Converts Devanagari/Gujarati (or mixed) word cues into Romanized Hinglish or Gujlish
 * while preserving exact frame timings for every word. Optionally produces aligned English
 * bilingual subtitle cues and smart emphasis word highlights.
 */
export async function transliterateSubtitles(params: {
  editDoc: EditDoc;
  targetScript: "hinglish" | "gujlish";
  includeEnglishBilingual: boolean;
  detectEmphasis: boolean;
}): Promise<TransliterationOutput> {
  const sourceWords = [...params.editDoc.words].sort((a, b) => a.from - b.from);
  if (sourceWords.length === 0) {
    throw new AppError(400, "EMPTY_TRANSCRIPT", "No subtitle words found to transliterate.");
  }

  if (!env.LLM_API_KEY) {
    throw new AppError(
      503,
      "LLM_NOT_CONFIGURED",
      "LLM_API_KEY is not configured on the server for transliteration."
    );
  }

  const chunkSize = 4;
  const groupedLines: string[] = [];
  for (let i = 0; i < sourceWords.length; i += chunkSize) {
    groupedLines.push(
      sourceWords
        .slice(i, i + chunkSize)
        .map((w) => w.text)
        .join(" ")
    );
  }

  const scriptInstruction =
    params.targetScript === "gujlish"
      ? "Convert every word into natural, readable Romanized Gujarati ('Gujlish', e.g., 'તમે કેમ છો' -> 'tame kem cho'). Keep English words unchanged."
      : "Convert every word into natural, readable Romanized Hindi ('Hinglish', e.g., 'कैसे हो आप' -> 'kaise ho aap'). Keep English words unchanged.";

  const systemPrompt = [
    "You are an expert Indian short-form video subtitle transliterator.",
    scriptInstruction,
    `CRITICAL: Return "words" with the EXACT SAME length (${sourceWords.length}) in the exact same order, 1-to-1 aligned to the input word array.`,
    params.includeEnglishBilingual
      ? `Also return "englishLines": an array of EXACTLY ${groupedLines.length} concise English translation lines (max 6 words each), one per grouped input line.`
      : 'Omit "englishLines".',
    params.detectEmphasis
      ? 'Also return "emphasisWords": 4 to 8 single high-impact Romanized words from "words" worth highlighting for hook retention.'
      : 'Omit "emphasisWords".',
    'Return ONLY valid JSON: { "words": string[], "englishLines"?: string[], "emphasisWords"?: string[] }.',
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
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: JSON.stringify({
            inputWords: sourceWords.map((w) => w.text),
            groupedLines,
          }),
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new AppError(
      502,
      "TRANSLITERATE_FAILED",
      `Transliteration LLM failed (${response.status}): ${errText.slice(0, 220)}`
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new AppError(502, "TRANSLITERATE_EMPTY", "LLM returned an empty transliteration response.");
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(content);
  } catch {
    throw new AppError(502, "TRANSLITERATE_INVALID_JSON", "LLM did not return valid JSON.");
  }

  const parsed = transliterateResultSchema.parse(parsedRaw);

  // Safely align word count 1:1 while preserving exact frame timestamps
  const nextWords: WordCue[] = sourceWords.map((src, idx) => ({
    text: (parsed.words[idx] ?? src.text).slice(0, 80),
    from: src.from,
    to: src.to,
  }));

  const bilingualWords =
    params.includeEnglishBilingual && parsed.englishLines?.length
      ? buildAlignedBilingualWords(nextWords, parsed.englishLines)
      : undefined;

  const emphasisWords = (parsed.emphasisWords ?? [])
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 12);

  return {
    words: nextWords,
    ...(bilingualWords?.length ? { bilingualWords } : {}),
    emphasisWords,
    targetScript: params.targetScript,
  };
}
