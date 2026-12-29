import { Router } from "express";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import {
  clipIdParamsSchema,
  detectCutsBodySchema,
  editDocSchema,
  generateMetadataBodySchema,
  listClipsQuerySchema,
  saveCoverBodySchema,
  updateClipBodySchema,
  type DetectCutsBody,
  type GenerateMetadataBody,
  type SaveCoverBody,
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
import { signEditDocMediaUrls } from "../services/asset-signer.js";
import { consumeCredits, getCreditCosts, refundCredits } from "../services/plans.js";
import type { EditDoc } from "../types/edit-doc.js";
import { extractFilmstripThumbnails, cutVerticalCenterCrop, extractThumbnailJpg } from "../worker/ffmpeg.js";
import { Clip } from "../models/Clip.js";
import { Job } from "../models/Job.js";
import { Project } from "../models/Project.js";
import {
  createPresignedReadUrl,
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

    await Promise.allSettled([
      deleted.videoKey ? deleteR2Object(deleted.videoKey) : Promise.resolve(),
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
        clip.videoKey ?? `clips/${authUser.userId.toString()}/${project._id.toString()}/${clip._id.toString()}.mp4`;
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
  })
  .optional();

/**
 * POST /api/clips/:clipId/export
 * Enqueues a 1080×1920 Remotion export job using the saved EditDoc JSON.
 * Returns the Job record and its current 1-based queue position.
 */
clipRouter.post(
  "/:clipId/export",
  validate({ params: clipIdParamsSchema, body: exportClipBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as { editDoc?: typeof editDocSchema._type } | undefined;

    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    });

    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found");
    }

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
        message: "Queued for 1080×1920 Remotion export",
      });

      const enqueued = await enqueueExportJob({
        jobDocId: job._id.toString(),
        projectId: clip.projectId.toString(),
        clipId: clip._id.toString(),
        userId: authUser.userId.toString(),
      });
      queuePosition = enqueued.queuePosition;
    } catch (err) {
      await refundCredits(authUser.userId, exportCreditCost);
      throw err;
    }

    res.status(202).json({
      job,
      queuePosition,
    });
  })
);
