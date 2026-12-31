import { z } from "zod";
import { env } from "../config/env.js";
import type { EditDoc } from "../types/edit-doc.js";

const FILLER_WORDS = new Set([
  "um",
  "umm",
  "uh",
  "uhh",
  "er",
  "erm",
  "ah",
  "hmm",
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

const HOOK_POWER_WORDS = new Set([
  "secret",
  "stop",
  "never",
  "mistake",
  "why",
  "how",
  "truth",
  "actually",
  "best",
  "worst",
  "free",
  "fast",
  "easy",
  "proof",
  "hack",
  "wait",
  "watch",
  "don't",
  "dont",
  "nobody",
  "hidden",
  "shock",
  "changed",
  "viral",
  "million",
  "percent",
  "rule",
  "warning",
  "avoid",
  "instant",
]);

export interface HookAnalysisResult {
  totalScore: number;
  hookStrength: number;
  pacing: number;
  clarity: number;
  fillerDensity: number;
  verdict: string;
  summary: string;
  suggestedHooks: string[];
  source: "llm" | "heuristic";
  analyzedAt: string;
}

const llmHookSchema = z.object({
  hookStrength: z.number().min(0).max(100),
  verdict: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(5).max(500),
  suggestedHooks: z.array(z.string().trim().min(4).max(160)).min(1).max(3),
});

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[^a-z0-9\u0900-\u097F\u0A80-\u0AFF]+|[^a-z0-9\u0900-\u097F\u0A80-\u0AFF]+$/gi, "")
    .trim();
}

function computeDeterministicMetrics(doc: EditDoc) {
  const fps = doc.fps || 30;
  const words = [...doc.words].sort((a, b) => a.from - b.from);
  const totalFrames = Math.max(doc.trim.to - doc.trim.from, 1);
  const durationSec = totalFrames / fps;

  if (words.length === 0) {
    return {
      hookStrength: 35,
      pacing: 40,
      clarity: 45,
      fillerDensity: 100,
      openingText: "",
      transcriptText: "",
    };
  }

  // First 3 seconds (90 frames) hook words
  const openingEnd = doc.trim.from + fps * 3;
  const openingWords = words.filter((w) => w.from <= openingEnd);
  const openingText = openingWords.map((w) => w.text).join(" ");
  const transcriptText = words.map((w) => w.text).join(" ");

  // 1. Pacing: ideal short-form speaking rate ~2.3 - 3.6 words/sec (140-215 WPM)
  const wps = words.length / Math.max(1, durationSec);
  let pacing = 82;
  if (wps < 1.3) pacing = 45 + wps * 20;
  else if (wps < 2.2) pacing = 65 + (wps - 1.3) * 28;
  else if (wps <= 3.8) pacing = 94 - Math.abs(wps - 2.9) * 8;
  else pacing = Math.max(55, 90 - (wps - 3.8) * 14);

  // Penalize long silence gaps (> 1.0s)
  let longGaps = 0;
  for (let i = 0; i < words.length - 1; i++) {
    const gapSec = (words[i + 1]!.from - words[i]!.to) / fps;
    if (gapSec >= 1.0) longGaps += 1;
  }
  pacing -= longGaps * 7;

  // 2. Filler density (100 = zero fillers, lower = more fillers)
  let fillerCount = 0;
  for (const w of words) {
    if (FILLER_WORDS.has(normalizeToken(w.text))) {
      fillerCount += 1;
    }
  }
  const fillerRatio = fillerCount / Math.max(1, words.length);
  const fillerDensity = clampScore(100 - fillerRatio * 360);

  // 3. Clarity: penalize very short/abrupt transcript or huge avg word gaps
  const avgWordDurSec =
    words.reduce((acc, w) => acc + Math.max(0.05, (w.to - w.from) / fps), 0) / words.length;
  let clarity = 84;
  if (words.length < 8) clarity -= 20;
  if (avgWordDurSec < 0.14 || avgWordDurSec > 0.75) clarity -= 14;
  if (fillerCount >= 3) clarity -= 10;

  // 4. Baseline Hook Strength from opening 3 seconds
  let hookStrength = 62;
  if (openingWords.length >= 5) hookStrength += 8;
  if (openingWords.length === 0) hookStrength -= 25;
  if (/[?!]/.test(openingText)) hookStrength += 10;
  if (/\d/.test(openingText)) hookStrength += 9;
  const hasPowerWord = openingWords.some((w) => HOOK_POWER_WORDS.has(normalizeToken(w.text)));
  if (hasPowerWord) hookStrength += 12;
  if (openingWords[0] && (openingWords[0].from - doc.trim.from) / fps > 1.2) {
    hookStrength -= 14; // Slow dead air at start
  }

  return {
    hookStrength: clampScore(hookStrength),
    pacing: clampScore(pacing),
    clarity: clampScore(clarity),
    fillerDensity,
    openingText,
    transcriptText,
  };
}

function buildHeuristicVerdict(total: number): string {
  if (total >= 86) return "Viral-ready hook";
  if (total >= 72) return "Strong opener";
  if (total >= 56) return "Needs sharper hook";
  return "Weak opening — rewrite";
}

function buildHeuristicSuggestions(openingText: string): string[] {
  const snippet = openingText.split(/\s+/).slice(0, 6).join(" ") || "this";
  return [
    `Stop scrolling — most people get ${snippet} completely wrong.`,
    `Here is the 1 thing nobody tells you about ${snippet}.`,
    `If you still do ${snippet}, try this instead for 3x better results.`,
  ];
}

/**
 * Computes a real 0-100 Viral Hook Score strictly from the clip's EditDoc word timings.
 * Enriches hook strength + 3 AI opening hook rewrites when LLM_API_KEY is configured.
 */
export async function analyzeClipHook(params: {
  editDoc: EditDoc;
  title?: string;
}): Promise<HookAnalysisResult> {
  const base = computeDeterministicMetrics(params.editDoc);

  let hookStrength = base.hookStrength;
  let verdict = "";
  let summary = "";
  let suggestedHooks: string[] = [];
  let source: "llm" | "heuristic" = "heuristic";

  if (env.LLM_API_KEY && base.transcriptText.length >= 10) {
    try {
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
            {
              role: "system",
              content: [
                "You are an expert Instagram Reels / YouTube Shorts retention analyst.",
                "Evaluate the FIRST 3 SECONDS opening hook of this video transcript.",
                "Write suggestions in the same language/script style as the transcript (English, Hinglish, Hindi, Gujlish, or Gujarati).",
                "Return ONLY JSON:",
                '{ "hookStrength": number (0-100), "verdict": string (max 4 words), "summary": string (1 crisp sentence explaining what works or fails), "suggestedHooks": string[] (exactly 3 scroll-stopping alternative opening lines under 16 words each) }',
              ].join("\n"),
            },
            {
              role: "user",
              content: [
                `Title: ${params.title || "Untitled Reel"}`,
                `First 3s opening: ${base.openingText || "(silent start)"}`,
                `Full transcript:\n${base.transcriptText.slice(0, 4000)}`,
              ].join("\n\n"),
            },
          ],
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const raw = data.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = llmHookSchema.safeParse(JSON.parse(raw));
          if (parsed.success) {
            hookStrength = clampScore(parsed.data.hookStrength);
            verdict = parsed.data.verdict;
            summary = parsed.data.summary;
            suggestedHooks = parsed.data.suggestedHooks;
            source = "llm";
          }
        }
      }
    } catch {
      // Fallback safely to deterministic scoring if LLM times out or fails
    }
  }

  const totalScore = clampScore(
    hookStrength * 0.42 +
      base.pacing * 0.24 +
      base.clarity * 0.18 +
      base.fillerDensity * 0.16
  );

  if (!verdict) verdict = buildHeuristicVerdict(totalScore);
  if (!summary) {
    summary =
      base.fillerDensity < 75
        ? "Detected extra filler words — trim them in Cleanup and open with a punchier hook."
        : base.pacing < 65
          ? "Opening pacing feels slow. Cut dead air before your first spoken word."
          : "Solid baseline pacing. Test one of the punchier 3-second opening lines below.";
  }
  if (suggestedHooks.length === 0) {
    suggestedHooks = buildHeuristicSuggestions(base.openingText);
  }

  return {
    totalScore,
    hookStrength,
    pacing: base.pacing,
    clarity: base.clarity,
    fillerDensity: base.fillerDensity,
    verdict,
    summary,
    suggestedHooks,
    source,
    analyzedAt: new Date().toISOString(),
  };
}
