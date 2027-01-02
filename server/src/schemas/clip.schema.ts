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
  ]),
  fontSize: z.number().min(20).max(160),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "accentColor must be a hex colour"),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "textColor must be a hex colour"),
  positionY: z.number().min(0).max(100),
  uppercase: z.boolean(),
  scriptMode: z.enum(["original", "hinglish", "gujlish"]).optional(),
  bilingualEnabled: z.boolean().optional(),
  emphasisWords: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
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
  preset: z.enum([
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
  ]),
});

const segmentItemSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    from: z.number().int().min(0),
    to: z.number().int().positive(),
  })
  .refine((s) => s.to > s.from, {
    message: "Segment `to` frame must be greater than `from` frame",
  });

const markerItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  frame: z.number().int().min(0),
  label: z.string().trim().min(1).max(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Marker colour must be a hex code"),
});

const cropKeyframeSchema = z.object({
  frame: z.number().int().min(0),
  centerX: z.number().min(0).max(1),
  centerY: z.number().min(0).max(1),
  zoom: z.number().min(1).max(2.5).optional(),
});

const cropConfigSchema = z.object({
  mode: z.enum(["auto-face", "manual"]),
  smoothing: z.number().min(0).max(0.95),
  manualX: z.number().min(0).max(1),
  manualY: z.number().min(0).max(1),
  manualZoom: z.number().min(1).max(2.5),
  keyframes: z.array(cropKeyframeSchema).max(2000),
});

const audioTrackItemSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    assetId: z.string().trim().min(1).max(120),
    kind: z.enum(["music", "sfx"]),
    name: z.string().trim().min(1).max(160),
    url: z.string().optional(),
    from: z.number().int().min(0),
    to: z.number().int().positive(),
    volume: z.number().min(0).max(1.5),
    fadeInFrames: z.number().int().min(0).max(300),
    fadeOutFrames: z.number().int().min(0).max(300),
    autoDuck: z.boolean(),
    duckLevel: z.number().min(0.05).max(0.85),
  })
  .refine((a) => a.to > a.from, {
    message: "Audio track `to` frame must be greater than `from` frame",
  });

const imageOverlayItemSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    assetId: z.string().trim().min(1).max(120),
    name: z.string().trim().min(1).max(160),
    url: z.string().optional(),
    from: z.number().int().min(0),
    to: z.number().int().positive(),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    scale: z.number().min(0.08).max(1.5),
    opacity: z.number().min(0).max(1),
    fadeInFrames: z.number().int().min(0).max(180),
    fadeOutFrames: z.number().int().min(0).max(180),
    kenBurns: z.enum(["none", "zoom-in", "zoom-out", "pan-left", "pan-right"]).optional(),
    brollLabel: z.string().trim().max(80).optional(),
  })
  .refine((img) => img.to > img.from, {
    message: "Image overlay `to` frame must be greater than `from` frame",
  });

const audioMixSchema = z.object({
  speechVolume: z.number().min(0).max(1.5),
  targetLufs: z.union([z.literal(-14), z.literal(-16), z.literal(-23)]),
  voiceEnhance: z.boolean().optional(),
});

const coverConfigSchema = z.object({
  frame: z.number().int().min(0),
  headline: z.string().max(120),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "textColor must be a hex colour"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "accentColor must be a hex colour"),
  positionY: z.number().min(0).max(100),
  scrimOpacity: z.number().min(0).max(1),
});

const brandOverlaySchema = z.object({
  logoAssetId: z.string().trim().max(120).optional(),
  logoUrl: z.string().optional(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  scale: z.number().min(0.05).max(0.6),
  opacity: z.number().min(0).max(1),
  introText: z.string().trim().max(80).optional(),
  outroText: z.string().trim().max(80).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

const bgRemovalSchema = z.object({
  enabled: z.boolean(),
  mode: z.enum(["ai-object", "ai-person", "chroma-key"]),
  replaceType: z.enum(["blur", "solid", "gradient", "image", "transparent"]),
  solidColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  gradientFrom: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  gradientTo: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  blurAmount: z.number().min(2).max(60),
  backgroundAssetId: z.string().trim().max(120).optional(),
  backgroundImageUrl: z.string().optional(),
  feather: z.number().min(0).max(1),
  keyColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  similarity: z.number().min(0.01).max(1),
  smoothness: z.number().min(0).max(1),
  maskVideoKey: z.string().trim().max(300).optional(),
  maskFps: z.number().min(1).max(60).optional(),
  compositedVideoKey: z.string().trim().max(300).optional(),
  compositedVideoUrl: z.string().optional(),
  transparentVideoKey: z.string().trim().max(300).optional(),
  transparentVideoUrl: z.string().optional(),
});

const elementOverlayItemSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    kind: z.enum(["shape", "graphic", "photo", "video", "text"]),
    presetId: z.string().trim().min(1).max(120),
    name: z.string().trim().min(1).max(160),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    scale: z.number().min(0.05).max(1.5),
    rotation: z.number().min(-180).max(180),
    opacity: z.number().min(0).max(1),
    from: z.number().int().min(0),
    to: z.number().int().positive(),
    fadeInFrames: z.number().int().min(0).max(180),
    fadeOutFrames: z.number().int().min(0).max(180),
    color: z.string().trim().max(40).optional(),
    accentColor: z.string().trim().max(40).optional(),
    strokeWidth: z.number().min(0).max(24).optional(),
    assetId: z.string().trim().max(120).optional(),
    url: z.string().optional(),
    blendMode: z.enum(["normal", "screen", "overlay", "multiply"]).optional(),
    layer: z.enum(["behind", "front"]).optional(),
    label: z.string().trim().max(240).optional(),
    fontFamily: z.string().trim().max(80).optional(),
    fontSize: z.number().min(16).max(260).optional(),
    fontWeight: z.number().int().min(100).max(900).optional(),
    textAlign: z.enum(["left", "center", "right"]).optional(),
    letterSpacing: z.number().min(-8).max(32).optional(),
    lineHeight: z.number().min(0.7).max(2.6).optional(),
    textShadow: z.boolean().optional(),
    textBgColor: z.string().trim().max(40).optional(),
  })
  .refine((el) => el.to > el.from, {
    message: "Element `to` frame must be greater than `from` frame",
  });

export const editDocSchema = z.object({
  clipId: z.string().trim().min(1),
  fps: z.literal(30),
  trim: frameRangeSchema,
  segments: z.array(segmentItemSchema).max(200).optional(),
  markers: z.array(markerItemSchema).max(200).optional(),
  crop: cropConfigSchema.optional(),
  bgRemoval: bgRemovalSchema.optional(),
  audioTracks: z.array(audioTrackItemSchema).max(40).optional(),
  imageOverlays: z.array(imageOverlayItemSchema).max(40).optional(),
  elements: z.array(elementOverlayItemSchema).max(60).optional(),
  layerOrder: z.array(z.string().trim().min(1).max(160)).max(250).optional(),
  audioMix: audioMixSchema.optional(),
  cover: coverConfigSchema.optional(),
  skillOverlay: z.string().trim().max(80).nullable().optional(),
  bilingualWords: z.array(wordCueSchema).max(2000).optional(),
  brandOverlay: brandOverlaySchema.optional(),
  words: z.array(wordCueSchema).max(2000),
  subtitleStyle: subtitleStyleSchema,
  effects: z.array(effectItemSchema).max(100),
  colour: colourGradingSchema,
});

export const detectCutsBodySchema = z.object({
  minPauseSec: z.number().min(0.25).max(5).default(0.65),
  padFrames: z.number().int().min(0).max(12).default(2),
  includePauses: z.boolean().default(true),
  includeFillers: z.boolean().default(true),
  customFillers: z.array(z.string().trim().min(1).max(40)).max(50).optional(),
  editDoc: editDocSchema.optional(),
});

export type DetectCutsBody = z.infer<typeof detectCutsBodySchema>;

export const updateClipBodySchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    status: z.enum(["draft", "ready", "exported"]).optional(),
    whyThisMoment: z.string().trim().max(400).optional(),
    caption: z.string().trim().max(2200).optional(),
    hashtags: z
      .array(z.string().trim().min(1).max(60))
      .max(30)
      .optional(),
    editDoc: editDocSchema.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: "Provide at least one field to update",
  });

export type UpdateClipBody = z.infer<typeof updateClipBodySchema>;

export const saveCoverBodySchema = z.union([
  z.object({
    frame: z.number().int().min(0),
    fps: z.number().min(1).max(120).optional(),
  }),
  z.object({
    imageDataUrl: z
      .string()
      .regex(
        /^data:image\/(png|jpeg|webp);base64,/,
        "Cover image must be a base64 PNG, JPEG, or WebP data URL"
      ),
  }),
]);

export type SaveCoverBody = z.infer<typeof saveCoverBodySchema>;

export const generateMetadataBodySchema = z.object({
  language: z.enum(["auto", "en", "hi", "gu"]).default("auto"),
  tone: z.enum(["punchy", "educational", "casual", "professional"]).default("punchy"),
  editDoc: editDocSchema.optional(),
});

export type GenerateMetadataBody = z.infer<typeof generateMetadataBodySchema>;

export const hookAnalysisBodySchema = z.object({
  editDoc: editDocSchema.optional(),
});

export type HookAnalysisBody = z.infer<typeof hookAnalysisBodySchema>;

export const transliterateBodySchema = z.object({
  targetScript: z.enum(["hinglish", "gujlish"]),
  includeEnglishBilingual: z.boolean().default(true),
  detectEmphasis: z.boolean().default(true),
  editDoc: editDocSchema.optional(),
});

export type TransliterateBody = z.infer<typeof transliterateBodySchema>;

export const autoBrollBodySchema = z.object({
  maxClips: z.number().int().min(1).max(4).default(3),
  editDoc: editDocSchema.optional(),
});

export type AutoBrollBody = z.infer<typeof autoBrollBodySchema>;

export const smartSfxBodySchema = z.object({
  editDoc: editDocSchema.optional(),
});

export type SmartSfxBody = z.infer<typeof smartSfxBodySchema>;

export const aiVoiceoverBodySchema = z.object({
  language: z.enum(["en", "hi", "gu"]).default("en"),
  rewriteHook: z.boolean().default(true),
  customScript: z.string().trim().max(1200).optional(),
  voice: z.enum(["alloy", "echo", "fable", "onyx", "nova", "shimmer"]).default("nova"),
  editDoc: editDocSchema.optional(),
});

export type AiVoiceoverBody = z.infer<typeof aiVoiceoverBodySchema>;

export const bgMaskUploadBodySchema = z.object({
  contentType: z.enum(["video/webm", "video/mp4"]).default("video/webm"),
  fileSizeBytes: z.number().int().positive().max(100 * 1024 * 1024),
});

export const applyBgRemovalBodySchema = z.object({
  mode: z.enum(["ai-object", "ai-person", "chroma-key"]),
  replaceType: z.enum(["blur", "solid", "gradient", "image", "transparent"]),
  solidColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#FFFFFF"),
  gradientFrom: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#1E1B4B"),
  gradientTo: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#FF3D77"),
  blurAmount: z.number().min(2).max(60).default(18),
  backgroundAssetId: z.string().trim().max(120).optional(),
  feather: z.number().min(0).max(1).default(0.25),
  keyColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#00FF00"),
  similarity: z.number().min(0.01).max(1).default(0.15),
  smoothness: z.number().min(0).max(1).default(0.08),
  maskVideoKey: z.string().trim().max(300).optional(),
  maskFps: z.number().min(1).max(60).default(10),
});

export type ApplyBgRemovalBody = z.infer<typeof applyBgRemovalBodySchema>;

export const exportTransparentWebmBodySchema = z.object({
  mode: z.enum(["ai-object", "ai-person", "chroma-key"]),
  feather: z.number().min(0).max(1).default(0.25),
  keyColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#00FF00"),
  similarity: z.number().min(0.01).max(1).default(0.15),
  smoothness: z.number().min(0).max(1).default(0.08),
  maskVideoKey: z.string().trim().max(300).optional(),
  maskFps: z.number().min(1).max(60).default(10),
});

export type ExportTransparentWebmBody = z.infer<typeof exportTransparentWebmBodySchema>;
