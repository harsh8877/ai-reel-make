import { Router } from "express";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import {
  ALLOWED_VIDEO_MIME_TYPES,
  env,
} from "../config/env.js";
import {
  createPresignedReadUrl,
  createPresignedUploadUrl,
  deleteR2Object,
  downloadR2ObjectToFile,
  headR2Object,
} from "../config/r2.js";
import { requireAuth } from "../middleware/auth.js";
import {
  consumeDailyUploadQuota,
  enforceDailyUploadQuota,
  uploadRateLimiter,
} from "../middleware/rate-limit.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import {
  createProjectBodySchema,
  projectIdParamsSchema,
  type CreateProjectBody,
} from "../schemas/project.schema.js";
import { Project } from "../models/Project.js";
import { Job } from "../models/Job.js";
import { Clip } from "../models/Clip.js";
import { createNotification } from "../models/Notification.js";
import { probeMediaDuration } from "../services/ffprobe.js";
import { checkPromptSafety } from "../services/safety-filter.js";
import {
  assertStorageQuota,
  consumeCredits,
  getCreditCosts,
  refundCredits,
  syncUserPlanAndCycle,
} from "../services/plans.js";
import { enqueueExportJob, enqueueProcessingJob } from "../worker/queue.js";
import { BrandKit, WATERMARK_POSITIONS } from "../models/BrandKit.js";
import { z } from "zod";
import type { ColourPresetId, SubtitleStylePreset } from "../types/edit-doc.js";

export const projectRouter = Router();

// Every route under /api/projects requires a verified Firebase ID token
projectRouter.use(requireAuth);

function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName);
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "video.mp4";
}

/**
 * POST /api/projects
 * Creates a Project + Job and returns a presigned Cloudflare R2 PUT URL for direct upload.
 */
projectRouter.post(
  "/",
  uploadRateLimiter,
  enforceDailyUploadQuota,
  validate({ body: createProjectBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as CreateProjectBody;

    // Pre-flight upload metadata moderation check
    const modCheck = checkPromptSafety(`${body.title ?? ""} ${body.fileName}`);
    if (!modCheck.allowed && modCheck.category !== "INVALID_PROMPT") {
      throw new AppError(
        400,
        "MODERATION_BLOCKED",
        modCheck.reason || "Upload metadata rejected by moderation policy."
      );
    }

    // Enforce plan storage limit and deduct upload credits atomically on the server
    await assertStorageQuota(authUser.userId, body.fileSizeBytes);
    const uploadCreditCost = getCreditCosts().uploadProject;
    await consumeCredits(authUser.userId, uploadCreditCost, "upload a video project");

    const projectId = new mongoose.Types.ObjectId();
    const safeFileName = sanitizeFileName(body.fileName);
    const r2Key = `uploads/${authUser.userId.toString()}/${projectId.toString()}/${safeFileName}`;

    const derivedTitle =
      body.title ??
      (body.fileName.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim() ||
        "Untitled Project");

    let uploadUrl: string;
    let expiresInSec: number;
    let project;
    let job;

    try {
      const presigned = await createPresignedUploadUrl({
        key: r2Key,
        contentType: body.mimeType,
        contentLength: body.fileSizeBytes,
      });
      uploadUrl = presigned.uploadUrl;
      expiresInSec = presigned.expiresInSec;

      project = await Project.create({
        _id: projectId,
        userId: authUser.userId,
        title: derivedTitle,
        fileName: safeFileName,
        mimeType: body.mimeType,
        fileSizeBytes: body.fileSizeBytes,
        r2Key,
        status: "awaiting_upload",
      });

      job = await Job.create({
        userId: authUser.userId,
        projectId: project._id,
        type: "ingest_and_generate",
        status: "pending",
        step: "uploading",
        progress: 0,
        message: "Waiting for direct upload to Cloudflare R2",
      });
    } catch (err) {
      await refundCredits(authUser.userId, uploadCreditCost);
      throw err;
    }

    res.status(201).json({
      project,
      job,
      upload: {
        method: "PUT",
        url: uploadUrl,
        key: r2Key,
        expiresInSec,
        requiredHeaders: {
          "Content-Type": body.mimeType,
          "Content-Length": String(body.fileSizeBytes),
        },
      },
    });
  })
);

/**
 * GET /api/projects
 * Lists only projects belonging to the authenticated user with clip counts and latest job.
 */
projectRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const projects = await Project.find({ userId: authUser.userId })
      .sort({ createdAt: -1 })
      .lean();

    const enriched = await Promise.all(
      projects.map(async (project) => {
        const [reelsCount, latestJob] = await Promise.all([
          Clip.countDocuments({ projectId: project._id, userId: authUser.userId }),
          Job.findOne({
            projectId: project._id,
            userId: authUser.userId,
            type: "ingest_and_generate",
          })
            .sort({ createdAt: -1 })
            .lean(),
        ]);
        return {
          ...project,
          reelsCount,
          latestJob: latestJob ?? null,
        };
      })
    );

    res.json({ projects: enriched });
  })
);

/**
 * GET /api/projects/:id
 * Fetches one project owned by the authenticated user along with its latest job.
 */
projectRouter.get(
  "/:id",
  validate({ params: projectIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const project = await Project.findOne({
      _id: req.params.id,
      userId: authUser.userId,
    }).lean();

    if (!project) {
      throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found");
    }

    const [latestJob, reelsCount] = await Promise.all([
      Job.findOne({
        projectId: project._id,
        userId: authUser.userId,
        type: "ingest_and_generate",
      })
        .sort({ createdAt: -1 })
        .lean(),
      Clip.countDocuments({ projectId: project._id, userId: authUser.userId }),
    ]);

    res.json({
      project: { ...project, reelsCount },
      latestJob: latestJob ?? null,
    });
  })
);

/**
 * POST /api/projects/:id/confirm-upload
 * Confirms the R2 upload, verifies actual MIME type and byte size via HeadObject,
 * checks actual duration with ffprobe, consumes daily quota, and queues processing.
 */
projectRouter.post(
  "/:id/confirm-upload",
  uploadRateLimiter,
  enforceDailyUploadQuota,
  validate({ params: projectIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const project = await Project.findOne({
      _id: req.params.id,
      userId: authUser.userId,
    });

    if (!project) {
      throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found");
    }

    if (project.status !== "awaiting_upload") {
      throw new AppError(
        409,
        "UPLOAD_ALREADY_CONFIRMED",
        `Project upload cannot be confirmed from status "${project.status}"`
      );
    }

    // 1. Verify object exists on R2 and check real Content-Type & Content-Length
    let objectMeta;
    try {
      objectMeta = await headR2Object(project.r2Key);
    } catch {
      throw new AppError(
        400,
        "UPLOAD_NOT_FOUND",
        "Uploaded video was not found in storage. Complete the presigned PUT upload first."
      );
    }

    const actualType = objectMeta.contentType?.split(";")[0]?.trim().toLowerCase();
    const actualSize = objectMeta.contentLength ?? 0;

    const rejectAndCleanup = async (status: number, code: string, message: string): Promise<never> => {
      await Promise.allSettled([
        deleteR2Object(project.r2Key),
        refundCredits(authUser.userId, getCreditCosts().uploadProject),
      ]);
      project.status = "failed";
      project.errorMessage = message;
      await project.save();
      await Job.updateMany(
        { projectId: project._id, userId: authUser.userId },
        { status: "failed", errorMessage: message, message }
      );
      throw new AppError(status, code, message);
    };

    if (
      !actualType ||
      !ALLOWED_VIDEO_MIME_TYPES.includes(actualType as (typeof ALLOWED_VIDEO_MIME_TYPES)[number])
    ) {
      await rejectAndCleanup(
        400,
        "INVALID_FILE_TYPE",
        `Invalid uploaded Content-Type "${actualType ?? "unknown"}". Allowed: mp4, mov, webm.`
      );
    }

    if (actualSize <= 0 || actualSize > env.MAX_UPLOAD_BYTES) {
      await rejectAndCleanup(
        400,
        "FILE_TOO_LARGE",
        `Uploaded file size (${actualSize} bytes) exceeds the ${Math.round(env.MAX_UPLOAD_BYTES / (1024 * 1024))} MB limit.`
      );
    }

    // 2. Verify real video duration via ffprobe (remote presigned URL first, local temp download fallback)
    const readUrl = await createPresignedReadUrl(project.r2Key, 300);
    let probe;
    try {
      try {
        probe = await probeMediaDuration(readUrl);
      } catch (remoteErr) {
        // Fallback: download from S3/Supabase to temp file and run fast local ffprobe
        // (avoids HTTP range-request timeouts on MP4 files whose moov atom is at EOF)
        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "rc-probe-"));
        const ext = path.extname(project.fileName || project.r2Key) || ".mp4";
        const tmpFile = path.join(tmpDir, `source${ext}`);
        try {
          await downloadR2ObjectToFile(project.r2Key, tmpFile);
          probe = await probeMediaDuration(tmpFile);
        } catch (localErr) {
          throw localErr instanceof AppError ? localErr : remoteErr;
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
        }
      }
    } catch (err) {
      const msg = err instanceof AppError ? err.message : "Could not probe uploaded video";
      await rejectAndCleanup(
        err instanceof AppError ? err.statusCode : 400,
        err instanceof AppError ? err.code : "UNREADABLE_MEDIA",
        msg
      );
    }

    if (!probe || probe.durationSec > env.MAX_DURATION_SEC) {
      await rejectAndCleanup(
        400,
        "DURATION_EXCEEDED",
        `Video duration (${probe?.durationSec ?? "?"}s) exceeds the ${Math.round(env.MAX_DURATION_SEC / 60)}-minute maximum.`
      );
    }

    // 3. Consume daily quota and enqueue processing job
    const quota = await consumeDailyUploadQuota(authUser.userId.toString());

    project.fileSizeBytes = actualSize;
    project.durationSec = probe!.durationSec;
    project.resolution = probe!.resolution;
    project.uploadConfirmedAt = new Date();
    project.status = "processing";
    await project.save();

    const job = await Job.findOneAndUpdate(
      { projectId: project._id, userId: authUser.userId },
      {
        $set: {
          status: "queued",
          step: "transcribing",
          progress: 8,
          message: "Upload verified. Queued for background processing.",
          startedAt: new Date(),
        },
      },
      { new: true, sort: { createdAt: -1 } }
    );

    if (job) {
      await enqueueProcessingJob({
        jobDocId: job._id.toString(),
        projectId: project._id.toString(),
        userId: authUser.userId.toString(),
      });
    }

    res.setHeader("X-Daily-Upload-Remaining", String(quota.remaining));
    res.json({
      project,
      job,
      media: probe,
      quota: {
        limit: env.DAILY_UPLOAD_LIMIT,
        usedToday: quota.count,
        remaining: quota.remaining,
      },
    });
  })
);

/**
 * POST /api/projects/:id/retry
 * Re-enqueues processing for a failed project whose video already exists on R2.
 */
projectRouter.post(
  "/:id/retry",
  uploadRateLimiter,
  validate({ params: projectIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const project = await Project.findOne({
      _id: req.params.id,
      userId: authUser.userId,
    });

    if (!project) {
      throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found");
    }

    if (project.status !== "failed") {
      throw new AppError(
        409,
        "PROJECT_NOT_RETRYABLE",
        `Only failed projects can be retried (current status: "${project.status}")`
      );
    }

    project.status = "processing";
    project.errorMessage = undefined;
    await project.save();

    const job = await Job.create({
      userId: authUser.userId,
      projectId: project._id,
      type: "ingest_and_generate",
      status: "queued",
      step: "transcribing",
      progress: 8,
      message: "Retry queued for background processing.",
      startedAt: new Date(),
    });

    await enqueueProcessingJob({
      jobDocId: job._id.toString(),
      projectId: project._id.toString(),
      userId: authUser.userId.toString(),
    });

    res.status(202).json({ project, job });
  })
);

const batchExportBodySchema = z.object({
  brandKitId: z.string().trim().max(80).optional(),
  skillId: z.string().trim().max(80).optional(),
  subtitlePreset: z.string().trim().max(40).optional(),
  colourPreset: z.string().trim().max(40).optional(),
  aspectRatio: z.enum(["9:16", "1:1", "4:5", "16:9"]).default("9:16"),
  quality: z.enum(["1080p", "4k"]).default("1080p"),
  fps: z.union([z.literal(30), z.literal(60)]).default(30),
});

/**
 * POST /api/projects/:id/batch-export
 * Applies optional Skill / Subtitle / Colour / Brand Kit across every clip in the project
 * and queues all clips for export in one click (with BullMQ priority lanes).
 */
projectRouter.post(
  "/:id/batch-export",
  validate({ params: projectIdParamsSchema, body: batchExportBodySchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as z.infer<typeof batchExportBodySchema>;

    const project = await Project.findOne({
      _id: req.params.id,
      userId: authUser.userId,
    }).lean();
    if (!project) {
      throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found");
    }

    const clips = await Clip.find({
      projectId: project._id,
      userId: authUser.userId,
    });
    if (clips.length === 0) {
      throw new AppError(400, "NO_CLIPS", "This project has no clips to export.");
    }

    const user = await syncUserPlanAndCycle(authUser.userId);
    const isPro = user.plan === "pro";
    const quality = isPro && body.quality === "4k" ? "4k" : "1080p";
    const fps = isPro && body.fps === 60 ? 60 : 30;
    const priority = isPro ? 1 : 10;
    const showWatermark = !isPro;

    const totalCost = getCreditCosts().exportClip * clips.length;
    await consumeCredits(
      authUser.userId,
      totalCost,
      `batch-export ${clips.length} clips`
    );

    const kit = body.brandKitId
      ? await BrandKit.findOne({ _id: body.brandKitId, userId: authUser.userId }).lean()
      : null;

    const coordsMap: Record<(typeof WATERMARK_POSITIONS)[number], { x: number; y: number }> = {
      "top-left": { x: 0.14, y: 0.08 },
      "top-right": { x: 0.86, y: 0.08 },
      "bottom-left": { x: 0.14, y: 0.88 },
      "bottom-right": { x: 0.86, y: 0.88 },
    };

    const queuedJobs: Array<{ clipId: string; jobId: string; queuePosition: number }> = [];
    let chargedRefundCount = 0;

    for (const clip of clips) {
      try {
        const nextDoc = {
          ...clip.editDoc,
          subtitleStyle: {
            ...clip.editDoc.subtitleStyle,
            ...(kit
              ? {
                  preset: kit.subtitlePreset as SubtitleStylePreset,
                  fontSize: kit.subtitleFontSize,
                  accentColor: kit.accentColor,
                  textColor: kit.subtitleTextColor,
                  uppercase: kit.subtitleUppercase,
                }
              : {}),
            ...(body.subtitlePreset ? { preset: body.subtitlePreset as SubtitleStylePreset } : {}),
          },
          colour: {
            ...clip.editDoc.colour,
            ...(body.colourPreset ? { preset: body.colourPreset as ColourPresetId } : {}),
          },
          ...(body.skillId ? { skillOverlay: body.skillId } : kit?.defaultSkillId ? { skillOverlay: kit.defaultSkillId } : {}),
          ...(kit
            ? {
                brandOverlay: {
                  ...(kit.logoAssetId ? { logoAssetId: kit.logoAssetId } : {}),
                  ...(coordsMap[kit.watermarkPosition as (typeof WATERMARK_POSITIONS)[number]] ??
                    coordsMap["top-right"]),
                  scale: kit.watermarkScale,
                  opacity: kit.watermarkOpacity,
                  ...(kit.introText ? { introText: kit.introText } : {}),
                  ...(kit.outroText ? { outroText: kit.outroText } : {}),
                  primaryColor: kit.primaryColor,
                  accentColor: kit.accentColor,
                },
              }
            : {}),
        };

        clip.editDoc = nextDoc;
        clip.markModified("editDoc");
        await clip.save();

        const job = await Job.create({
          userId: authUser.userId,
          projectId: clip.projectId,
          clipId: clip._id,
          type: "export_clip",
          status: "queued",
          step: "bundling",
          progress: 0,
          message: `Batch export · ${body.aspectRatio} ${quality} ${fps}fps`,
        });

        const enq = await enqueueExportJob({
          jobDocId: job._id.toString(),
          projectId: clip.projectId.toString(),
          clipId: clip._id.toString(),
          userId: authUser.userId.toString(),
          aspectRatio: body.aspectRatio,
          quality,
          fps,
          showWatermark,
          priority,
        });

        queuedJobs.push({
          clipId: clip._id.toString(),
          jobId: job._id.toString(),
          queuePosition: enq.queuePosition,
        });
      } catch {
        chargedRefundCount += 1;
      }
    }

    if (chargedRefundCount > 0) {
      await refundCredits(authUser.userId, getCreditCosts().exportClip * chargedRefundCount);
    }

    if (queuedJobs.length > 0) {
      await createNotification({
        userId: authUser.userId,
        type: "batch_export_ready",
        title: `Batch export queued (${queuedJobs.length} reels)`,
        message: `All reels in "${project.title}" are queued for ${body.aspectRatio} ${quality} export.`,
        href: `/projects/${project._id.toString()}`,
      });
    }

    res.status(202).json({
      queuedCount: queuedJobs.length,
      failedCount: chargedRefundCount,
      jobs: queuedJobs,
      creditsCharged: getCreditCosts().exportClip * queuedJobs.length,
    });
  })
);

/**
 * DELETE /api/projects/:id
 * Deletes an owned project, its clips, jobs, and backing R2 video object.
 */
projectRouter.delete(
  "/:id",
  validate({ params: projectIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const project = await Project.findOneAndDelete({
      _id: req.params.id,
      userId: authUser.userId,
    });

    if (!project) {
      throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found");
    }

    await Promise.allSettled([
      Clip.deleteMany({ projectId: project._id, userId: authUser.userId }),
      Job.deleteMany({ projectId: project._id, userId: authUser.userId }),
      deleteR2Object(project.r2Key),
    ]);

    res.json({ deletedProjectId: project._id.toString() });
  })
);
