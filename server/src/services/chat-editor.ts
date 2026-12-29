import { z } from "zod";
import { env } from "../config/env.js";
import type { ColourGrading, ColourPresetId, EditDoc } from "../types/edit-doc.js";
import {
  ALLOWED_ACTIONS_SPEC,
  editActionSchema,
  type EditAction,
} from "../schemas/chat.schema.js";

const COLOUR_PRESET_VALUES: Record<ColourPresetId, Omit<ColourGrading, "preset" | "strength">> = {
  natural: { brightness: 100, contrast: 100, saturation: 100, temperature: 0, exposure: 0 },
  warm: { brightness: 104, contrast: 108, saturation: 118, temperature: 24, exposure: 4 },
  cool: { brightness: 99, contrast: 112, saturation: 104, temperature: -24, exposure: 0 },
  mono: { brightness: 102, contrast: 128, saturation: 0, temperature: 0, exposure: 2 },
  cinematic: { brightness: 96, contrast: 120, saturation: 90, temperature: 10, exposure: -4 },
  "teal-orange": { brightness: 98, contrast: 118, saturation: 124, temperature: 14, exposure: -2 },
  "golden-hour": { brightness: 107, contrast: 106, saturation: 128, temperature: 34, exposure: 6 },
  "arctic-blue": { brightness: 102, contrast: 110, saturation: 88, temperature: -36, exposure: 2 },
  "noir-contrast": { brightness: 90, contrast: 146, saturation: 0, temperature: 0, exposure: -6 },
  "vintage-fade": { brightness: 106, contrast: 86, saturation: 74, temperature: 16, exposure: 4 },
  "cyber-neon": { brightness: 96, contrast: 128, saturation: 155, temperature: -22, exposure: -2 },
  "pastel-soft": { brightness: 108, contrast: 90, saturation: 82, temperature: 6, exposure: 6 },
  "emerald-mood": { brightness: 95, contrast: 116, saturation: 96, temperature: -16, exposure: -3 },
  "sunset-coral": { brightness: 105, contrast: 112, saturation: 132, temperature: 28, exposure: 3 },
  "sepia-classic": { brightness: 100, contrast: 104, saturation: 42, temperature: 42, exposure: -2 },
  "punch-vivid": { brightness: 103, contrast: 124, saturation: 148, temperature: 4, exposure: 2 },
};

const llmEnvelopeSchema = z.object({
  summary: z.string().trim().min(1).max(320),
  actions: z.array(z.unknown()).max(12),
});

export interface EditDocSummary {
  clipId: string;
  fps: number;
  trim: { from: number; to: number };
  totalFrames: number;
  wordCount: number;
  transcriptSnippet: string;
  subtitleStyle: EditDoc["subtitleStyle"];
  effects: Array<{ id: string; type: string; from: number; to: number }>;
  colour: EditDoc["colour"];
}

/**
 * Compact JSON summary of EditDoc sent to the LLM (keeps tokens small & focused).
 */
export function summarizeEditDoc(doc: EditDoc): EditDocSummary {
  const totalFrames = Math.max(doc.trim.to, ...doc.words.map((w) => w.to), 90);
  const snippet = doc.words
    .slice(0, 16)
    .map((w) => w.text)
    .join(" ");

  return {
    clipId: doc.clipId,
    fps: doc.fps,
    trim: doc.trim,
    totalFrames,
    wordCount: doc.words.length,
    transcriptSnippet: snippet,
    subtitleStyle: doc.subtitleStyle,
    effects: doc.effects.map((fx) => ({
      id: fx.id,
      type: fx.type,
      from: fx.from,
      to: fx.to,
    })),
    colour: doc.colour,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Validates every raw action individually with Zod and applies only valid actions
 * via deterministic pure TypeScript handlers. Never executes code from the model.
 */
export function validateAndApplyActions(
  doc: EditDoc,
  rawActions: unknown[]
): {
  nextDoc: EditDoc;
  appliedActions: EditAction[];
  rejectedCount: number;
} {
  const nextDoc: EditDoc = structuredClone(doc);
  const appliedActions: EditAction[] = [];
  let rejectedCount = 0;

  const maxFrame = Math.max(nextDoc.trim.to, ...nextDoc.words.map((w) => w.to), 90);

  for (const raw of rawActions) {
    const parsed = editActionSchema.safeParse(raw);
    if (!parsed.success) {
      rejectedCount += 1;
      continue;
    }

    const action = parsed.data;

    switch (action.action) {
      case "set_subtitle_style": {
        nextDoc.subtitleStyle = {
          ...nextDoc.subtitleStyle,
          ...(action.preset !== undefined ? { preset: action.preset } : {}),
          ...(action.fontSize !== undefined ? { fontSize: clamp(action.fontSize, 36, 104) } : {}),
          ...(action.accentColor !== undefined ? { accentColor: action.accentColor } : {}),
          ...(action.textColor !== undefined ? { textColor: action.textColor } : {}),
          ...(action.positionY !== undefined ? { positionY: clamp(action.positionY, 20, 78) } : {}),
          ...(action.uppercase !== undefined ? { uppercase: action.uppercase } : {}),
        };
        appliedActions.push(action);
        break;
      }

      case "add_effect": {
        const from = clamp(Math.round(action.from), 0, Math.max(0, maxFrame - 10));
        const to = clamp(Math.round(action.to), from + 10, maxFrame);
        nextDoc.effects = [
          ...nextDoc.effects,
          {
            id: `fx-${action.type}-${Date.now()}-${appliedActions.length}`,
            type: action.type,
            from,
            to,
            params: action.params ? { ...action.params } : {},
          },
        ];
        appliedActions.push({ ...action, from, to });
        break;
      }

      case "remove_effect": {
        if (!action.id && !action.type) {
          rejectedCount += 1;
          break;
        }
        nextDoc.effects = nextDoc.effects.filter((fx) => {
          if (action.id) return fx.id !== action.id;
          if (action.type) return fx.type !== action.type;
          return true;
        });
        appliedActions.push(action);
        break;
      }

      case "set_colour": {
        const base = action.preset
          ? { ...COLOUR_PRESET_VALUES[action.preset], preset: action.preset }
          : { ...nextDoc.colour };

        nextDoc.colour = {
          ...base,
          strength:
            action.strength !== undefined
              ? clamp(action.strength, 0, 100)
              : nextDoc.colour.strength,
          ...(action.brightness !== undefined ? { brightness: clamp(action.brightness, 50, 150) } : {}),
          ...(action.contrast !== undefined ? { contrast: clamp(action.contrast, 50, 150) } : {}),
          ...(action.saturation !== undefined ? { saturation: clamp(action.saturation, 0, 200) } : {}),
          ...(action.temperature !== undefined ? { temperature: clamp(action.temperature, -50, 50) } : {}),
          ...(action.exposure !== undefined ? { exposure: clamp(action.exposure, -50, 50) } : {}),
        };
        appliedActions.push(action);
        break;
      }

      case "trim": {
        const from = clamp(Math.round(action.from), 0, Math.max(0, maxFrame - 15));
        const to = clamp(Math.round(action.to), from + 15, maxFrame);
        nextDoc.trim = { from, to };
        appliedActions.push({ ...action, from, to });
        break;
      }
    }
  }

  return { nextDoc, appliedActions, rejectedCount };
}

/**
 * Calls an OpenAI-compatible LLM with the user message, EditDoc summary, and allowed actions.
 * Understands English, Hindi (Devanagari/Hinglish), and Gujarati (Gujarati/Romanized).
 */
export async function planEditActionsWithLlm(params: {
  message: string;
  editDoc: EditDoc;
  currentFrame: number;
}): Promise<{ summary: string; actions: unknown[] }> {
  if (env.AI_PROVIDER_MODE === "mock" || !env.LLM_API_KEY) {
    return planMockMultilingualActions(params.message, params.editDoc, params.currentFrame);
  }

  const summary = summarizeEditDoc(params.editDoc);
  const endpoint = `${env.LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`;

  const systemPrompt = [
    "You are ReelCraft's JSON video-editing assistant.",
    "The user may write in English, Hindi (Devanagari or Hinglish), or Gujarati (Gujarati script or Romanized).",
    "Reply with a short friendly `summary` in the SAME language the user wrote in.",
    "Return ONLY valid JSON matching: { \"summary\": string, \"actions\": Array<Action> }.",
    "You MUST ONLY use these exact allowed action types:",
    JSON.stringify(ALLOWED_ACTIONS_SPEC),
    "Never return code, JavaScript, markdown fences, or any action outside the allowed list.",
    "All frame numbers use fps = 30. Prefer placing new effects around `currentFrame` unless specified.",
  ].join("\n");

  const userPrompt = JSON.stringify({
    message: params.message,
    currentFrame: params.currentFrame,
    editDocSummary: summary,
  });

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
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Chat LLM request failed (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("LLM returned an empty chat response");
  }

  const parsedJson = JSON.parse(content) as unknown;
  return llmEnvelopeSchema.parse(parsedJson);
}

/**
 * Deterministic multilingual fallback (English, Hindi, Gujarati) used in mock mode.
 */
function planMockMultilingualActions(
  message: string,
  doc: EditDoc,
  currentFrame: number
): { summary: string; actions: unknown[] } {
  const lower = message.toLowerCase();
  const maxFrame = Math.max(doc.trim.to, 90);
  const actions: unknown[] = [];

  const isHindi = /[\u0900-\u097F]/.test(message);
  const isGujarati = /[\u0A80-\u0AFF]/.test(message);

  // Subtitles
  if (lower.includes("bold pop") || lower.includes("बोल्ड") || lower.includes("બોલ્ડ")) {
    actions.push({ action: "set_subtitle_style", preset: "bold-pop", uppercase: true });
  } else if (lower.includes("paper") || lower.includes("पेपर") || lower.includes("પેપર")) {
    actions.push({ action: "set_subtitle_style", preset: "paper-label", uppercase: false });
  } else if (lower.includes("serif") || lower.includes("minimal") || lower.includes("सेरिफ")) {
    actions.push({ action: "set_subtitle_style", preset: "minimal-serif", uppercase: false });
  } else if (lower.includes("box") || lower.includes("बॉक्स") || lower.includes("બોક્સ")) {
    actions.push({ action: "set_subtitle_style", preset: "box-highlight", uppercase: false });
  } else if (lower.includes("gradient") || lower.includes("ग्रेडिएंट") || lower.includes("ગ્રેડિયન્ટ")) {
    actions.push({ action: "set_subtitle_style", preset: "gradient", uppercase: false });
  } else if (lower.includes("glow") || lower.includes("ग्लो") || lower.includes("ગ્લો")) {
    actions.push({ action: "set_subtitle_style", preset: "glow", uppercase: false });
  }

  if (lower.includes("bigger") || lower.includes("larger") || lower.includes("बड़ा") || lower.includes("मोटर") || lower.includes("મોટા") || lower.includes("bada")) {
    actions.push({
      action: "set_subtitle_style",
      fontSize: Math.min(104, doc.subtitleStyle.fontSize + 12),
    });
  } else if (lower.includes("smaller") || lower.includes("छोटा") || lower.includes("નાના") || lower.includes("chhota")) {
    actions.push({
      action: "set_subtitle_style",
      fontSize: Math.max(36, doc.subtitleStyle.fontSize - 10),
    });
  }

  // Colour
  if (lower.includes("warm") || lower.includes("गर्म") || lower.includes("ગરમ") || lower.includes("garam")) {
    actions.push({ action: "set_colour", preset: "warm", strength: 85 });
  } else if (lower.includes("cool") || lower.includes("ठंड") || lower.includes("ઠંડ") || lower.includes("thanda")) {
    actions.push({ action: "set_colour", preset: "cool", strength: 85 });
  } else if (lower.includes("mono") || lower.includes("ब्लैक") || lower.includes("બ્લેક")) {
    actions.push({ action: "set_colour", preset: "mono", strength: 100 });
  } else if (lower.includes("cinematic") || lower.includes("सिनेमैटिक") || lower.includes("સિનેમેટિક")) {
    actions.push({ action: "set_colour", preset: "cinematic", strength: 90 });
  } else if (lower.includes("natural") || lower.includes("reset") || lower.includes("नॉर्मल")) {
    actions.push({ action: "set_colour", preset: "natural", strength: 100 });
  }

  // Effects
  if (lower.includes("punch") || lower.includes("ज़ूम") || lower.includes("ઝૂમ") || lower.includes("zoom")) {
    actions.push({
      action: "add_effect",
      type: lower.includes("slow") ? "slow-zoom" : "punch-zoom",
      from: currentFrame,
      to: Math.min(maxFrame, currentFrame + (lower.includes("slow") ? 150 : 60)),
      params: lower.includes("slow") ? { endScale: 1.14 } : { scale: 1.18 },
    });
  }
  if (lower.includes("flash") || lower.includes("फ़्लैश") || lower.includes("ફ્લેશ")) {
    actions.push({
      action: "add_effect",
      type: "flash-transition",
      from: currentFrame,
      to: Math.min(maxFrame, currentFrame + 18),
      params: { intensity: 0.9, color: "#FFFFFF" },
    });
  }
  if (lower.includes("keyword") || lower.includes("कीवर्ड") || lower.includes("કીવર્ડ")) {
    actions.push({
      action: "add_effect",
      type: "keyword-stack",
      from: currentFrame,
      to: Math.min(maxFrame, currentFrame + 110),
      params: { keywords: "HOOK,PACING,CLARITY", color: "#FF7A45" },
    });
  }
  if (lower.includes("progress") || lower.includes("प्रोग्रेस") || lower.includes("પ્રોગ્રેસ")) {
    actions.push({
      action: "add_effect",
      type: "progress-bar",
      from: 0,
      to: maxFrame,
      params: { height: 14, color: "#FF7A45" },
    });
  }

  // Trim
  if (lower.includes("trim") || lower.includes("ट्रिम") || lower.includes("ટ્રિમ")) {
    const match = lower.match(/(\d+)/);
    const delta = match ? Number(match[1]) : 30;
    actions.push({ action: "trim", from: Math.min(doc.trim.from + delta, maxFrame - 30), to: doc.trim.to });
  }

  if (actions.length === 0) {
    return {
      summary: isGujarati
        ? "કૃપા કરીને સબટાઈટલ સ્ટાઈલ, ઈફેક્ટ, રંગ અથવા ટ્રિમ વિશે લખો."
        : isHindi
          ? "कृपया सबटाइटल स्टाइल, इफेक्ट, कलर या ट्रिम बदलाव बताएं।"
          : "Try asking to change subtitle style, add an effect, adjust colour, or trim frames.",
      actions: [],
    };
  }

  return {
    summary: isGujarati
      ? `${actions.length} ફેરફાર લાગુ કર્યા. Undoથી પાછું લઈ શકો છો.`
      : isHindi
        ? `${actions.length} बदलाव लागू किए गए। Undo से वापस कर सकते हैं।`
        : `Applied ${actions.length} edit action${actions.length > 1 ? "s" : ""}. Use Undo anytime to revert.`,
    actions,
  };
}
