import { Router } from "express";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import {
  aiVoiceoverBodySchema,
  applyBgRemovalBodySchema,
  autoBrollBodySchema,
  bgMaskUploadBodySchema,
  clipIdParamsSchema,
  detectCutsBodySchema,
  editDocSchema,
  exportTransparentWebmBodySchema,
  generateMetadataBodySchema,
  hookAnalysisBodySchema,
  listClipsQuerySchema,
  saveCoverBodySchema,
  smartSfxBodySchema,
  transliterateBodySchema,
  updateClipBodySchema,
  type AiVoiceoverBody,
  type ApplyBgRemovalBody,
  type AutoBrollBody,
  type DetectCutsBody,
  type ExportTransparentWebmBody,
  type GenerateMetadataBody,
  type HookAnalysisBody,
  type SaveCoverBody,
  type SmartSfxBody,
  type TransliterateBody,
  type UpdateClipBody,
} from "../schemas/clip.schema.js";
import { z } from "zod";
import {
  chatRequestBodySchema,
  type ChatRequestBody,
} from "../schemas/chat.schema.js";
import {
  planEditActionsWithLlm,
  validateAndApplyActions,
} from "../services/chat-editor.js";
import { detectPausesAndFillers } from "../services/cleanup-detector.js";
import { generateReelMetadataWithLlm } from "../services/metadata-generator.js";
import { analyzeClipHook } from "../services/hook-analyzer.js";
import { transliterateSubtitles } from "../services/transliterator.js";
import { generateAutoBrollOverlays } from "../services/auto-broll.js";
import { generateSmartSfxTracks } from "../services/smart-sfx.js";
import { generateAiVoiceoverTrack } from "../services/ai-voiceover.js";
import { signEditDocMediaUrls } from "../services/asset-signer.js";
import { consumeCredits, getCreditCosts, refundCredits, syncUserPlanAndCycle } from "../services/plans.js";
import type { EditDoc } from "../types/edit-doc.js";
import {
  compositeBackgroundRemoval,
  extractFilmstripThumbnails,
  cutVerticalCenterCrop,
  extractThumbnailJpg,
  renderTransparentWebmCutout,
} from "../worker/ffmpeg.js";
import { Asset } from "../models/Asset.js";
import { Clip } from "../models/Clip.js";
import { Job } from "../models/Job.js";
import { Project } from "../models/Project.js";
import {
  createPresignedReadUrl,
  createPresignedUploadUrl,
  deleteR2Object,
  downloadR2ObjectToFile,
  uploadFileToR2,
} from "../config/r2.js";
import { enqueueExportJob } from "../worker/queue.js";

/**
 * Attaches short-lived signed R2 GET URLs for `videoUrl`, `thumbnailUrl`, `filmstripUrls`,
 * and every media reference inside `editDoc` (segmentation masks, audio tracks, image overlays).
 */
async function attachSignedClipUrls<
  T extends {
    userId?: unknown;
    videoKey?: string | null;
    thumbnailKey?: string | null;
    coverKey?: string | null;
    filmstripKeys?: string[] | null;
    editDoc?: EditDoc | null;
  }
>(
  clip: T
): Promise<
  T & {
    videoUrl: string | null;
    thumbnailUrl: string | null;
    coverUrl: string | null;
    filmstripUrls: string[];
  }
> {
  const keys = Array.isArray(clip.filmstripKeys) ? clip.filmstripKeys : [];
  const [videoUrl, thumbnailUrl, coverUrl, ...filmstripRaw] = await Promise.all([
    clip.videoKey
      ? createPresignedReadUrl(clip.videoKey, 3600).catch(() => null)
      : Promise.resolve(null),
    clip.thumbnailKey
      ? createPresignedReadUrl(clip.thumbnailKey, 3600).catch(() => null)
      : Promise.resolve(null),
    clip.coverKey
      ? createPresignedReadUrl(clip.coverKey, 3600).catch(() => null)
      : Promise.resolve(null),
    ...keys.map((key) => createPresignedReadUrl(key, 3600).catch(() => null)),
  ]);
  const filmstripUrls = filmstripRaw.filter((u): u is string => typeof u === "string");

  if (clip.editDoc && clip.userId) {
    clip.editDoc = await signEditDocMediaUrls(clip.editDoc, String(clip.userId));
  }

  return { ...clip, videoUrl, thumbnailUrl, coverUrl, filmstripUrls };
}

export const clipRouter = Router();

clipRouter.use(requireAuth);

/**
 * GET /api/clips?projectId=...
 * Lists clips owned by the authenticated user (optionally scoped to one project).
 */
clipRouter.get(
  "/",
  validate({ query: listClipsQuerySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const projectId = req.query.projectId as string | undefined;

    if (projectId) {
      const ownsProject = await Project.exists({
        _id: projectId,
        userId: authUser.userId,
      });
      if (!ownsProject) {
        throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found");
      }
    }

    const filter = {
      userId: authUser.userId,
      ...(projectId ? { projectId } : {}),
    };

    const clips = await Clip.find(filter).sort({ startSec: 1, createdAt: -1 }).lean();
    const signedClips = await Promise.all(clips.map((c) => attachSignedClipUrls(c)));
    res.json({ clips: signedClips });
  })
);

/**
 * GET /api/clips/:clipId
 * Retrieves a single clip (including EditDoc JSON) owned by the authenticated user.
 */
clipRouter.get(
  "/:clipId",
  validate({ params: clipIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const signedClip = await attachSignedClipUrls(clip);
    res.json({ clip: signedClip });
  })
);

/**
 * PATCH /api/clips/:clipId
 * Updates metadata and/or canonical EditDoc JSON on an owned clip.
 */
clipRouter.patch(
  "/:clipId",
  validate({ params: clipIdParamsSchema, body: updateClipBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as UpdateClipBody;

    const update: Record<string, unknown> = {};
    if (body.title !== undefined) update.title = body.title;
    if (body.status !== undefined) update.status = body.status;
    if (body.whyThisMoment !== undefined) update.whyThisMoment = body.whyThisMoment;
    if (body.caption !== undefined) update.caption = body.caption;
    if (body.hashtags !== undefined) {
      update.hashtags = body.hashtags
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t.replace(/\s+/g, "")}`));
    }
    if (body.editDoc !== undefined) {
      update.editDoc = {
        ...body.editDoc,
        clipId: req.params.clipId,
      };
    }

    const clip = await Clip.findOneAndUpdate(
      { _id: req.params.clipId, userId: authUser.userId },
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const signedClip = await attachSignedClipUrls(clip);
    res.json({ clip: signedClip });
  })
);

/**
 * DELETE /api/clips/:clipId
 * Deletes a single clip owned by the authenticated user.
 */
clipRouter.delete(
  "/:clipId",
  validate({ params: clipIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const deleted = await Clip.findOneAndDelete({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();

    if (!deleted) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const sourceProject = await Project.findOne({
      _id: deleted.projectId,
      userId: authUser.userId,
    })
      .select("r2Key")
      .lean();
    const shouldDeleteVideoKey =
      Boolean(deleted.videoKey) && deleted.videoKey !== sourceProject?.r2Key;

    await Promise.allSettled([
      shouldDeleteVideoKey && deleted.videoKey
        ? deleteR2Object(deleted.videoKey)
        : Promise.resolve(),
      deleted.thumbnailKey ? deleteR2Object(deleted.thumbnailKey) : Promise.resolve(),
      deleted.coverKey ? deleteR2Object(deleted.coverKey) : Promise.resolve(),
      ...(deleted.filmstripKeys ?? []).map((key) => deleteR2Object(key)),
      ...(deleted.maskKeys ?? []).map((key) => deleteR2Object(key)),
    ]);

    res.json({ deletedClipId: deleted._id.toString() });
  })
);

const reframeBodySchema = z.object({
  cropCenterX: z.number().min(0).max(1),
  cropCenterY: z.number().min(0).max(1).default(0.5),
});

/**
 * POST /api/clips/:clipId/reframe
 * Re-cuts the 9:16 clip from the original source video using the smoothed face-track or manual crop center.
 */
clipRouter.post(
  "/:clipId/reframe",
  validate({ params: clipIdParamsSchema, body: reframeBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { cropCenterX, cropCenterY } = req.body as z.infer<typeof reframeBodySchema>;

    const clip = await Clip.findOne({ _id: req.params.clipId, userId: authUser.userId });
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const project = await Project.findOne({ _id: clip.projectId, userId: authUser.userId });
    if (!project) {
      throw new AppError(404, "PROJECT_NOT_FOUND", "Source project not found");
    }

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-reframe-${clip._id.toString()}-`));
    const sourcePath = path.join(tempDir, `source-${project.fileName}`);
    const outClipPath = path.join(tempDir, "clip.mp4");
    const outThumbPath = path.join(tempDir, "thumb.jpg");
    const stripDir = path.join(tempDir, "strip");

    try {
      await downloadR2ObjectToFile(project.r2Key, sourcePath);
      await cutVerticalCenterCrop(
        sourcePath,
        outClipPath,
        clip.startSec,
        clip.endSec,
        cropCenterX,
        cropCenterY
      );
      await extractThumbnailJpg(outClipPath, outThumbPath).catch(() => undefined);
      const localStrip = await extractFilmstripThumbnails(
        outClipPath,
        stripDir,
        Math.max(1, clip.durationSec),
        10
      ).catch(() => [] as string[]);

      const r2ClipKey =
        clip.videoKey && clip.videoKey !== project.r2Key
          ? clip.videoKey
          : `clips/${authUser.userId.toString()}/${project._id.toString()}/${clip._id.toString()}.mp4`;
      const r2ThumbKey =
        clip.thumbnailKey ?? `clips/${authUser.userId.toString()}/${project._id.toString()}/${clip._id.toString()}.jpg`;

      await uploadFileToR2(outClipPath, r2ClipKey, "video/mp4");
      await uploadFileToR2(outThumbPath, r2ThumbKey, "image/jpeg").catch(() => undefined);

      const filmstripKeys: string[] = [];
      for (let i = 0; i < localStrip.length; i++) {
        const key = `clips/${authUser.userId.toString()}/${project._id.toString()}/${clip._id.toString()}/strip/frame-${String(i + 1).padStart(2, "0")}.jpg`;
        await uploadFileToR2(localStrip[i]!, key, "image/jpeg");
        filmstripKeys.push(key);
      }

      clip.videoKey = r2ClipKey;
      clip.thumbnailKey = r2ThumbKey;
      if (filmstripKeys.length > 0) clip.filmstripKeys = filmstripKeys;
      await clip.save();

      const signedClip = await attachSignedClipUrls(clip.toObject());
      res.json({ clip: signedClip });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  })
);

const segmentationMaskBodySchema = z.object({
  effectId: z.string().trim().min(1).max(120),
  imageDataUrl: z
    .string()
    .regex(/^data:image\/(png|webp);base64,/, "Mask must be a base64 PNG or WebP data URL"),
});

/**
 * POST /api/clips/:clipId/segmentation-mask
 * Persists a real MediaPipe foreground person cutout PNG to Cloudflare R2 and links its `maskKey`
 * on the effect inside `EditDoc` so preview and `@remotion/renderer` export match identically.
 */
clipRouter.post(
  "/:clipId/segmentation-mask",
  validate({ params: clipIdParamsSchema, body: segmentationMaskBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { effectId, imageDataUrl } = req.body as z.infer<typeof segmentationMaskBodySchema>;

    const clip = await Clip.findOne({ _id: req.params.clipId, userId: authUser.userId });
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const match = imageDataUrl.match(/^data:(image\/(?:png|webp));base64,(.+)$/);
    if (!match || !match[1] || !match[2]) {
      throw new AppError(400, "INVALID_MASK_IMAGE", "Malformed mask image payload");
    }

    const mimeType = match[1];
    const ext = mimeType === "image/webp" ? "webp" : "png";
    const buffer = Buffer.from(match[2], "base64");

    if (buffer.length === 0 || buffer.length > 12 * 1024 * 1024) {
      throw new AppError(400, "INVALID_MASK_SIZE", "Mask image must be between 1 byte and 12 MB");
    }

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-mask-${clip._id.toString()}-`));
    const safeEffectId = effectId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const localMaskPath = path.join(tempDir, `${safeEffectId}.${ext}`);
    const maskKey = `clips/${authUser.userId.toString()}/${clip.projectId.toString()}/${clip._id.toString()}/masks/${safeEffectId}.${ext}`;

    try {
      await fs.writeFile(localMaskPath, buffer);
      await uploadFileToR2(localMaskPath, maskKey, mimeType);

      const maskKeys = new Set(clip.maskKeys ?? []);
      maskKeys.add(maskKey);
      clip.maskKeys = Array.from(maskKeys);

      clip.editDoc = {
        ...clip.editDoc,
        effects: clip.editDoc.effects.map((fx) =>
          fx.id === effectId ? { ...fx, params: { ...fx.params, maskKey } } : fx
        ),
      };
      await clip.save();

      const maskUrl = await createPresignedReadUrl(maskKey, 3600);
      res.json({ maskKey, maskUrl });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  })
);

/**
 * POST /api/clips/:clipId/detect-cuts
 * Deterministically detects long pauses and filler words using real EditDoc word timestamps.
 */
clipRouter.post(
  "/:clipId/detect-cuts",
  validate({ params: clipIdParamsSchema, body: detectCutsBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as DetectCutsBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const doc = body.editDoc ?? clip.editDoc;
    const result = detectPausesAndFillers(doc, {
      minPauseSec: body.minPauseSec,
      padFrames: body.padFrames,
      includePauses: body.includePauses,
      includeFillers: body.includeFillers,
      customFillers: body.customFillers,
    });

    res.json(result);
  })
);

/**
 * POST /api/clips/:clipId/thumbnails
 * Generates real FFmpeg filmstrip thumbnails from the clip on R2, stores keys,
 * cleans up temp files, and returns freshly signed `filmstripUrls`.
 */
clipRouter.post(
  "/:clipId/thumbnails",
  validate({ params: clipIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    if (!clip.videoKey) {
      throw new AppError(400, "NO_VIDEO_ASSET", "Clip does not have a source video file on R2");
    }

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-strip-${clip._id.toString()}-`));
    const localVideo = path.join(tempDir, "clip.mp4");
    const stripDir = path.join(tempDir, "strip");

    try {
      await downloadR2ObjectToFile(clip.videoKey, localVideo);
      const localPaths = await extractFilmstripThumbnails(
        localVideo,
        stripDir,
        Math.max(1, clip.durationSec),
        10
      );

      const newKeys: string[] = [];
      for (let i = 0; i < localPaths.length; i++) {
        const key = `clips/${authUser.userId.toString()}/${clip.projectId.toString()}/${clip._id.toString()}/strip/frame-${String(i + 1).padStart(2, "0")}.jpg`;
        await uploadFileToR2(localPaths[i]!, key, "image/jpeg");
        newKeys.push(key);
      }

      clip.filmstripKeys = newKeys;
      await clip.save();

      const signed = await Promise.all(
        newKeys.map((key) => createPresignedReadUrl(key, 3600))
      );

      res.json({ filmstripUrls: signed });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  })
);

/**
 * POST /api/clips/:clipId/cover
 * Picks a cover frame from the clip video via FFmpeg (`{ frame, fps? }`) OR saves an edited
 * cover canvas image (`{ imageDataUrl }`) directly to Cloudflare R2.
 */
clipRouter.post(
  "/:clipId/cover",
  validate({ params: clipIdParamsSchema, body: saveCoverBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as SaveCoverBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const previousCoverKey = clip.coverKey ?? null;
    const stamp = Date.now();
    const tempDir = await fs.mkdtemp(
      path.join(os.tmpdir(), `reelcraft-cover-${clip._id.toString()}-`)
    );

    try {
      let coverKey: string;

      if ("imageDataUrl" in body) {
        const match = body.imageDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
        if (!match || !match[1] || !match[2]) {
          throw new AppError(400, "INVALID_COVER_IMAGE", "Malformed cover image payload");
        }
        const mimeType = match[1];
        const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
        const buffer = Buffer.from(match[2], "base64");
        if (buffer.length === 0 || buffer.length > 12 * 1024 * 1024) {
          throw new AppError(
            400,
            "INVALID_COVER_SIZE",
            "Cover image must be between 1 byte and 12 MB"
          );
        }

        const localCover = path.join(tempDir, `cover.${ext}`);
        coverKey = `clips/${authUser.userId.toString()}/${clip.projectId.toString()}/${clip._id.toString()}/cover-${stamp}.${ext}`;
        await fs.writeFile(localCover, buffer);
        await uploadFileToR2(localCover, coverKey, mimeType);
      } else {
        if (!clip.videoKey) {
          throw new AppError(400, "NO_VIDEO_ASSET", "Clip does not have a source video file on R2");
        }

        const fps = body.fps ?? clip.editDoc.fps ?? 30;
        const maxSec = Math.max(0, (clip.durationSec || 1) - 0.05);
        const timeSec = Math.min(Math.max(0, body.frame / fps), maxSec);

        const localVideo = path.join(tempDir, "clip.mp4");
        const localCover = path.join(tempDir, "cover.jpg");
        coverKey = `clips/${authUser.userId.toString()}/${clip.projectId.toString()}/${clip._id.toString()}/cover-${stamp}.jpg`;

        await downloadR2ObjectToFile(clip.videoKey, localVideo);
        await extractThumbnailJpg(localVideo, localCover, timeSec);
        await uploadFileToR2(localCover, coverKey, "image/jpeg");

        const existingCover = clip.editDoc.cover ?? {
          frame: 0,
          headline: "",
          textColor: "#FFFFFF",
          accentColor: "#FF7A45",
          positionY: 72,
          scrimOpacity: 0.45,
        };
        clip.editDoc = {
          ...clip.editDoc,
          cover: {
            ...existingCover,
            frame: body.frame,
          },
        };
      }

      clip.coverKey = coverKey;
      await clip.save();

      if (previousCoverKey && previousCoverKey !== coverKey) {
        await deleteR2Object(previousCoverKey).catch(() => undefined);
      }

      const coverUrl = await createPresignedReadUrl(coverKey, 3600);
      res.json({ coverKey, coverUrl });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  })
);

/**
 * POST /api/clips/:clipId/generate-metadata
 * Generates real title, caption, and hashtags from the clip's transcript words via LLM.
 */
clipRouter.post(
  "/:clipId/generate-metadata",
  validate({ params: clipIdParamsSchema, body: generateMetadataBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as GenerateMetadataBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const result = await generateReelMetadataWithLlm({
      editDoc: body.editDoc ? { ...body.editDoc, clipId: clip._id.toString() } : clip.editDoc,
      currentTitle: clip.title,
      language: body.language,
      tone: body.tone,
    });

    res.json(result);
  })
);

/**
 * POST /api/clips/:clipId/chat
 * Sends user message (English, Hindi, or Gujarati), EditDoc summary, and allowed actions to the LLM.
 * Validates every returned action with Zod, applies valid ones deterministically (never runs code),
 * persists the updated EditDoc, and returns a short summary.
 */
clipRouter.post(
  "/:clipId/chat",
  validate({ params: clipIdParamsSchema, body: chatRequestBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as ChatRequestBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const baseDoc = body.editDoc
      ? { ...body.editDoc, clipId: clip._id.toString() }
      : clip.editDoc;

    const planned = await planEditActionsWithLlm({
      message: body.message,
      editDoc: baseDoc,
      currentFrame: body.currentFrame ?? baseDoc.trim.from,
    });

    const { nextDoc, appliedActions, rejectedCount } = validateAndApplyActions(
      baseDoc,
      planned.actions
    );

    clip.editDoc = nextDoc;
    await clip.save();

    res.json({
      summary: planned.summary,
      actions: appliedActions,
      rejectedCount,
      editDoc: nextDoc,
    });
  })
);

const exportClipBodySchema = z
  .object({
    editDoc: editDocSchema.optional(),
    aspectRatio: z.enum(["9:16", "1:1", "4:5", "16:9"]).optional(),
    quality: z.enum(["1080p", "4k"]).optional(),
    fps: z.union([z.literal(30), z.literal(60)]).optional(),
  })
  .optional();

/**
 * POST /api/clips/:clipId/export
 * Enqueues a multi-aspect Remotion export job with BullMQ priority lanes (Pro=1, Free=10)
 * and watermark-free HD/4K 60fps for Pro users.
 */
clipRouter.post(
  "/:clipId/export",
  validate({ params: clipIdParamsSchema, body: exportClipBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as
      | {
          editDoc?: typeof editDocSchema._type;
          aspectRatio?: "9:16" | "1:1" | "4:5" | "16:9";
          quality?: "1080p" | "4k";
          fps?: 30 | 60;
        }
      | undefined;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const user = await syncUserPlanAndCycle(authUser.userId);
    const isPro = user.plan === "pro";

    const aspectRatio = body?.aspectRatio ?? "9:16";
    const quality = isPro && body?.quality === "4k" ? "4k" : "1080p";
    const fps = isPro && body?.fps === 60 ? 60 : 30;
    const showWatermark = !isPro;
    const priority = isPro ? 1 : 10;

    // Persist latest validated EditDoc right before rendering
    if (body?.editDoc) {
      clip.editDoc = {
        ...body.editDoc,
        clipId: clip._id.toString(),
      };
      await clip.save();
    }

    // Enforce export credits atomically on the server
    const exportCreditCost = getCreditCosts().exportClip;
    await consumeCredits(authUser.userId, exportCreditCost, "export this reel");

    let job;
    let queuePosition: number;
    try {
      job = await Job.create({
        userId: authUser.userId,
        projectId: clip.projectId,
        clipId: clip._id,
        type: "export_clip",
        status: "queued",
        step: "bundling",
        progress: 0,
        message: isPro
          ? `Priority lane · Queued for ${aspectRatio} ${quality} ${fps}fps export`
          : `Queued for ${aspectRatio} ${quality} ${fps}fps export`,
      });

      const enqueued = await enqueueExportJob({
        jobDocId: job._id.toString(),
        projectId: clip.projectId.toString(),
        clipId: clip._id.toString(),
        userId: authUser.userId.toString(),
        aspectRatio,
        quality,
        fps,
        showWatermark,
        priority,
      });
      queuePosition = enqueued.queuePosition;
    } catch (err) {
      await refundCredits(authUser.userId, exportCreditCost);
      throw err;
    }

    res.status(202).json({
      job,
      queuePosition,
      priorityLane: isPro ? "priority" : "standard",
      resolved: { aspectRatio, quality, fps, showWatermark },
    });
  })
);

/**
 * POST /api/clips/:clipId/hook-analysis
 * Computes & persists a 0-100 Viral Hook Score + 3 AI first-3-seconds hook rewrites.
 */
clipRouter.post(
  "/:clipId/hook-analysis",
  validate({ params: clipIdParamsSchema, body: hookAnalysisBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as HookAnalysisBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const docToAnalyze: EditDoc = body?.editDoc
      ? { ...body.editDoc, clipId: clip._id.toString() }
      : clip.editDoc;

    const analysis = await analyzeClipHook({
      editDoc: docToAnalyze,
      title: clip.title,
    });

    clip.set("hookAnalysis", {
      ...analysis,
      analyzedAt: new Date(analysis.analyzedAt),
    });
    await clip.save();

    res.json({ hookAnalysis: analysis });
  })
);

/**
 * POST /api/clips/:clipId/transliterate
 * Converts Devanagari/Gujarati captions to Romanized Hinglish/Gujlish while preserving exact timing,
 * optionally generating aligned English bilingual lines and smart emphasis words.
 */
clipRouter.post(
  "/:clipId/transliterate",
  validate({ params: clipIdParamsSchema, body: transliterateBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as TransliterateBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const docToConvert: EditDoc = body.editDoc
      ? { ...body.editDoc, clipId: clip._id.toString() }
      : clip.editDoc;

    const result = await transliterateSubtitles({
      editDoc: docToConvert,
      targetScript: body.targetScript,
      includeEnglishBilingual: body.includeEnglishBilingual,
      detectEmphasis: body.detectEmphasis,
    });

    res.json(result);
  })
);

/**
 * POST /api/clips/:clipId/auto-broll
 * Atomically charges credits (with refund on error), detects key visual moments,
 * generates 9:16 B-roll images via the configured image provider, stores them as Assets,
 * and returns timeline-synced ImageOverlayItems with Ken Burns motion.
 */
clipRouter.post(
  "/:clipId/auto-broll",
  validate({ params: clipIdParamsSchema, body: autoBrollBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as AutoBrollBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const cost = getCreditCosts().autoBroll;
    await consumeCredits(authUser.userId, cost, "generate AI B-roll overlays");

    const sourceDoc: EditDoc = body.editDoc
      ? { ...body.editDoc, clipId: clip._id.toString() }
      : clip.editDoc;

    try {
      const generated = await generateAutoBrollOverlays({
        userId: authUser.userId.toString(),
        clipId: clip._id.toString(),
        editDoc: sourceDoc,
        maxClips: body.maxClips,
      });

      res.status(201).json({
        overlays: generated.overlays,
        momentsCount: generated.momentsCount,
        creditsCharged: cost,
      });
    } catch (err) {
      await refundCredits(authUser.userId, cost);
      throw err;
    }
  })
);

/**
 * POST /api/clips/:clipId/smart-sfx
 * Synthesizes clean Whoosh / Pop / Riser WAV SFX via FFmpeg, caches them as reusable Assets,
 * and returns AudioTrackItem placements synced to the hook and effect transitions.
 */
clipRouter.post(
  "/:clipId/smart-sfx",
  validate({ params: clipIdParamsSchema, body: smartSfxBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as SmartSfxBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const sourceDoc: EditDoc = body.editDoc
      ? { ...body.editDoc, clipId: clip._id.toString() }
      : clip.editDoc;

    const result = await generateSmartSfxTracks({
      userId: authUser.userId.toString(),
      clipId: clip._id.toString(),
      editDoc: sourceDoc,
    });

    res.status(201).json(result);
  })
);

/**
 * POST /api/clips/:clipId/ai-voiceover
 * Rewrites/translates the clip script in EN/HI/GU, generates realistic TTS narration MP3,
 * stores it in R2 as an Asset, and returns a timeline-ready AudioTrackItem.
 */
clipRouter.post(
  "/:clipId/ai-voiceover",
  validate({ params: clipIdParamsSchema, body: aiVoiceoverBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as AiVoiceoverBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const cost = getCreditCosts().generateImage;
    await consumeCredits(authUser.userId, cost, "generate an AI voiceover");

    const sourceDoc: EditDoc = body.editDoc
      ? { ...body.editDoc, clipId: clip._id.toString() }
      : clip.editDoc;

    try {
      const result = await generateAiVoiceoverTrack({
        userId: authUser.userId.toString(),
        clipId: clip._id.toString(),
        editDoc: sourceDoc,
        language: body.language,
        rewriteHook: body.rewriteHook,
        customScript: body.customScript,
        voice: body.voice,
      });

      res.status(201).json({
        ...result,
        creditsCharged: cost,
      });
    } catch (err) {
      await refundCredits(authUser.userId, cost);
      throw err;
    }
  })
);

/**
 * POST /api/clips/:clipId/bg-mask-upload
 * Returns a presigned R2/Supabase PUT URL for uploading a browser-generated
 * grayscale segmentation mask video (`video/webm` or `video/mp4`).
 */
clipRouter.post(
  "/:clipId/bg-mask-upload",
  validate({ params: clipIdParamsSchema, body: bgMaskUploadBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as z.infer<typeof bgMaskUploadBodySchema>;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    const ext = body.contentType === "video/mp4" ? "mp4" : "webm";
    const key = `clips/${authUser.userId.toString()}/${clip.projectId.toString()}/${clip._id.toString()}/bg-mask-${Date.now()}.${ext}`;
    const { uploadUrl, expiresInSec } = await createPresignedUploadUrl({
      key,
      contentType: body.contentType,
      contentLength: body.fileSizeBytes,
    });

    res.status(201).json({
      key,
      uploadUrl,
      expiresInSec,
      contentType: body.contentType,
    });
  })
);

/**
 * POST /api/clips/:clipId/remove-background
 * Non-destructively removes/replaces the clip video background using FFmpeg:
 * - AI modes (`ai-object` / `ai-person`) composite using the uploaded grayscale mask WebM.
 * - `chroma-key` mode keys out a solid/green screen color directly in FFmpeg.
 * Original `clip.videoKey` and `project.r2Key` are never modified.
 */
clipRouter.post(
  "/:clipId/remove-background",
  validate({ params: clipIdParamsSchema, body: applyBgRemovalBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as ApplyBgRemovalBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }
    if (!clip.videoKey) {
      throw new AppError(400, "NO_VIDEO_ASSET", "Clip has no source video file.");
    }

    const userPrefix = `clips/${authUser.userId.toString()}/${clip.projectId.toString()}/${clip._id.toString()}/`;
    const activeMaskKey = body.maskVideoKey ?? clip.editDoc.bgRemoval?.maskVideoKey;

    if (body.mode !== "chroma-key") {
      if (!activeMaskKey || !activeMaskKey.startsWith(userPrefix)) {
        throw new AppError(
          400,
          "MASK_REQUIRED",
          "A valid segmentation mask video must be uploaded for AI background removal."
        );
      }
    }

    let bgAssetR2Key: string | undefined;
    if (body.replaceType === "image") {
      if (!body.backgroundAssetId) {
        throw new AppError(400, "BG_IMAGE_REQUIRED", "Select a background image from Media Library.");
      }
      const asset = await Asset.findOne({
        _id: body.backgroundAssetId,
        userId: authUser.userId,
        kind: "image",
        uploaded: true,
      }).lean();
      if (!asset) {
        throw new AppError(404, "ASSET_NOT_FOUND", "Selected background image was not found.");
      }
      bgAssetR2Key = asset.r2Key;
    }

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `rc-bg-${clip._id.toString()}-`));
    const srcVideoPath = path.join(tempDir, "source.mp4");
    const maskExt = activeMaskKey?.endsWith(".mp4") ? "mp4" : "webm";
    const maskVideoPath = path.join(tempDir, `mask.${maskExt}`);
    const bgImagePath = path.join(tempDir, "bg-image");
    const outVideoPath = path.join(tempDir, "composited.mp4");
    const outAlphaPath = path.join(tempDir, "transparent.webm");

    const previousCompositedKey = clip.editDoc.bgRemoval?.compositedVideoKey;
    const previousTransparentKey = clip.editDoc.bgRemoval?.transparentVideoKey;
    const previousMaskKey = clip.editDoc.bgRemoval?.maskVideoKey;
    const stamp = Date.now();
    const newCompositedKey = `${userPrefix}bg-composited-${stamp}.mp4`;
    const newTransparentKey = `${userPrefix}bg-transparent-${stamp}.webm`;

    try {
      const downloads: Array<Promise<void>> = [
        downloadR2ObjectToFile(clip.videoKey, srcVideoPath),
      ];
      if (body.mode !== "chroma-key" && activeMaskKey) {
        downloads.push(downloadR2ObjectToFile(activeMaskKey, maskVideoPath));
      }
      if (bgAssetR2Key) {
        downloads.push(downloadR2ObjectToFile(bgAssetR2Key, bgImagePath));
      }
      await Promise.all(downloads);

      await compositeBackgroundRemoval({
        inputVideoPath: srcVideoPath,
        outputVideoPath: outVideoPath,
        mode: body.mode,
        replaceType: body.replaceType,
        solidColor: body.solidColor,
        gradientFrom: body.gradientFrom,
        gradientTo: body.gradientTo,
        blurAmount: body.blurAmount,
        feather: body.feather,
        keyColor: body.keyColor,
        similarity: body.similarity,
        smoothness: body.smoothness,
        maskVideoPath: body.mode !== "chroma-key" ? maskVideoPath : undefined,
        maskFps: body.maskFps,
        backgroundImagePath: bgAssetR2Key ? bgImagePath : undefined,
      });

      // Also generate a true alpha foreground cutout so shapes/overlays placed behind
      // the subject appear behind the person/product while captions stay on top.
      let savedTransparentKey: string | undefined = previousTransparentKey;
      let alphaWarning: string | undefined;
      try {
        await renderTransparentWebmCutout({
          inputVideoPath: srcVideoPath,
          outputWebmPath: outAlphaPath,
          mode: body.mode,
          feather: body.feather,
          keyColor: body.keyColor,
          similarity: body.similarity,
          smoothness: body.smoothness,
          maskVideoPath: body.mode !== "chroma-key" ? maskVideoPath : undefined,
          maskFps: body.maskFps,
        });
        await uploadFileToR2(outAlphaPath, newTransparentKey, "video/webm");
        savedTransparentKey = newTransparentKey;
      } catch (alphaErr) {
        alphaWarning =
          alphaErr instanceof Error ? alphaErr.message : "Could not render transparent subject cutout.";
        console.warn("[bg-removal] Could not render alpha subject cutout:", alphaErr);
      }

      await uploadFileToR2(outVideoPath, newCompositedKey, "video/mp4");

      const nextMaskKey = body.mode !== "chroma-key" ? activeMaskKey : previousMaskKey;
      const nextMaskKeys = new Set(clip.maskKeys ?? []);
      nextMaskKeys.add(newCompositedKey);
      if (savedTransparentKey) nextMaskKeys.add(savedTransparentKey);
      if (nextMaskKey) nextMaskKeys.add(nextMaskKey);
      if (previousCompositedKey && previousCompositedKey !== newCompositedKey) {
        nextMaskKeys.delete(previousCompositedKey);
      }
      if (previousTransparentKey && savedTransparentKey && previousTransparentKey !== savedTransparentKey) {
        nextMaskKeys.delete(previousTransparentKey);
      }

      let nextLayerOrder = clip.editDoc.layerOrder;
      if (savedTransparentKey && Array.isArray(nextLayerOrder) && nextLayerOrder.length > 0) {
        const cleaned = nextLayerOrder.filter((k) => k !== "sys:subject");
        const firstOverlayIdx = cleaned.findIndex(
          (k) =>
            k.startsWith("el:") ||
            k.startsWith("img:") ||
            k.startsWith("fx:") ||
            k === "sys:hud" ||
            k === "sys:skill"
        );
        const insertIdx = firstOverlayIdx >= 0 ? firstOverlayIdx : cleaned.length;
        cleaned.splice(insertIdx, 0, "sys:subject");
        nextLayerOrder = cleaned;
      }

      clip.maskKeys = Array.from(nextMaskKeys);
      clip.editDoc = {
        ...clip.editDoc,
        ...(nextLayerOrder ? { layerOrder: nextLayerOrder } : {}),
        bgRemoval: {
          enabled: true,
          mode: body.mode,
          replaceType: body.replaceType,
          solidColor: body.solidColor,
          gradientFrom: body.gradientFrom,
          gradientTo: body.gradientTo,
          blurAmount: body.blurAmount,
          backgroundAssetId: body.replaceType === "image" ? body.backgroundAssetId : undefined,
          feather: body.feather,
          keyColor: body.keyColor,
          similarity: body.similarity,
          smoothness: body.smoothness,
          maskVideoKey: nextMaskKey,
          maskFps: body.mode !== "chroma-key" ? body.maskFps : clip.editDoc.bgRemoval?.maskFps,
          compositedVideoKey: newCompositedKey,
          transparentVideoKey: savedTransparentKey,
        },
      };
      clip.markModified("editDoc");
      await clip.save();

      if (previousCompositedKey && previousCompositedKey !== newCompositedKey) {
        await deleteR2Object(previousCompositedKey).catch(() => undefined);
      }
      if (previousTransparentKey && savedTransparentKey && previousTransparentKey !== savedTransparentKey) {
        await deleteR2Object(previousTransparentKey).catch(() => undefined);
      }

      const signedClip = await attachSignedClipUrls(clip.toObject());
      res.json({ clip: signedClip, ...(alphaWarning ? { alphaWarning } : {}) });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  })
);

/**
 * DELETE /api/clips/:clipId/remove-background
 * Non-destructively disables background removal and restores the original clip video.
 */
clipRouter.delete(
  "/:clipId/remove-background",
  validate({ params: clipIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

    if (clip.editDoc.bgRemoval) {
      const removedTransparentKey = clip.editDoc.bgRemoval.transparentVideoKey;
      clip.editDoc = {
        ...clip.editDoc,
        layerOrder: clip.editDoc.layerOrder?.filter((k) => k !== "sys:subject"),
        bgRemoval: {
          ...clip.editDoc.bgRemoval,
          enabled: false,
          transparentVideoKey: undefined,
        },
      };
      if (removedTransparentKey) {
        clip.maskKeys = (clip.maskKeys ?? []).filter((k) => k !== removedTransparentKey);
      }
      clip.markModified("editDoc");
      await clip.save();
    }

    const signedClip = await attachSignedClipUrls(clip.toObject());
    res.json({ clip: signedClip });
  })
);

/**
 * POST /api/clips/:clipId/export-transparent-webm
 * Renders a TRUE transparent alpha-channel WebM (VP9 `yuva420p`) cutout and returns
 * a freshly signed download URL so creators can import it into Premiere, CapCut, DaVinci,
 * After Effects, or websites with genuine transparency.
 */
clipRouter.post(
  "/:clipId/export-transparent-webm",
  validate({ params: clipIdParamsSchema, body: exportTransparentWebmBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as ExportTransparentWebmBody;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }
    if (!clip.videoKey) {
      throw new AppError(400, "NO_VIDEO_ASSET", "Clip has no source video file.");
    }

    const userPrefix = `clips/${authUser.userId.toString()}/${clip.projectId.toString()}/${clip._id.toString()}/`;
    const activeMaskKey = body.maskVideoKey ?? clip.editDoc.bgRemoval?.maskVideoKey;
    if (body.mode !== "chroma-key" && (!activeMaskKey || !activeMaskKey.startsWith(userPrefix))) {
      throw new AppError(
        400,
        "MASK_REQUIRED",
        "A valid segmentation mask video must be uploaded for AI transparent export."
      );
    }

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `rc-alpha-${clip._id.toString()}-`));
    const srcVideoPath = path.join(tempDir, "source.mp4");
    const maskExt = activeMaskKey?.endsWith(".mp4") ? "mp4" : "webm";
    const maskVideoPath = path.join(tempDir, `mask.${maskExt}`);
    const outWebmPath = path.join(tempDir, "transparent.webm");

    const previousTransparentKey = clip.editDoc.bgRemoval?.transparentVideoKey;
    const newTransparentKey = `${userPrefix}bg-transparent-${Date.now()}.webm`;

    try {
      const downloads: Array<Promise<void>> = [
        downloadR2ObjectToFile(clip.videoKey, srcVideoPath),
      ];
      if (body.mode !== "chroma-key" && activeMaskKey) {
        downloads.push(downloadR2ObjectToFile(activeMaskKey, maskVideoPath));
      }
      await Promise.all(downloads);

      await renderTransparentWebmCutout({
        inputVideoPath: srcVideoPath,
        outputWebmPath: outWebmPath,
        mode: body.mode,
        feather: body.feather,
        keyColor: body.keyColor,
        similarity: body.similarity,
        smoothness: body.smoothness,
        maskVideoPath: body.mode !== "chroma-key" ? maskVideoPath : undefined,
        maskFps: body.maskFps,
      });

      await uploadFileToR2(outWebmPath, newTransparentKey, "video/webm");

      const nextMaskKeys = new Set(clip.maskKeys ?? []);
      nextMaskKeys.add(newTransparentKey);
      if (activeMaskKey && body.mode !== "chroma-key") nextMaskKeys.add(activeMaskKey);
      if (previousTransparentKey && previousTransparentKey !== newTransparentKey) {
        nextMaskKeys.delete(previousTransparentKey);
      }

      const prevBg = clip.editDoc.bgRemoval;
      let nextLayerOrder = clip.editDoc.layerOrder;
      if (Array.isArray(nextLayerOrder) && nextLayerOrder.length > 0) {
        const cleaned = nextLayerOrder.filter((k) => k !== "sys:subject");
        const firstOverlayIdx = cleaned.findIndex(
          (k) =>
            k.startsWith("el:") ||
            k.startsWith("img:") ||
            k.startsWith("fx:") ||
            k === "sys:hud" ||
            k === "sys:skill"
        );
        const insertIdx = firstOverlayIdx >= 0 ? firstOverlayIdx : cleaned.length;
        cleaned.splice(insertIdx, 0, "sys:subject");
        nextLayerOrder = cleaned;
      }

      clip.maskKeys = Array.from(nextMaskKeys);
      clip.editDoc = {
        ...clip.editDoc,
        ...(nextLayerOrder ? { layerOrder: nextLayerOrder } : {}),
        bgRemoval: {
          enabled: prevBg?.enabled ?? false,
          mode: body.mode,
          replaceType: prevBg?.enabled ? prevBg.replaceType : "transparent",
          solidColor: prevBg?.solidColor ?? "#FFFFFF",
          gradientFrom: prevBg?.gradientFrom ?? "#0F172A",
          gradientTo: prevBg?.gradientTo ?? "#312E81",
          blurAmount: prevBg?.blurAmount ?? 18,
          backgroundAssetId: prevBg?.backgroundAssetId,
          feather: body.feather,
          keyColor: body.keyColor,
          similarity: body.similarity,
          smoothness: body.smoothness,
          maskVideoKey: body.mode !== "chroma-key" ? activeMaskKey : prevBg?.maskVideoKey,
          maskFps: body.mode !== "chroma-key" ? body.maskFps : prevBg?.maskFps,
          compositedVideoKey: prevBg?.compositedVideoKey,
          transparentVideoKey: newTransparentKey,
        },
      };
      clip.markModified("editDoc");
      await clip.save();

      if (previousTransparentKey && previousTransparentKey !== newTransparentKey) {
        await deleteR2Object(previousTransparentKey).catch(() => undefined);
      }

      const downloadUrl = await createPresignedReadUrl(newTransparentKey, 3600);
      const safeTitle =
        clip.title.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "reel";
      const signedClip = await attachSignedClipUrls(clip.toObject());

      res.json({
        clip: signedClip,
        downloadUrl,
        fileName: `${safeTitle}-transparent.webm`,
      });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  })
);
