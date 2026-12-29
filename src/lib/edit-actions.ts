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
  "karaoke-bar",
  "underline-snap",
  "outline-stroke",
  "neon-pill",
  "typewriter-mono",
  "split-shadow",
  "glass-card",
  "magazine-italic",
  "comic-burst",
  "news-ticker",
  "double-line",
  "cinema-yellow",
  "retro-vhs",
  "pulse-dot",
];

const VALID_EFFECT_TYPES: EffectType[] = [
  "punch-zoom",
  "slow-zoom",
  "flash-transition",
  "bw-moment",
  "keyword-stack",
  "progress-bar",
  "text-behind-speaker",
  "shake-impact",
  "zoom-out-reveal",
  "handheld-drift",
  "whip-pan-left",
  "whip-pan-right",
  "dip-to-black",
  "dip-to-white",
  "iris-reveal",
  "slide-up-reveal",
  "blur-focus-pull",
  "vignette-pulse",
  "warm-flare",
  "rgb-split",
  "scanlines",
  "film-grain",
  "letterbox-bars",
  "frame-border",
  "lower-third-tag",
  "rec-badge",
  "chapter-banner",
  "duotone-wash",
  "freeze-tint",
  "spotlight-focus",
];

const VALID_COLOUR_PRESETS: ColourPresetId[] = [
  "natural",
  "warm",
  "cool",
  "mono",
  "cinematic",
  "teal-orange",
  "golden-hour",
  "arctic-blue",
  "noir-contrast",
  "vintage-fade",
  "cyber-neon",
  "pastel-soft",
  "emerald-mood",
  "sunset-coral",
  "sepia-classic",
  "punch-vivid",
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Strict runtime validator mirroring the Express server Zod schema.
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
