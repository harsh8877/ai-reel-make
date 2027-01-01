import { Router } from "express";
import { env } from "../config/env.js";
import { createPresignedReadUrl } from "../config/r2.js";
import { requireAuth } from "../middleware/auth.js";
import { jobPollRateLimiter } from "../middleware/rate-limit.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { jobIdParamsSchema } from "../schemas/clip.schema.js";
import { Job } from "../models/Job.js";
import { getExportQueuePosition } from "../worker/queue.js";

export const jobRouter = Router();

jobRouter.use(jobPollRateLimiter);
jobRouter.use(requireAuth);

/**
 * GET /api/jobs/:jobId
 * Returns job progress, live queue position (for waiting export jobs),
 * and a freshly signed R2 download link when an export is completed and unexpired.
 */
jobRouter.get(
  "/:jobId",
  validate({ params: jobIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const job = await Job.findOne({
      _id: req.params.jobId,
      userId: authUser.userId,
    }).lean();

    if (!job) {
      throw new AppError(404, "JOB_NOT_FOUND", "Job not found");
    }

    let queuePosition: number | null = null;
    if (
      job.type === "export_clip" &&
      (job.status === "pending" || job.status === "queued")
    ) {
      queuePosition = await getExportQueuePosition(job._id.toString());
    }

    let downloadUrl: string | null = null;
    const isExpired =
      Boolean(job.deletedAt) ||
      Boolean(job.expiresAt && new Date(job.expiresAt) <= new Date());

    if (
      job.type === "export_clip" &&
      job.status === "completed" &&
      job.outputKey &&
      !isExpired
    ) {
      downloadUrl = await createPresignedReadUrl(
        job.outputKey,
        env.EXPORT_DOWNLOAD_EXPIRES_SEC
      );
    }

    res.json({
      job,
      queuePosition,
      downloadUrl,
      expired: isExpired,
      expiresAt: job.expiresAt ?? null,
    });
  })
);
