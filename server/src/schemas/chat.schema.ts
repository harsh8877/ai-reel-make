import { z } from "zod";
import { editDocSchema } from "./clip.schema.js";

const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Must be a 6-digit hex colour");

export const subtitlePresetSchema = z.enum([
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
]);

export const effectTypeSchema = z.enum([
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
]);

export const colourPresetSchema = z.enum([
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
]);

/**
 * Strictly enumerated allowed EditDoc actions.
 * No arbitrary code, no eval, no unrestricted property writes.
 */
export const editActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_subtitle_style"),
    preset: subtitlePresetSchema.optional(),
    fontSize: z.number().min(36).max(104).optional(),
    accentColor: hexColorSchema.optional(),
    textColor: hexColorSchema.optional(),
    positionY: z.number().min(20).max(78).optional(),
    uppercase: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("add_effect"),
    type: effectTypeSchema,
    from: z.number().int().min(0),
    to: z.number().int().positive(),
    params: z
      .record(z.union([z.number(), z.string().max(120), z.boolean()]))
      .optional(),
  }),
  z.object({
    action: z.literal("remove_effect"),
    id: z.string().trim().min(1).max(120).optional(),
    type: effectTypeSchema.optional(),
  }),
  z.object({
    action: z.literal("set_colour"),
    preset: colourPresetSchema.optional(),
    strength: z.number().min(0).max(100).optional(),
    brightness: z.number().min(50).max(150).optional(),
    contrast: z.number().min(50).max(150).optional(),
    saturation: z.number().min(0).max(200).optional(),
    temperature: z.number().min(-50).max(50).optional(),
    exposure: z.number().min(-50).max(50).optional(),
  }),
  z.object({
    action: z.literal("trim"),
    from: z.number().int().min(0),
    to: z.number().int().positive(),
  }),
]);

export type EditAction = z.infer<typeof editActionSchema>;

export const chatRequestBodySchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(1000),
  currentFrame: z.number().int().min(0).optional(),
  editDoc: editDocSchema.optional(),
});

export type ChatRequestBody = z.infer<typeof chatRequestBodySchema>;

export const ALLOWED_ACTIONS_SPEC = [
  {
    action: "set_subtitle_style",
    fields: {
      preset: "one of: bold-pop | glow | paper-label | gradient | minimal-serif | box-highlight",
      fontSize: "number 36..104",
      accentColor: "hex #RRGGBB",
      textColor: "hex #RRGGBB",
      positionY: "number 20..78",
      uppercase: "boolean",
    },
  },
  {
    action: "add_effect",
    fields: {
      type: "one of: punch-zoom | slow-zoom | flash-transition | bw-moment | keyword-stack | progress-bar",
      from: "integer start frame >= 0",
      to: "integer end frame > from",
      params: "optional object (e.g. scale, endScale, intensity, amount, keywords, height, color)",
    },
  },
  {
    action: "remove_effect",
    fields: {
      id: "optional exact effect id",
      type: "optional effect type to remove",
    },
  },
  {
    action: "set_colour",
    fields: {
      preset: "one of: natural | warm | cool | mono | cinematic",
      strength: "number 0..100",
      brightness: "number 50..150",
      contrast: "number 50..150",
      saturation: "number 0..200",
      temperature: "number -50..50",
      exposure: "number -50..50",
    },
  },
  {
    action: "trim",
    fields: {
      from: "integer start frame >= 0",
      to: "integer end frame > from",
    },
  },
] as const;
