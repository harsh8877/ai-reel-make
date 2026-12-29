import { deleteR2Object } from "../config/r2.js";
import { Job } from "../models/Job.js";

/**
 * Deletes exported MP4 files from Cloudflare R2 after their 7-day retention window expires.
 * Pair with a Cloudflare R2 Object Lifecycle Rule on prefix `exports/` (Delete after 7 days)
 * as defense-in-depth.
 */
export async function cleanupExpiredExports(): Promise<{ deletedCount: number }> {
  const now = new Date();
  const expiredJobs = await Job.find({
    type: "export_clip",
    outputKey: { $exists: true, $ne: null },
    expiresAt: { $lte: now },
    deletedAt: { $exists: false },
  }).limit(100);

  let deletedCount = 0;

  for (const job of expiredJobs) {
    if (!job.outputKey) continue;
    try {
      await deleteR2Object(job.outputKey);
    } catch (err) {
      console.error(
        `[cleanup] Failed to delete R2 key "${job.outputKey}" for job ${job._id.toString()}:`,
        err
      );
      continue;
    }

    job.outputKey = undefined;
    job.deletedAt = new Date();
    job.message = "Export file deleted after 7-day retention period.";
    await job.save();
    deletedCount += 1;
  }

  if (deletedCount > 0) {
    console.log(`[cleanup] Deleted ${deletedCount} expired export file(s) from R2.`);
  }

  return { deletedCount };
}
