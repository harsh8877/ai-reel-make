import type {
  ColourPresetId,
  EditDoc,
  EffectType,
  SubtitleStylePreset,
} from "@/types/edit-doc";
import { COLOUR_PRESETS } from "@/stores/edit-doc-store";
import { clamp } from "@/lib/format";

export type EditAction =
  | {
      action: "set_subtitle_style";
      preset?: SubtitleStylePreset;
      fontSize?: number;
      accentColor?: string;
      textColor?: string;
      positionY?: number;
      uppercase?: boolean;
    }
  | {
      action: "add_effect";
      type: EffectType;
      from: number;
      to: number;
      params?: Record<string, number | string | boolean>;
    }
  | {
      action: "remove_effect";
      id?: string;
      type?: EffectType;
    }
  | {
      action: "set_colour";
      preset?: ColourPresetId;
      strength?: number;
      brightness?: number;
      contrast?: number;
      saturation?: number;
      temperature?: number;
      exposure?: number;
    }
  | {
      action: "trim";
      from: number;
      to: number;
    };

const VALID_SUBTITLE_PRESETS: SubtitleStylePreset[] = [
  "bold-pop",
  "glow",
  "paper-label",
  "gradient",
  "minimal-serif",
  "box-highlight",
];

const VALID_EFFECT_TYPES: EffectType[] = [
  "punch-zoom",
  "slow-zoom",
  "flash-transition",
  "bw-moment",
  "keyword-stack",
  "progress-bar",
];

const VALID_COLOUR_PRESETS: ColourPresetId[] = [
  "natural",
  "warm",
  "cool",
  "mono",
  "cinematic",
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Runtime validator mirroring the server Zod schema. Never trusts arbitrary objects or executes code.
 */
export function validateEditAction(raw: unknown): EditAction | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  switch (obj.action) {
    case "set_subtitle_style": {
      const action: EditAction = { action: "set_subtitle_style" };
      if (typeof obj.preset === "string" && VALID_SUBTITLE_PRESETS.includes(obj.preset as SubtitleStylePreset)) {
        action.preset = obj.preset as SubtitleStylePreset;
      }
      if (isFiniteNumber(obj.fontSize)) action.fontSize = clamp(obj.fontSize, 36, 104);
      if (typeof obj.accentColor === "string" && HEX_RE.test(obj.accentColor)) action.accentColor = obj.accentColor;
      if (typeof obj.textColor === "string" && HEX_RE.test(obj.textColor)) action.textColor = obj.textColor;
      if (isFiniteNumber(obj.positionY)) action.positionY = clamp(obj.positionY, 20, 78);
      if (typeof obj.uppercase === "boolean") action.uppercase = obj.uppercase;
      return action;
    }

    case "add_effect": {
      if (typeof obj.type !== "string" || !VALID_EFFECT_TYPES.includes(obj.type as EffectType)) return null;
      if (!isFiniteNumber(obj.from) || !isFiniteNumber(obj.to) || obj.to <= obj.from) return null;
      const safeParams: Record<string, number | string | boolean> = {};
      if (obj.params && typeof obj.params === "object") {
        for (const [k, v] of Object.entries(obj.params as Record<string, unknown>)) {
          if (typeof v === "number" && Number.isFinite(v)) safeParams[k] = v;
          else if (typeof v === "string" && v.length <= 120) safeParams[k] = v;
          else if (typeof v === "boolean") safeParams[k] = v;
        }
      }
      return {
        action: "add_effect",
        type: obj.type as EffectType,
        from: Math.max(0, Math.round(obj.from)),
        to: Math.round(obj.to),
        params: safeParams,
      };
    }

    case "remove_effect": {
      const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : undefined;
      const type =
        typeof obj.type === "string" && VALID_EFFECT_TYPES.includes(obj.type as EffectType)
          ? (obj.type as EffectType)
          : undefined;
      if (!id && !type) return null;
      return { action: "remove_effect", id, type };
    }

    case "set_colour": {
      const action: EditAction = { action: "set_colour" };
      if (typeof obj.preset === "string" && VALID_COLOUR_PRESETS.includes(obj.preset as ColourPresetId)) {
        action.preset = obj.preset as ColourPresetId;
      }
      if (isFiniteNumber(obj.strength)) action.strength = clamp(obj.strength, 0, 100);
      if (isFiniteNumber(obj.brightness)) action.brightness = clamp(obj.brightness, 50, 150);
      if (isFiniteNumber(obj.contrast)) action.contrast = clamp(obj.contrast, 50, 150);
      if (isFiniteNumber(obj.saturation)) action.saturation = clamp(obj.saturation, 0, 200);
      if (isFiniteNumber(obj.temperature)) action.temperature = clamp(obj.temperature, -50, 50);
      if (isFiniteNumber(obj.exposure)) action.exposure = clamp(obj.exposure, -50, 50);
      return action;
    }

    case "trim": {
      if (!isFiniteNumber(obj.from) || !isFiniteNumber(obj.to) || obj.to <= obj.from) return null;
      return {
        action: "trim",
        from: Math.max(0, Math.round(obj.from)),
        to: Math.round(obj.to),
      };
    }

    default:
      return null;
  }
}

/**
 * Applies validated JSON actions deterministically to an EditDoc draft (pure, zero side effects).
 */
export function applyEditActionsToDoc(
  doc: EditDoc,
  rawActions: unknown[],
  totalFrames: number
): {
  nextDoc: EditDoc;
  appliedActions: EditAction[];
  rejectedCount: number;
} {
  const nextDoc: EditDoc = structuredClone(doc);
  const appliedActions: EditAction[] = [];
  let rejectedCount = 0;

  for (const raw of rawActions) {
    const action = validateEditAction(raw);
    if (!action) {
      rejectedCount += 1;
      continue;
    }

    switch (action.action) {
      case "set_subtitle_style": {
        nextDoc.subtitleStyle = {
          ...nextDoc.subtitleStyle,
          ...(action.preset !== undefined ? { preset: action.preset } : {}),
          ...(action.fontSize !== undefined ? { fontSize: action.fontSize } : {}),
          ...(action.accentColor !== undefined ? { accentColor: action.accentColor } : {}),
          ...(action.textColor !== undefined ? { textColor: action.textColor } : {}),
          ...(action.positionY !== undefined ? { positionY: action.positionY } : {}),
          ...(action.uppercase !== undefined ? { uppercase: action.uppercase } : {}),
        };
        appliedActions.push(action);
        break;
      }

      case "add_effect": {
        const from = clamp(action.from, 0, Math.max(0, totalFrames - 10));
        const to = clamp(action.to, from + 10, totalFrames);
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
          ? { ...COLOUR_PRESETS[action.preset].values, preset: action.preset }
          : { ...nextDoc.colour };
        nextDoc.colour = {
          ...base,
          strength: action.strength ?? nextDoc.colour.strength,
          ...(action.brightness !== undefined ? { brightness: action.brightness } : {}),
          ...(action.contrast !== undefined ? { contrast: action.contrast } : {}),
          ...(action.saturation !== undefined ? { saturation: action.saturation } : {}),
          ...(action.temperature !== undefined ? { temperature: action.temperature } : {}),
          ...(action.exposure !== undefined ? { exposure: action.exposure } : {}),
        };
        appliedActions.push(action);
        break;
      }

      case "trim": {
        const from = clamp(action.from, 0, Math.max(0, totalFrames - 15));
        const to = clamp(action.to, from + 15, totalFrames);
        nextDoc.trim = { from, to };
        appliedActions.push({ ...action, from, to });
        break;
      }
    }
  }

  return { nextDoc, appliedActions, rejectedCount };
}

export interface ChatEditResponse {
  summary: string;
  actions: EditAction[];
  rejectedCount: number;
  source: "server" | "local";
}

/**
 * Multilingual local fallback parser (English, Hindi, Gujarati) used when backend URL/auth isn't active.
 */
function planLocalMultilingualActions(
  message: string,
  doc: EditDoc,
  currentFrame: number,
  totalFrames: number
): { summary: string; rawActions: EditAction[] } {
  const lower = message.toLowerCase();
  const rawActions: EditAction[] = [];

  const isHindi = /[\u0900-\u097F]/.test(message);
  const isGujarati = /[\u0A80-\u0AFF]/.test(message);

  // Subtitle styles
  if (lower.includes("bold pop") || lower.includes("बोल्ड") || lower.includes("બોલ્ડ")) {
    rawActions.push({ action: "set_subtitle_style", preset: "bold-pop", uppercase: true });
  } else if (lower.includes("paper") || lower.includes("पेपर") || lower.includes("પેપર")) {
    rawActions.push({ action: "set_subtitle_style", preset: "paper-label", uppercase: false });
  } else if (lower.includes("serif") || lower.includes("minimal") || lower.includes("सेरिफ") || lower.includes("સેરિફ")) {
    rawActions.push({ action: "set_subtitle_style", preset: "minimal-serif", uppercase: false });
  } else if (lower.includes("box") || lower.includes("बॉक्स") || lower.includes("બોક્સ")) {
    rawActions.push({ action: "set_subtitle_style", preset: "box-highlight", uppercase: false });
  } else if (lower.includes("gradient") || lower.includes("ग्रेडिएंट") || lower.includes("ગ્રેડિયન્ટ")) {
    rawActions.push({ action: "set_subtitle_style", preset: "gradient", uppercase: false });
  } else if (lower.includes("glow") || lower.includes("ग्लो") || lower.includes("ગ્લો")) {
    rawActions.push({ action: "set_subtitle_style", preset: "glow", uppercase: false });
  }

  // Size
  if (
    lower.includes("bigger") ||
    lower.includes("larger") ||
    lower.includes("बड़ा") ||
    lower.includes("बड़े") ||
    lower.includes("bada") ||
    lower.includes("bade") ||
    lower.includes("મોટા") ||
    lower.includes("mota")
  ) {
    rawActions.push({
      action: "set_subtitle_style",
      fontSize: Math.min(104, doc.subtitleStyle.fontSize + 12),
    });
  } else if (
    lower.includes("smaller") ||
    lower.includes("छोटा") ||
    lower.includes("chhota") ||
    lower.includes("નાના") ||
    lower.includes("nana")
  ) {
    rawActions.push({
      action: "set_subtitle_style",
      fontSize: Math.max(36, doc.subtitleStyle.fontSize - 10),
    });
  }

  // Colour presets
  if (lower.includes("warm") || lower.includes("गर्म") || lower.includes("ગરમ") || lower.includes("garam")) {
    rawActions.push({ action: "set_colour", preset: "warm", strength: 85 });
  } else if (lower.includes("cool") || lower.includes("ठंड") || lower.includes("ઠંડ") || lower.includes("thanda")) {
    rawActions.push({ action: "set_colour", preset: "cool", strength: 85 });
  } else if (lower.includes("mono") || lower.includes("ब्लैक एंड") || lower.includes("બ્લેક એન્ડ")) {
    rawActions.push({ action: "set_colour", preset: "mono", strength: 100 });
  } else if (lower.includes("cinematic") || lower.includes("सिनेमैटिक") || lower.includes("સિનેમેટિક")) {
    rawActions.push({ action: "set_colour", preset: "cinematic", strength: 90 });
  } else if (lower.includes("natural") || lower.includes("reset") || lower.includes("नॉर्मल")) {
    rawActions.push({ action: "set_colour", preset: "natural", strength: 100 });
  }

  // Effects
  if (lower.includes("punch zoom") || lower.includes("पंच") || lower.includes("ઝૂમ") || lower.includes("ज़ूम") || lower.includes("zoom")) {
    const isSlow = lower.includes("slow") || lower.includes("स्लो") || lower.includes("ધીમો");
    rawActions.push({
      action: "add_effect",
      type: isSlow ? "slow-zoom" : "punch-zoom",
      from: currentFrame,
      to: Math.min(totalFrames, currentFrame + (isSlow ? 150 : 60)),
      params: isSlow ? { endScale: 1.14 } : { scale: 1.18 },
    });
  }
  if (lower.includes("flash") || lower.includes("फ़्लैश") || lower.includes("ફ્લેશ")) {
    rawActions.push({
      action: "add_effect",
      type: "flash-transition",
      from: currentFrame,
      to: Math.min(totalFrames, currentFrame + 18),
      params: { intensity: 0.9, color: "#FFFFFF" },
    });
  }
  if (lower.includes("b&w") || lower.includes("black and white")) {
    rawActions.push({
      action: "add_effect",
      type: "bw-moment",
      from: currentFrame,
      to: Math.min(totalFrames, currentFrame + 90),
      params: { amount: 1, contrast: 1.16 },
    });
  }
  if (lower.includes("keyword") || lower.includes("कीवर्ड") || lower.includes("કીવર્ડ")) {
    rawActions.push({
      action: "add_effect",
      type: "keyword-stack",
      from: currentFrame,
      to: Math.min(totalFrames, currentFrame + 110),
      params: { keywords: "HOOK,PACING,CLARITY", color: "#FF7A45" },
    });
  }
  if (lower.includes("progress") || lower.includes("प्रोग्रेस") || lower.includes("પ્રોગ્રેસ")) {
    rawActions.push({
      action: "add_effect",
      type: "progress-bar",
      from: 0,
      to: totalFrames,
      params: { height: 14, color: "#FF7A45" },
    });
  }
  if (lower.includes("remove") || lower.includes("clear") || lower.includes("हटा") || lower.includes("કાઢી")) {
    if (lower.includes("punch")) rawActions.push({ action: "remove_effect", type: "punch-zoom" });
    else if (lower.includes("slow")) rawActions.push({ action: "remove_effect", type: "slow-zoom" });
    else if (lower.includes("flash")) rawActions.push({ action: "remove_effect", type: "flash-transition" });
    else if (lower.includes("progress")) rawActions.push({ action: "remove_effect", type: "progress-bar" });
  }
  if (lower.includes("trim") || lower.includes("ट्रिम") || lower.includes("ટ્રિમ")) {
    const match = lower.match(/(\d+)/);
    const delta = match ? Number(match[1]) : 30;
    rawActions.push({
      action: "trim",
      from: Math.min(doc.trim.from + delta, Math.max(0, totalFrames - 30)),
      to: doc.trim.to,
    });
  }

  if (rawActions.length === 0) {
    return {
      summary: isGujarati
        ? "સબટાઈટલ સ્ટાઈલ (Bold Pop, Paper Label), રંગ (Warm, Cool), ઈફેક્ટ (Zoom, Flash) અથવા ટ્રિમ વિશે લખો."
        : isHindi
          ? "सबटाइटल स्टाइल (Bold Pop, Paper Label), कलर (Warm, Cool), इफेक्ट (Zoom, Flash) या ट्रिम बताएं।"
          : "Try asking for subtitle styles, colour presets, effects, or trimming frames.",
      rawActions: [],
    };
  }

  const summary = isGujarati
    ? `${rawActions.length} ફેરફાર લાગુ કર્યા.`
    : isHindi
      ? `${rawActions.length} बदलाव लागू किए गए।`
      : `Applied ${rawActions.length} edit action${rawActions.length > 1 ? "s" : ""}.`;

  return { summary, rawActions };
}

/**
 * Calls the Express server chat endpoint (`POST /api/clips/:clipId/chat`) when
 * `NEXT_PUBLIC_API_URL` is configured, and gracefully falls back to local validated mode otherwise.
 */
export async function requestChatEdit(params: {
  clipId: string;
  message: string;
  editDoc: EditDoc;
  currentFrame: number;
  totalFrames: number;
  authToken?: string;
}): Promise<ChatEditResponse> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  if (apiUrl && params.authToken) {
    const response = await fetch(
      `${apiUrl.replace(/\/+$/, "")}/api/clips/${encodeURIComponent(params.clipId)}/chat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.authToken}`,
        },
        body: JSON.stringify({
          message: params.message,
          currentFrame: params.currentFrame,
          editDoc: params.editDoc,
        }),
      }
    );

    if (response.ok) {
      const data = (await response.json()) as {
        summary?: string;
        actions?: unknown[];
        rejectedCount?: number;
      };
      const validActions = (data.actions ?? [])
        .map(validateEditAction)
        .filter((a): a is EditAction => a !== null);

      return {
        summary: data.summary ?? `Applied ${validActions.length} actions.`,
        actions: validActions,
        rejectedCount:
          (data.rejectedCount ?? 0) +
          ((data.actions?.length ?? 0) - validActions.length),
        source: "server",
      };
    }
  }

  // Deterministic local fallback supporting English, Hindi, and Gujarati
  await new Promise((resolve) => setTimeout(resolve, 260));
  const local = planLocalMultilingualActions(
    params.message,
    params.editDoc,
    params.currentFrame,
    params.totalFrames
  );
  const validated = local.rawActions
    .map(validateEditAction)
    .filter((a): a is EditAction => a !== null);

  return {
    summary: local.summary,
    actions: validated,
    rejectedCount: local.rawActions.length - validated.length,
    source: "local",
  };
}
