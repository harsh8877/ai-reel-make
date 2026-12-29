import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import {
  clipIdParamsSchema,
  editDocSchema,
  listClipsQuerySchema,
  updateClipBodySchema,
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
import { Clip } from "../models/Clip.js";
import { Job } from "../models/Job.js";
import { Project } from "../models/Project.js";
import { createPresignedReadUrl, deleteR2Object } from "../config/r2.js";
import { enqueueExportJob } from "../worker/queue.js";

/**
 * Attaches short-lived signed R2 GET URLs for `videoUrl` and `thumbnailUrl`.
 */
async function attachSignedClipUrls<
  T extends { videoKey?: string | null; thumbnailKey?: string | null }
>(clip: T): Promise<T & { videoUrl: string | null; thumbnailUrl: string | null }> {
  const [videoUrl, thumbnailUrl] = await Promise.all([
    clip.videoKey ? createPresignedReadUrl(clip.videoKey, 3600).catch(() => null) : Promise.resolve(null),
    clip.thumbnailKey ? createPresignedReadUrl(clip.thumbnailKey, 3600).catch(() => null) : Promise.resolve(null),
  ]);
  return { ...clip, videoUrl, thumbnailUrl };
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
    ]);

    res.json({ deletedClipId: deleted._id.toString() });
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

    const job = await Job.create({
      userId: authUser.userId,
      projectId: clip.projectId,
      clipId: clip._id,
      type: "export_clip",
      status: "queued",
      step: "bundling",
      progress: 0,
      message: "Queued for 1080×1920 Remotion export",
    });

    const { queuePosition } = await enqueueExportJob({
      jobDocId: job._id.toString(),
      projectId: clip.projectId.toString(),
      clipId: clip._id.toString(),
      userId: authUser.userId.toString(),
    });

    res.status(202).json({
      job,
      queuePosition,
    });
  })
);
