import { Router } from "express";
import path from "node:path";
import mongoose from "mongoose";
import { z } from "zod";
import { env } from "../config/env.js";
import {
  copyR2Object,
  createPresignedReadUrl,
  createPresignedUploadUrl,
  deleteR2Object,
  headR2Object,
} from "../config/r2.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { uploadRateLimiter } from "../middleware/rate-limit.js";
import { validate } from "../middleware/validate.js";
import { objectIdSchema } from "../schemas/project.schema.js";
import { Asset } from "../models/Asset.js";
import { Generation } from "../models/Generation.js";
import {
  getDailyUsageSnapshot,
  getUtcDayKey,
  releaseDailySpend,
  reserveDailySpend,
} from "../models/SpendLedger.js";
import { checkPromptSafety } from "../services/safety-filter.js";
import { consumeCredits, getCreditCosts, refundCredits } from "../services/plans.js";
import {
  enqueueGenerationJob,
  getGenerationQueuePosition,
} from "../worker/queue.js";

export const generationRouter = Router();
generationRouter.use(requireAuth);

const ALLOWED_REF_IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
const MAX_REF_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const genIdParamsSchema = z.object({
  id: objectIdSchema,
});

const referenceUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(ALLOWED_REF_IMAGE_MIMES),
  fileSizeBytes: z.number().int().positive().max(MAX_REF_IMAGE_BYTES),
});

const createGenerationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("video"),
    prompt: z.string().trim().min(3).max(1200),
    aspectRatio: z.enum(["16:9", "9:16"]),
    durationSec: z.union([z.literal(4), z.literal(6), z.literal(8)]),
  }),
  z.object({
    type: z.literal("image"),
    prompt: z.string().trim().min(3).max(1200),
    aspectRatio: z.enum(["16:9", "9:16", "1:1", "4:5"]),
    referenceImageKey: z.string().trim().min(1).max(500).optional(),
    referenceImageMimeType: z.enum(ALLOWED_REF_IMAGE_MIMES).optional(),
  }),
]);

async function attachSignedUrls<
  T extends {
    outputKey?: string | null;
    thumbnailKey?: string | null;
    referenceImageKey?: string | null;
    expiresAt?: Date | string | null;
  }
>(item: T) {
  const [outputUrl, thumbnailUrl, referenceImageUrl] = await Promise.all([
    item.outputKey
      ? createPresignedReadUrl(item.outputKey, 3600).catch(() => null)
      : Promise.resolve(null),
    item.thumbnailKey
      ? createPresignedReadUrl(item.thumbnailKey, 3600).catch(() => null)
      : Promise.resolve(null),
    item.referenceImageKey
      ? createPresignedReadUrl(item.referenceImageKey, 3600).catch(() => null)
      : Promise.resolve(null),
  ]);

  const expiresAtMs = item.expiresAt ? new Date(item.expiresAt).getTime() : 0;
  const daysRemaining = expiresAtMs
    ? Math.max(0, Math.ceil((expiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
    : 0;

  return {
    ...item,
    outputUrl,
    thumbnailUrl,
    referenceImageUrl,
    daysRemaining,
  };
}

function roundUsd(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * GET /api/generations/meta
 * Returns live pricing config, daily user/site spend limits, remaining budget, and active job ID.
 */
generationRouter.get(
  "/meta",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const userId = authUser.userId.toString();

    const dayKey = getUtcDayKey();
    const [usage, activeJob] = await Promise.all([
      getDailyUsageSnapshot(userId, dayKey),
      Generation.findOne({
        userId: authUser.userId,
        status: { $in: ["queued", "processing"] },
      })
        .select("_id status progress")
        .lean(),
    ]);

    const isCloudflareImage = env.IMAGE_PROVIDER === "cloudflare";
    const isPollinationsImage = env.IMAGE_PROVIDER === "pollinations";
    const isFreeImage = isCloudflareImage || isPollinationsImage;
    const isFreeVideo = env.VIDEO_PROVIDER === "free-motion";
    const imageConfigured = isCloudflareImage
      ? Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN)
      : isPollinationsImage || Boolean(env.GEMINI_API_KEY);
    const videoConfigured = isFreeVideo || Boolean(env.GEMINI_API_KEY);

    res.json({
      configured: imageConfigured || videoConfigured,
      imageConfigured,
      videoConfigured,
      imageProvider: env.IMAGE_PROVIDER,
      videoProvider: env.VIDEO_PROVIDER,
      models: {
        video: isFreeVideo ? "free-motion (FLUX.1 + FFmpeg)" : env.GEMINI_VIDEO_MODEL,
        image: isCloudflareImage
          ? env.CLOUDFLARE_IMAGE_MODEL
          : isPollinationsImage
            ? "pollinations/sana (free)"
            : env.GEMINI_IMAGE_MODEL,
      },
      pricing: {
        videoPerSecUsd: isFreeVideo ? 0 : env.GEN_VIDEO_COST_PER_SEC_USD,
        imagePerUnitUsd: isFreeImage ? 0 : env.GEN_IMAGE_COST_USD,
        videoEstimates: {
          "4": isFreeVideo ? 0 : roundUsd(env.GEN_VIDEO_COST_PER_SEC_USD * 4),
          "6": isFreeVideo ? 0 : roundUsd(env.GEN_VIDEO_COST_PER_SEC_USD * 6),
          "8": isFreeVideo ? 0 : roundUsd(env.GEN_VIDEO_COST_PER_SEC_USD * 8),
        },
      },
      limits: {
        userDailySpendLimitUsd: env.GEN_USER_DAILY_SPEND_LIMIT_USD,
        userDailyCountLimit: env.GEN_USER_DAILY_COUNT_LIMIT,
        userDailyImageLimit: env.GEN_USER_DAILY_IMAGE_LIMIT,
        userDailyVideoLimit: env.GEN_USER_DAILY_VIDEO_LIMIT,
        siteDailySpendLimitUsd: env.GEN_SITE_DAILY_SPEND_LIMIT_USD,
        retentionDays: env.GEN_RETENTION_DAYS,
        oneActiveJobPerUser: true,
      },
      usage,
      activeJobId: activeJob ? activeJob._id.toString() : null,
    });
  })
);

/**
 * POST /api/generations/reference-upload
 * Presigns a direct R2 PUT upload for an optional image-to-image reference photo.
 */
generationRouter.post(
  "/reference-upload",
  uploadRateLimiter,
  validate({ body: referenceUploadSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as z.infer<typeof referenceUploadSchema>;
    const safeName =
      path
        .basename(body.fileName)
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 120) || "reference.png";

    const key = `generations/${authUser.userId.toString()}/refs/${new mongoose.Types.ObjectId().toString()}-${safeName}`;

    const { uploadUrl, expiresInSec } = await createPresignedUploadUrl({
      key,
      contentType: body.mimeType,
      contentLength: body.fileSizeBytes,
    });

    res.status(201).json({
      upload: {
        method: "PUT",
        url: uploadUrl,
        key,
        mimeType: body.mimeType,
        expiresInSec,
      },
    });
  })
);

/**
 * POST /api/generations
 * Enforces:
 *   1. API key presence check (503 if unconfigured)
 *   2. Deterministic safety filtering (400 SAFETY_BLOCKED)
 *   3. Strictly ONE queued/processing job per user (409 USER_JOB_ACTIVE)
 *   4. Atomic per-user daily AND site-wide daily spend reservation (429)
 *   5. Enqueues BullMQ job with 7-day auto-delete expiry
 */
generationRouter.post(
  "/",
  uploadRateLimiter,
  validate({ body: createGenerationSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const userId = authUser.userId.toString();
    const body = req.body as z.infer<typeof createGenerationSchema>;

    const isCloudflareImage = body.type === "image" && env.IMAGE_PROVIDER === "cloudflare";
    const isPollinationsImage = body.type === "image" && env.IMAGE_PROVIDER === "pollinations";
    const isFreeVideo = body.type === "video" && env.VIDEO_PROVIDER === "free-motion";
    const isFreeImage = isCloudflareImage || isPollinationsImage;

    if (isCloudflareImage && (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_API_TOKEN)) {
      throw new AppError(
        503,
        "CLOUDFLARE_NOT_CONFIGURED",
        "CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are not configured on the server."
      );
    }
    if (!isFreeImage && !isFreeVideo && !env.GEMINI_API_KEY) {
      throw new AppError(
        503,
        "GEMINI_NOT_CONFIGURED",
        "GEMINI_API_KEY is not configured on the server."
      );
    }

    // 1. Pre-flight safety filter
    const safety = checkPromptSafety(body.prompt);
    if (!safety.allowed) {
      throw new AppError(
        400,
        "SAFETY_BLOCKED",
        safety.reason || "Prompt blocked by safety filters.",
        safety.category
      );
    }

    // 2. Verify optional reference image belongs to this user and actually exists on R2
    if (body.type === "image" && body.referenceImageKey) {
      const expectedPrefix = `generations/${userId}/refs/`;
      if (!body.referenceImageKey.startsWith(expectedPrefix)) {
        throw new AppError(403, "INVALID_REFERENCE_KEY", "Reference image does not belong to you.");
      }
      try {
        const meta = await headR2Object(body.referenceImageKey);
        if ((meta.contentLength ?? 0) <= 0 || (meta.contentLength ?? 0) > MAX_REF_IMAGE_BYTES) {
          throw new AppError(400, "INVALID_REFERENCE_SIZE", "Reference image must be 10 MB or smaller.");
        }
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError(400, "REFERENCE_NOT_FOUND", "Uploaded reference image was not found on R2.");
      }
    }

    // 3. Enforce single active job per user before reserving budget
    const existingActive = await Generation.findOne({
      userId: authUser.userId,
      status: { $in: ["queued", "processing"] },
    })
      .select("_id")
      .lean();

    if (existingActive) {
      throw new AppError(
        409,
        "USER_JOB_ACTIVE",
        "You already have a generation in progress. Wait for it to finish before starting another.",
        { activeJobId: existingActive._id.toString() }
      );
    }

    // 4. Compute cost & deduct plan credits + reserve SpendLedger atomically
    const estimatedCostUsd =
      body.type === "video"
        ? isFreeVideo
          ? 0
          : roundUsd(env.GEN_VIDEO_COST_PER_SEC_USD * body.durationSec)
        : isFreeImage
          ? 0
          : roundUsd(env.GEN_IMAGE_COST_USD);

    const creditCost =
      body.type === "video"
        ? isFreeVideo
          ? 0
          : getCreditCosts().generateVideo
        : isFreeImage
          ? 0
          : getCreditCosts().generateImage;
    if (creditCost > 0) {
      await consumeCredits(
        authUser.userId,
        creditCost,
        body.type === "video" ? "generate a video" : "generate an image"
      );
    }

    const dayKey = getUtcDayKey();
    try {
      await reserveDailySpend({ userId, costUsd: estimatedCostUsd, kind: body.type, dayKey });
    } catch (err) {
      await refundCredits(authUser.userId, creditCost);
      throw err;
    }

    const expiresAt = new Date(Date.now() + env.GEN_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    let generation;

    try {
      generation = await Generation.create({
        userId: authUser.userId,
        type: body.type,
        status: "queued",
        prompt: body.prompt,
        aspectRatio: body.aspectRatio,
        durationSec: body.type === "video" ? body.durationSec : undefined,
        providerModel:
          body.type === "video"
            ? isFreeVideo
              ? "free-motion (FLUX.1 + FFmpeg)"
              : env.GEMINI_VIDEO_MODEL
            : isCloudflareImage
              ? env.CLOUDFLARE_IMAGE_MODEL
              : isPollinationsImage
                ? "pollinations/sana (free)"
                : env.GEMINI_IMAGE_MODEL,
        resolution: body.type === "video" ? (body.aspectRatio === "9:16" ? "1080x1920" : "1920x1080") : "1K",
        dayKey,
        estimatedCostUsd,
        actualCostUsd: 0,
        creditsCharged: creditCost,
        costReserved: true,
        referenceImageKey: body.type === "image" ? body.referenceImageKey : undefined,
        referenceImageMimeType:
          body.type === "image" && body.referenceImageKey
            ? body.referenceImageMimeType ?? "image/png"
            : undefined,
        progress: 0,
        message: "Queued for generation",
        expiresAt,
      });
    } catch (err: unknown) {
      await Promise.all([
        releaseDailySpend({ userId, costUsd: estimatedCostUsd, kind: body.type, dayKey }),
        refundCredits(authUser.userId, creditCost),
      ]);
      // Handle MongoDB partial unique index race cleanly
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        throw new AppError(
          409,
          "USER_JOB_ACTIVE",
          "You already have a generation in progress. Wait for it to finish before starting another."
        );
      }
      throw err;
    }

    try {
      const { queuePosition } = await enqueueGenerationJob({
        generationId: generation._id.toString(),
        userId,
      });
      const signed = await attachSignedUrls(generation.toObject());
      res.status(202).json({ generation: signed, queuePosition });
    } catch (err) {
      await Promise.all([
        releaseDailySpend({ userId, costUsd: estimatedCostUsd, kind: body.type, dayKey }),
        refundCredits(authUser.userId, creditCost),
      ]);
      await Generation.updateOne(
        { _id: generation._id },
        {
          $set: {
            status: "failed",
            costReserved: false,
            errorMessage: "Failed to enqueue generation job.",
            message: "Queue unavailable (spend refunded).",
          },
        }
      );
      throw err;
    }
  })
);

/**
 * GET /api/generations
 * Lists the user's 7-day generation library with freshly signed media URLs.
 */
generationRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const items = await Generation.find({
      userId: authUser.userId,
      deletedAt: { $exists: false },
    })
      .sort({ createdAt: -1 })
      .limit(60)
      .lean();

    const signedItems = await Promise.all(items.map((item) => attachSignedUrls(item)));
    const active = items.find((i) => i.status === "queued" || i.status === "processing");
    const queuePosition = active ? await getGenerationQueuePosition(active._id.toString()) : null;

    res.json({
      generations: signedItems,
      activeJobId: active ? active._id.toString() : null,
      queuePosition,
    });
  })
);

/**
 * GET /api/generations/:id
 * Returns status, queue position, and signed URLs for a single generation job.
 */
generationRouter.get(
  "/:id",
  validate({ params: genIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const item = await Generation.findOne({
      _id: req.params.id,
      userId: authUser.userId,
      deletedAt: { $exists: false },
    }).lean();

    if (!item) {
      throw new AppError(404, "GENERATION_NOT_FOUND", "Generation not found");
    }

    const [signed, queuePosition] = await Promise.all([
      attachSignedUrls(item),
      item.status === "queued"
        ? getGenerationQueuePosition(item._id.toString())
        : Promise.resolve(null),
    ]);

    res.json({ generation: signed, queuePosition });
  })
);

/**
 * POST /api/generations/:id/save-to-assets
 * Copies a generated image from the 7-day library into the permanent editor Asset library
 * so users can place it onto any clip's EditDoc timeline (`imageOverlays`).
 */
generationRouter.post(
  "/:id/save-to-assets",
  validate({ params: genIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const gen = await Generation.findOne({
      _id: req.params.id,
      userId: authUser.userId,
      deletedAt: { $exists: false },
    }).lean();

    if (!gen) {
      throw new AppError(404, "GENERATION_NOT_FOUND", "Generation not found");
    }
    if (gen.type !== "image" || gen.status !== "completed" || !gen.outputKey) {
      throw new AppError(
        400,
        "NOT_A_READY_IMAGE",
        "Only completed generated images can be saved to Editor Assets."
      );
    }

    const assetId = new mongoose.Types.ObjectId();
    const mime = gen.mimeType ?? "image/png";
    const ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
    const destKey = `assets/${authUser.userId.toString()}/image/${assetId.toString()}-generated.${ext}`;

    await copyR2Object(gen.outputKey, destKey);

    const cleanName = gen.prompt.replace(/\s+/g, " ").trim().slice(0, 48) || "Generated Image";
    const asset = await Asset.create({
      _id: assetId,
      userId: authUser.userId,
      kind: "image",
      name: cleanName,
      fileName: `generated-${assetId.toString()}.${ext}`,
      mimeType: mime,
      fileSizeBytes: gen.fileSizeBytes ?? 1,
      r2Key: destKey,
      uploaded: true,
    });

    const url = await createPresignedReadUrl(destKey, 3600);
    res.status(201).json({ asset: { ...asset.toObject(), url } });
  })
);

/**
 * DELETE /api/generations/:id
 * Immediately deletes a generation and its R2 objects from the user's library.
 */
generationRouter.delete(
  "/:id",
  validate({ params: genIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const gen = await Generation.findOne({
      _id: req.params.id,
      userId: authUser.userId,
    });

    if (!gen) {
      throw new AppError(404, "GENERATION_NOT_FOUND", "Generation not found");
    }
    if (gen.status === "queued" || gen.status === "processing") {
      throw new AppError(
        409,
        "CANNOT_DELETE_ACTIVE",
        "Cannot delete a generation while it is actively running."
      );
    }

    await Promise.allSettled([
      gen.outputKey ? deleteR2Object(gen.outputKey) : Promise.resolve(),
      gen.thumbnailKey ? deleteR2Object(gen.thumbnailKey) : Promise.resolve(),
      gen.referenceImageKey ? deleteR2Object(gen.referenceImageKey) : Promise.resolve(),
    ]);

    await gen.deleteOne();
    res.json({ deletedGenerationId: req.params.id });
  })
);
