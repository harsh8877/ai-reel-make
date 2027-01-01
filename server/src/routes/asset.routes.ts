import { Router } from "express";
import path from "node:path";
import mongoose from "mongoose";
import { z } from "zod";
import {
  createPresignedReadUrl,
  createPresignedUploadUrl,
  deleteR2Object,
  headR2Object,
} from "../config/r2.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { uploadRateLimiter } from "../middleware/rate-limit.js";
import { objectIdSchema } from "../schemas/project.schema.js";
import { Asset } from "../models/Asset.js";
import {
  ensureBuiltinMusicUrl,
  getBuiltinMusicMeta,
  listBuiltinMusicCatalog,
} from "../services/builtin-music.js";
import {
  ensureBuiltinSfxUrl,
  getBuiltinSfxMeta,
  listBuiltinSfxCatalog,
} from "../services/builtin-sfx.js";

export const assetRouter = Router();
assetRouter.use(requireAuth);

const ALLOWED_AUDIO_MIMES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
];
const ALLOWED_IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const ALLOWED_VIDEO_MIMES = ["video/mp4", "video/webm", "video/quicktime"];

const MAX_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

const createAssetBodySchema = z.object({
  kind: z.enum(["music", "sfx", "image", "video"]),
  name: z.string().trim().min(1).max(160).optional(),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1),
  fileSizeBytes: z.number().int().positive(),
  durationSec: z.number().nonnegative().optional(),
});

const listAssetsQuerySchema = z.object({
  kind: z.enum(["music", "sfx", "image", "video"]).optional(),
});

const assetIdParamsSchema = z.object({
  id: objectIdSchema,
});

function sanitizeName(raw: string): string {
  return path.basename(raw).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "asset";
}

/**
 * POST /api/assets
 * Creates a music, SFX, or image Asset and returns a presigned R2 PUT URL.
 */
assetRouter.post(
  "/",
  uploadRateLimiter,
  validate({ body: createAssetBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as z.infer<typeof createAssetBodySchema>;

    const mime = body.mimeType.toLowerCase();
    if (body.kind === "image") {
      if (!ALLOWED_IMAGE_MIMES.includes(mime)) {
        throw new AppError(400, "INVALID_IMAGE_TYPE", "Allowed image formats: PNG, JPEG, WebP, GIF.");
      }
      if (body.fileSizeBytes > MAX_IMAGE_BYTES) {
        throw new AppError(400, "IMAGE_TOO_LARGE", "Image must be 15 MB or smaller.");
      }
    } else if (body.kind === "video") {
      if (!ALLOWED_VIDEO_MIMES.includes(mime)) {
        throw new AppError(400, "INVALID_VIDEO_TYPE", "Allowed video formats: MP4, WebM, MOV.");
      }
      if (body.fileSizeBytes > MAX_VIDEO_BYTES) {
        throw new AppError(400, "VIDEO_TOO_LARGE", "Video file must be 100 MB or smaller.");
      }
    } else {
      if (!ALLOWED_AUDIO_MIMES.includes(mime)) {
        throw new AppError(400, "INVALID_AUDIO_TYPE", "Allowed audio formats: MP3, WAV, M4A, OGG, AAC.");
      }
      if (body.fileSizeBytes > MAX_AUDIO_BYTES) {
        throw new AppError(400, "AUDIO_TOO_LARGE", "Audio file must be 50 MB or smaller.");
      }
    }

    const assetId = new mongoose.Types.ObjectId();
    const safeFile = sanitizeName(body.fileName);
    const r2Key = `assets/${authUser.userId.toString()}/${body.kind}/${assetId.toString()}-${safeFile}`;
    const displayName =
      body.name ?? (body.fileName.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim() || safeFile);

    const { uploadUrl, expiresInSec } = await createPresignedUploadUrl({
      key: r2Key,
      contentType: mime,
      contentLength: body.fileSizeBytes,
    });

    const asset = await Asset.create({
      _id: assetId,
      userId: authUser.userId,
      kind: body.kind,
      name: displayName,
      fileName: safeFile,
      mimeType: mime,
      fileSizeBytes: body.fileSizeBytes,
      durationSec: body.durationSec,
      r2Key,
      uploaded: false,
    });

    res.status(201).json({
      asset,
      upload: {
        method: "PUT",
        url: uploadUrl,
        key: r2Key,
        expiresInSec,
      },
    });
  })
);

/**
 * POST /api/assets/:id/confirm
 * Confirms the R2 upload via HeadObject and returns the asset with a signed GET URL.
 */
assetRouter.post(
  "/:id/confirm",
  validate({ params: assetIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const asset = await Asset.findOne({ _id: req.params.id, userId: authUser.userId });
    if (!asset) {
      throw new AppError(404, "ASSET_NOT_FOUND", "Asset not found");
    }

    let meta;
    try {
      meta = await headR2Object(asset.r2Key);
    } catch {
      throw new AppError(400, "UPLOAD_NOT_FOUND", "Asset upload not found on Cloudflare R2.");
    }

    const maxBytes =
      asset.kind === "image"
        ? MAX_IMAGE_BYTES
        : asset.kind === "video"
          ? MAX_VIDEO_BYTES
          : MAX_AUDIO_BYTES;
    if ((meta.contentLength ?? 0) <= 0 || (meta.contentLength ?? 0) > maxBytes) {
      await deleteR2Object(asset.r2Key).catch(() => undefined);
      await asset.deleteOne();
      throw new AppError(400, "INVALID_ASSET_SIZE", "Uploaded asset size is outside allowed bounds.");
    }

    asset.fileSizeBytes = meta.contentLength ?? asset.fileSizeBytes;
    asset.uploaded = true;
    await asset.save();

    const url = await createPresignedReadUrl(asset.r2Key, 3600);
    res.json({ asset: { ...asset.toObject(), url } });
  })
);

/**
 * GET /api/assets?kind=music|sfx|image
 * Lists uploaded user assets with fresh signed R2 GET URLs.
 */
assetRouter.get(
  "/",
  validate({ query: listAssetsQuerySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const kind = req.query.kind as "music" | "sfx" | "image" | "video" | undefined;

    const assets = await Asset.find({
      userId: authUser.userId,
      uploaded: true,
      ...(kind ? { kind } : {}),
    })
      .sort({ createdAt: -1 })
      .lean();

    const signed = await Promise.all(
      assets.map(async (a) => ({
        ...a,
        url: await createPresignedReadUrl(a.r2Key, 3600).catch(() => null),
      }))
    );

    res.json({ assets: signed });
  })
);

/**
 * GET /api/assets/builtin-music
 * Lists curated royalty-free built-in music tracks available without uploading.
 */
assetRouter.get(
  "/builtin-music",
  asyncHandler(async (_req, res) => {
    const tracks = await listBuiltinMusicCatalog();
    res.json({ tracks });
  })
);

/**
 * POST /api/assets/builtin-music/:trackId/prepare
 * Ensures a built-in music track is cached in R2 and returns a fresh signed read URL.
 */
assetRouter.post(
  "/builtin-music/:trackId/prepare",
  validate({
    params: z.object({
      trackId: z.string().trim().min(1).max(64),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { trackId } = req.params as { trackId: string };
    if (!getBuiltinMusicMeta(trackId)) {
      throw new AppError(404, "TRACK_NOT_FOUND", "Built-in music track not found.");
    }
    const { meta, url } = await ensureBuiltinMusicUrl(trackId);
    res.json({ track: { ...meta, url } });
  })
);

/**
 * GET /api/assets/builtin-sfx
 * Lists curated royalty-free built-in SFX available without uploading.
 */
assetRouter.get(
  "/builtin-sfx",
  asyncHandler(async (_req, res) => {
    const sfx = await listBuiltinSfxCatalog();
    res.json({ sfx });
  })
);

/**
 * POST /api/assets/builtin-sfx/:sfxId/prepare
 * Ensures a built-in SFX track is cached in R2 and returns a fresh signed read URL.
 */
assetRouter.post(
  "/builtin-sfx/:sfxId/prepare",
  validate({
    params: z.object({
      sfxId: z.string().trim().min(1).max(64),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { sfxId } = req.params as { sfxId: string };
    if (!getBuiltinSfxMeta(sfxId)) {
      throw new AppError(404, "SFX_NOT_FOUND", "Built-in SFX track not found.");
    }
    const { meta, url } = await ensureBuiltinSfxUrl(sfxId);
    res.json({ sfx: { ...meta, url } });
  })
);

/**
 * DELETE /api/assets/:id
 */
assetRouter.delete(
  "/:id",
  validate({ params: assetIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const deleted = await Asset.findOneAndDelete({
      _id: req.params.id,
      userId: authUser.userId,
    }).lean();

    if (!deleted) {
      throw new AppError(404, "ASSET_NOT_FOUND", "Asset not found");
    }

    await deleteR2Object(deleted.r2Key).catch(() => undefined);
    res.json({ deletedAssetId: deleted._id.toString() });
  })
);
