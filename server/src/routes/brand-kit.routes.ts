import { Router } from "express";
import { z } from "zod";
import { createPresignedReadUrl } from "../config/r2.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { Asset } from "../models/Asset.js";
import { BrandKit, WATERMARK_POSITIONS } from "../models/BrandKit.js";
import { Clip } from "../models/Clip.js";
import { Project } from "../models/Project.js";
import { objectIdSchema } from "../schemas/project.schema.js";
import { syncUserPlanAndCycle } from "../services/plans.js";
import type { ColourGrading, ColourPresetId, SubtitleStylePreset } from "../types/edit-doc.js";

const COLOUR_PRESETS_VALUES: Record<string, Omit<ColourGrading, "preset" | "strength">> = {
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

const WATERMARK_COORDS: Record<
  (typeof WATERMARK_POSITIONS)[number],
  { x: number; y: number }
> = {
  "top-left": { x: 0.14, y: 0.08 },
  "top-right": { x: 0.86, y: 0.08 },
  "bottom-left": { x: 0.14, y: 0.88 },
  "bottom-right": { x: 0.86, y: 0.88 },
};

const brandKitIdParamsSchema = z.object({
  brandKitId: objectIdSchema,
});

const applyProjectParamsSchema = z.object({
  brandKitId: objectIdSchema,
  projectId: objectIdSchema,
});

const brandKitBodySchema = z.object({
  name: z.string().trim().min(2).max(60),
  isDefault: z.boolean().optional(),
  logoAssetId: z.string().trim().max(120).nullable().optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#FF7A45"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#FF3D77"),
  subtitlePreset: z.string().trim().min(2).max(40).default("gradient"),
  subtitleFontSize: z.number().min(20).max(140).default(64),
  subtitleTextColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#F4F4F6"),
  subtitleUppercase: z.boolean().default(false),
  defaultSkillId: z.string().trim().max(80).nullable().optional(),
  colourPreset: z.string().trim().min(2).max(40).default("natural"),
  introText: z.string().trim().max(80).optional().default(""),
  outroText: z.string().trim().max(80).optional().default(""),
  targetLufs: z.union([z.literal(-14), z.literal(-16), z.literal(-23)]).default(-14),
  watermarkPosition: z.enum(WATERMARK_POSITIONS).default("top-right"),
  watermarkOpacity: z.number().min(0.1).max(1).default(0.85),
  watermarkScale: z.number().min(0.08).max(0.4).default(0.16),
});

async function attachLogoUrl<T extends { logoAssetId?: string | null }>(
  kit: T,
  userId: string
): Promise<T & { logoUrl: string | null }> {
  if (!kit.logoAssetId) return { ...kit, logoUrl: null };
  const asset = await Asset.findOne({ _id: kit.logoAssetId, userId, uploaded: true }).lean();
  if (!asset) return { ...kit, logoUrl: null };
  const logoUrl = await createPresignedReadUrl(asset.r2Key, 3600).catch(() => null);
  return { ...kit, logoUrl };
}

export const brandKitRouter = Router();

brandKitRouter.use(requireAuth);

/**
 * GET /api/brand-kits
 */
brandKitRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.userId.toString();
    const kits = await BrandKit.find({ userId }).sort({ isDefault: -1, createdAt: -1 }).lean();
    const hydrated = await Promise.all(kits.map((k) => attachLogoUrl(k, userId)));
    res.json({ brandKits: hydrated });
  })
);

/**
 * POST /api/brand-kits
 */
brandKitRouter.post(
  "/",
  validate({ body: brandKitBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as z.infer<typeof brandKitBodySchema>;
    const user = await syncUserPlanAndCycle(authUser.userId);

    const existingCount = await BrandKit.countDocuments({ userId: authUser.userId });
    if (user.plan !== "pro" && existingCount >= 1) {
      throw new AppError(
        403,
        "PRO_REQUIRED",
        "Free accounts include 1 Brand Kit. Upgrade to Pro in Settings for unlimited client Brand Kits."
      );
    }

    if (body.isDefault) {
      await BrandKit.updateMany({ userId: authUser.userId }, { $set: { isDefault: false } });
    }

    const kit = await BrandKit.create({
      userId: authUser.userId,
      ...body,
      logoAssetId: body.logoAssetId ?? null,
      defaultSkillId: body.defaultSkillId ?? null,
      isDefault: body.isDefault ?? existingCount === 0,
    });

    const hydrated = await attachLogoUrl(kit.toObject(), authUser.userId.toString());
    res.status(201).json({ brandKit: hydrated });
  })
);

/**
 * PATCH /api/brand-kits/:brandKitId
 */
brandKitRouter.patch(
  "/:brandKitId",
  validate({ params: brandKitIdParamsSchema, body: brandKitBodySchema.partial() }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as Partial<z.infer<typeof brandKitBodySchema>>;

    const kit = await BrandKit.findOne({
      _id: req.params.brandKitId,
      userId: authUser.userId,
    });
    if (!kit) {
      throw new AppError(404, "BRAND_KIT_NOT_FOUND", "Brand Kit not found.");
    }

    if (body.isDefault === true) {
      await BrandKit.updateMany(
        { userId: authUser.userId, _id: { $ne: kit._id } },
        { $set: { isDefault: false } }
      );
    }

    Object.assign(kit, body);
    await kit.save();

    const hydrated = await attachLogoUrl(kit.toObject(), authUser.userId.toString());
    res.json({ brandKit: hydrated });
  })
);

/**
 * DELETE /api/brand-kits/:brandKitId
 */
brandKitRouter.delete(
  "/:brandKitId",
  validate({ params: brandKitIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const deleted = await BrandKit.findOneAndDelete({
      _id: req.params.brandKitId,
      userId: req.authUser!.userId,
    }).lean();
    if (!deleted) {
      throw new AppError(404, "BRAND_KIT_NOT_FOUND", "Brand Kit not found.");
    }
    res.json({ deleted: true, id: req.params.brandKitId });
  })
);

/**
 * POST /api/brand-kits/:brandKitId/apply-project/:projectId
 * Applies this Brand Kit across every clip inside the project in one click.
 */
brandKitRouter.post(
  "/:brandKitId/apply-project/:projectId",
  validate({ params: applyProjectParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { brandKitId, projectId } = req.params;

    const [kit, project] = await Promise.all([
      BrandKit.findOne({ _id: brandKitId, userId: authUser.userId }).lean(),
      Project.findOne({ _id: projectId, userId: authUser.userId }).lean(),
    ]);

    if (!kit) throw new AppError(404, "BRAND_KIT_NOT_FOUND", "Brand Kit not found.");
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    const clips = await Clip.find({ projectId, userId: authUser.userId });
    const coords =
      WATERMARK_COORDS[kit.watermarkPosition as (typeof WATERMARK_POSITIONS)[number]] ??
      WATERMARK_COORDS["top-right"];
    const colourValues = COLOUR_PRESETS_VALUES[kit.colourPreset] ?? COLOUR_PRESETS_VALUES.natural;

    for (const clip of clips) {
      const nextDoc = {
        ...clip.editDoc,
        subtitleStyle: {
          ...clip.editDoc.subtitleStyle,
          preset: kit.subtitlePreset as SubtitleStylePreset,
          fontSize: kit.subtitleFontSize,
          accentColor: kit.accentColor,
          textColor: kit.subtitleTextColor,
          uppercase: kit.subtitleUppercase,
        },
        colour: {
          ...clip.editDoc.colour,
          ...colourValues,
          strength: 100,
          preset: (kit.colourPreset in COLOUR_PRESETS_VALUES
            ? kit.colourPreset
            : "natural") as ColourPresetId,
        },
        audioMix: {
          speechVolume: clip.editDoc.audioMix?.speechVolume ?? 1,
          targetLufs: (kit.targetLufs === -16 || kit.targetLufs === -23 ? kit.targetLufs : -14) as
            | -14
            | -16
            | -23,
        },
        skillOverlay: kit.defaultSkillId || clip.editDoc.skillOverlay || null,
        brandOverlay: {
          ...(kit.logoAssetId ? { logoAssetId: kit.logoAssetId } : {}),
          x: coords.x,
          y: coords.y,
          scale: kit.watermarkScale,
          opacity: kit.watermarkOpacity,
          ...(kit.introText ? { introText: kit.introText } : {}),
          ...(kit.outroText ? { outroText: kit.outroText } : {}),
          primaryColor: kit.primaryColor,
          accentColor: kit.accentColor,
        },
      };

      clip.editDoc = nextDoc;
      clip.markModified("editDoc");
      await clip.save();
    }

    res.json({
      appliedCount: clips.length,
      brandKitName: kit.name,
      projectId,
    });
  })
);
