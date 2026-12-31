import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { Clip } from "../models/Clip.js";
import { SOCIAL_PLATFORMS, SocialPost } from "../models/SocialPost.js";
import { objectIdSchema } from "../schemas/project.schema.js";

const createSocialPostSchema = z.object({
  clipId: objectIdSchema,
  platform: z.enum(SOCIAL_PLATFORMS),
  title: z.string().trim().max(160).optional(),
  caption: z.string().trim().max(2200).optional(),
  hashtags: z.array(z.string().trim().max(60)).max(30).optional(),
  scheduledAt: z.string().datetime().optional(),
  publishNow: z.boolean().default(false),
});

const postIdParamsSchema = z.object({
  postId: objectIdSchema,
});

const clipQuerySchema = z.object({
  clipId: objectIdSchema.optional(),
});

export const socialRouter = Router();

socialRouter.use(requireAuth);

/**
 * GET /api/social-posts?clipId=...
 * Lists scheduled/published social posts for the current user (plus server OAuth status).
 */
socialRouter.get(
  "/",
  validate({ query: clipQuerySchema }),
  asyncHandler(async (req, res) => {
    const clipId = req.query.clipId as string | undefined;
    const posts = await SocialPost.find({
      userId: req.authUser!.userId,
      ...(clipId ? { clipId } : {}),
    })
      .sort({ scheduledAt: -1 })
      .limit(50)
      .lean();

    res.json({
      posts,
      connectors: {
        instagramReels: Boolean(process.env.IG_ACCESS_TOKEN && process.env.IG_USER_ID),
        youtubeShorts: Boolean(process.env.YT_ACCESS_TOKEN),
      },
    });
  })
);

/**
 * POST /api/social-posts
 * Schedules or publishes a reel to Instagram Reels or YouTube Shorts.
 * When platform OAuth env vars are not configured, records an honest `"scheduled"` queue entry
 * without faking an external API publish.
 */
socialRouter.post(
  "/",
  validate({ body: createSocialPostSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as z.infer<typeof createSocialPostSchema>;

    const clip = await Clip.findOne({
      _id: body.clipId,
      userId: authUser.userId,
    }).lean();
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found.");
    }

    const scheduledAt = body.scheduledAt
      ? new Date(body.scheduledAt)
      : new Date(Date.now() + 60 * 60 * 1000);

    const hasIgCreds = Boolean(process.env.IG_ACCESS_TOKEN && process.env.IG_USER_ID);
    const hasYtCreds = Boolean(process.env.YT_ACCESS_TOKEN);
    const isConnected =
      body.platform === "instagram_reels" ? hasIgCreds : hasYtCreds;

    const note = body.publishNow && !isConnected
      ? `Queued as scheduled — connect ${
          body.platform === "instagram_reels"
            ? "IG_ACCESS_TOKEN / IG_USER_ID"
            : "YT_ACCESS_TOKEN"
        } on server to auto-publish live.`
      : isConnected
        ? "Connected and queued for publishing."
        : "Saved to publish schedule.";

    const post = await SocialPost.create({
      userId: authUser.userId,
      clipId: clip._id,
      projectId: clip.projectId,
      platform: body.platform,
      title: body.title ?? clip.title,
      caption: body.caption ?? clip.caption ?? "",
      hashtags: body.hashtags ?? clip.hashtags ?? [],
      scheduledAt,
      status: "scheduled",
      externalNote: note,
    });

    res.status(201).json({
      post,
      connected: isConnected,
    });
  })
);

/**
 * DELETE /api/social-posts/:postId
 */
socialRouter.delete(
  "/:postId",
  validate({ params: postIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const deleted = await SocialPost.findOneAndDelete({
      _id: req.params.postId,
      userId: req.authUser!.userId,
    }).lean();
    if (!deleted) {
      throw new AppError(404, "POST_NOT_FOUND", "Scheduled post not found.");
    }
    res.json({ deleted: true, id: req.params.postId });
  })
);
