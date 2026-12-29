import { z } from "zod";
import { objectIdSchema } from "./project.schema.js";

export const clipIdParamsSchema = z.object({
  clipId: objectIdSchema,
});

export const jobIdParamsSchema = z.object({
  jobId: objectIdSchema,
});

export const listClipsQuerySchema = z.object({
  projectId: objectIdSchema.optional(),
});

const frameRangeSchema = z
  .object({
    from: z.number().int().min(0),
    to: z.number().int().positive(),
  })
  .refine((r) => r.to > r.from, {
    message: "`to` frame must be greater than `from` frame",
  });

const wordCueSchema = z
  .object({
    text: z.string().trim().min(1).max(80),
    from: z.number().int().min(0),
    to: z.number().int().min(0),
  })
  .refine((w) => w.to >= w.from, {
    message: "Word `to` frame must be >= `from` frame",
  });

const subtitleStyleSchema = z.object({
  preset: z.enum([
    "bold-pop",
    "glow",
    "paper-label",
    "gradient",
    "minimal-serif",
    "box-highlight",
  ]),
  fontSize: z.number().min(20).max(160),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "accentColor must be a hex colour"),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "textColor must be a hex colour"),
  positionY: z.number().min(0).max(100),
  uppercase: z.boolean(),
});

const effectItemSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    type: z.enum([
      "punch-zoom",
      "slow-zoom",
      "flash-transition",
      "bw-moment",
      "keyword-stack",
      "progress-bar",
    ]),
    from: z.number().int().min(0),
    to: z.number().int().min(0),
    params: z.record(z.union([z.number(), z.string(), z.boolean()])),
  })
  .refine((fx) => fx.to > fx.from, {
    message: "Effect `to` frame must be greater than `from` frame",
  });

const colourGradingSchema = z.object({
  strength: z.number().min(0).max(100),
  brightness: z.number().min(0).max(200),
  contrast: z.number().min(0).max(200),
  saturation: z.number().min(0).max(200),
  temperature: z.number().min(-100).max(100),
  exposure: z.number().min(-100).max(100),
  preset: z.enum(["natural", "warm", "cool", "mono", "cinematic"]),
});

export const editDocSchema = z.object({
  clipId: z.string().trim().min(1),
  fps: z.literal(30),
  trim: frameRangeSchema,
  words: z.array(wordCueSchema).max(2000),
  subtitleStyle: subtitleStyleSchema,
  effects: z.array(effectItemSchema).max(100),
  colour: colourGradingSchema,
});

export const updateClipBodySchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    status: z.enum(["draft", "ready", "exported"]).optional(),
    whyThisMoment: z.string().trim().max(400).optional(),
    editDoc: editDocSchema.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: "Provide at least one field to update",
  });

export type UpdateClipBody = z.infer<typeof updateClipBodySchema>;
