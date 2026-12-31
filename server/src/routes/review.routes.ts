import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { createPresignedReadUrl } from "../config/r2.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { Clip } from "../models/Clip.js";
import { createNotification } from "../models/Notification.js";
import { ReviewLink } from "../models/ReviewLink.js";
import { objectIdSchema } from "../schemas/project.schema.js";

const clipIdParamsSchema = z.object({
  clipId: objectIdSchema,
});

const tokenParamsSchema = z.object({
  token: z.string().trim().min(8).max(80),
});

const resolveCommentParamsSchema = z.object({
  token: z.string().trim().min(8).max(80),
  commentId: z.string().trim().min(1).max(80),
});

const postCommentBodySchema = z.object({
  authorName: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(500),
  frame: z.number().int().min(0),
});

export const reviewRouter = Router();

/**
 * PUBLIC: GET /api/reviews/:token
 * Read-only client review preview link (signed video URL + comments, zero private fields).
 */
reviewRouter.get(
  "/:token",
  validate({ params: tokenParamsSchema }),
  asyncHandler(async (req, res) => {
    const link = await ReviewLink.findOne({ token: req.params.token }).lean();
    if (!link) {
      throw new AppError(404, "REVIEW_NOT_FOUND", "Review link not found.");
    }
    if (link.expiresAt.getTime() <= Date.now()) {
      throw new AppError(410, "REVIEW_EXPIRED", "This client review link has expired.");
    }

    const clip = await Clip.findById(link.clipId)
      .select("title durationSec videoKey thumbnailKey coverKey editDoc.fps")
      .lean();
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Reviewed clip no longer exists.");
    }

    const [videoUrl, thumbnailUrl, coverUrl] = await Promise.all([
      clip.videoKey ? createPresignedReadUrl(clip.videoKey, 3600).catch(() => null) : null,
      clip.thumbnailKey ? createPresignedReadUrl(clip.thumbnailKey, 3600).catch(() => null) : null,
      clip.coverKey ? createPresignedReadUrl(clip.coverKey, 3600).catch(() => null) : null,
    ]);

    res.json({
      review: {
        token: link.token,
        allowComments: link.allowComments,
        expiresAt: link.expiresAt,
        comments: [...link.comments].sort((a, b) => a.frame - b.frame),
      },
      clip: {
        title: clip.title,
        durationSec: clip.durationSec,
        fps: clip.editDoc?.fps ?? 30,
        videoUrl,
        thumbnailUrl,
        coverUrl,
      },
    });
  })
);

/**
 * PUBLIC: POST /api/reviews/:token/comments
 * Saves client timestamped comment AND automatically inserts it into `Clip.editDoc.markers`
 * so the editor sees every client note directly on the timeline!
 */
reviewRouter.post(
  "/:token/comments",
  validate({ params: tokenParamsSchema, body: postCommentBodySchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof postCommentBodySchema>;
    const link = await ReviewLink.findOne({ token: req.params.token });
    if (!link) {
      throw new AppError(404, "REVIEW_NOT_FOUND", "Review link not found.");
    }
    if (link.expiresAt.getTime() <= Date.now()) {
      throw new AppError(410, "REVIEW_EXPIRED", "This review link has expired.");
    }
    if (!link.allowComments) {
      throw new AppError(403, "COMMENTS_DISABLED", "Comments are disabled for this link.");
    }

    const clip = await Clip.findById(link.clipId);
    const fps = clip?.editDoc?.fps ?? 30;
    const maxFrame = clip?.editDoc?.trim?.to ?? Math.max(body.frame, 30);
    const safeFrame = Math.min(Math.max(0, body.frame), maxFrame);
    const timeSec = Number((safeFrame / fps).toFixed(2));
    const commentId = `rc-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    const comment = {
      id: commentId,
      authorName: body.authorName,
      text: body.text,
      frame: safeFrame,
      timeSec,
      resolved: false,
      createdAt: new Date(),
    };

    link.comments.push(comment);
    await link.save();

    const mm = Math.floor(timeSec / 60);
    const ss = String(Math.floor(timeSec % 60)).padStart(2, "0");
    await createNotification({
      userId: link.userId,
      type: "client_comment",
      title: `Client commented at ${mm}:${ss}`,
      message: `${body.authorName}: ${body.text.slice(0, 120)}`,
      href: `/editor/${link.clipId.toString()}`,
    });

    // Sync directly onto Clip.editDoc.markers so editors see client feedback on timeline!
    if (clip && clip.editDoc) {
      const existingMarkers = Array.isArray(clip.editDoc.markers) ? clip.editDoc.markers : [];
      const markerLabel = `${body.authorName}: ${body.text}`.slice(0, 78);
      clip.editDoc = {
        ...clip.editDoc,
        markers: [
          ...existingMarkers,
          {
            id: `review-${commentId}`,
            frame: safeFrame,
            label: markerLabel,
            color: "#34D399",
          },
        ],
      };
      clip.markModified("editDoc");
      await clip.save();
    }

    res.status(201).json({ comment });
  })
);

/* Authenticated editor endpoints below */
reviewRouter.use(requireAuth);

/**
 * POST /api/reviews/clip/:clipId
 * Creates or returns the active client review link for a clip.
 */
reviewRouter.post(
  "/clip/:clipId",
  validate({ params: clipIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const clip = await Clip.findOne({
      _id: req.params.clipId,
      userId: authUser.userId,
    }).lean();
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found.");
    }

    let link = await ReviewLink.findOne({
      userId: authUser.userId,
      clipId: clip._id,
      expiresAt: { $gt: new Date() },
    });

    if (!link) {
      const token = crypto.randomBytes(10).toString("hex");
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 14 days
      link = await ReviewLink.create({
        token,
        userId: authUser.userId,
        clipId: clip._id,
        projectId: clip.projectId,
        allowComments: true,
        expiresAt,
        comments: [],
      });
    }

    res.json({
      reviewLink: {
        token: link.token,
        sharePath: `/share/${link.token}`,
        expiresAt: link.expiresAt,
        commentsCount: link.comments.length,
        comments: link.comments,
      },
    });
  })
);

/**
 * PATCH /api/reviews/:token/comments/:commentId
 * Marks a client review comment resolved/unresolved.
 */
reviewRouter.patch(
  "/:token/comments/:commentId",
  validate({
    params: resolveCommentParamsSchema,
    body: z.object({ resolved: z.boolean() }),
  }),
  asyncHandler(async (req, res) => {
    const link = await ReviewLink.findOne({
      token: req.params.token,
      userId: req.authUser!.userId,
    });
    if (!link) {
      throw new AppError(404, "REVIEW_NOT_FOUND", "Review link not found.");
    }

    const comment = link.comments.find((c) => c.id === req.params.commentId);
    if (!comment) {
      throw new AppError(404, "COMMENT_NOT_FOUND", "Comment not found.");
    }

    comment.resolved = Boolean((req.body as { resolved: boolean }).resolved);
    await link.save();
    res.json({ comment });
  })
);
