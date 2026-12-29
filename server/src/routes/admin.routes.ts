import { Router } from "express";
import { z } from "zod";
import { deleteR2Object } from "../config/r2.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { AbuseReport, REPORT_STATUSES } from "../models/AbuseReport.js";
import { BackupEntry } from "../models/BackupRecord.js";
import { Clip } from "../models/Clip.js";
import { ErrorEvent } from "../models/ErrorEvent.js";
import { Generation } from "../models/Generation.js";
import { Job } from "../models/Job.js";
import { Project } from "../models/Project.js";
import { SpendLedger } from "../models/SpendLedger.js";
import { User } from "../models/User.js";
import { objectIdSchema } from "../schemas/project.schema.js";
import { runDatabaseBackup } from "../services/backup.js";
import { logJson } from "../services/logger.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

/**
 * GET /api/admin/overview
 * Live aggregated metrics across users, jobs, failures, AI spend, moderation, reports, and errors.
 */
adminRouter.get(
  "/overview",
  asyncHandler(async (_req, res) => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const [
      userCount,
      blockedUsersCount,
      proUsersCount,
      projectCount,
      pendingModerationCount,
      activeJobsCount,
      failedJobsCount,
      openReportsCount,
      unresolvedErrorsCount,
      todaySpendLedger,
      totalGenSpendAgg,
      latestBackup,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isBlocked: true }),
      User.countDocuments({ plan: "pro" }),
      Project.countDocuments(),
      Project.countDocuments({ moderationStatus: { $in: ["pending", "flagged"] } }),
      Job.countDocuments({ status: { $in: ["pending", "queued", "processing"] } }),
      Job.countDocuments({ status: "failed" }),
      AbuseReport.countDocuments({ status: { $in: ["open", "reviewing"] } }),
      ErrorEvent.countDocuments({ resolved: false }),
      SpendLedger.findOne({ scope: "site", scopeId: "global", dayKey: todayKey }).lean(),
      Generation.aggregate<{ totalUsd: number; count: number }>([
        { $match: { status: "completed" } },
        {
          $group: {
            _id: null,
            totalUsd: { $sum: "$actualCostUsd" },
            count: { $sum: 1 },
          },
        },
      ]),
      BackupEntry.findOne({ status: "completed" }).sort({ createdAt: -1 }).lean(),
    ]);

    res.json({
      users: { total: userCount, blocked: blockedUsersCount, pro: proUsersCount },
      projects: { total: projectCount, pendingModeration: pendingModerationCount },
      jobs: { active: activeJobsCount, failed: failedJobsCount },
      reports: { open: openReportsCount },
      errors: { unresolved: unresolvedErrorsCount },
      aiCost: {
        todayUsd: Math.round((todaySpendLedger?.reservedUsd ?? 0) * 10000) / 10000,
        todayCount: todaySpendLedger?.jobCount ?? 0,
        totalCompletedUsd: Math.round((totalGenSpendAgg[0]?.totalUsd ?? 0) * 10000) / 10000,
        totalCompletedCount: totalGenSpendAgg[0]?.count ?? 0,
      },
      latestBackup,
    });
  })
);

/**
 * GET /api/admin/users
 */
adminRouter.get(
  "/users",
  asyncHandler(async (_req, res) => {
    const users = await User.find()
      .sort({ createdAt: -1 })
      .limit(200)
      .select("email displayName role plan planExpiresAt creditsBalance isBlocked blockedReason blockedAt createdAt")
      .lean();

    res.json({ users });
  })
);

const blockUserSchema = z.object({
  blocked: z.boolean(),
  reason: z.string().trim().max(400).optional(),
});

/**
 * PATCH /api/admin/users/:userId/block
 */
adminRouter.patch(
  "/users/:userId/block",
  validate({
    params: z.object({ userId: objectIdSchema }),
    body: blockUserSchema,
  }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const targetId = req.params.userId!;
    const { blocked, reason } = req.body as z.infer<typeof blockUserSchema>;

    if (targetId === authUser.userId.toString()) {
      throw new AppError(400, "CANNOT_BLOCK_SELF", "Administrators cannot block themselves.");
    }

    const updated = await User.findByIdAndUpdate(
      targetId,
      {
        $set: {
          isBlocked: blocked,
          blockedReason: blocked ? reason || "Blocked by administrator." : undefined,
          blockedAt: blocked ? new Date() : undefined,
        },
      },
      { new: true }
    )
      .select("email displayName role plan creditsBalance isBlocked blockedReason blockedAt")
      .lean();

    if (!updated) throw new AppError(404, "USER_NOT_FOUND", "User not found");

    logJson("warn", "admin_user_block_updated", {
      adminUserId: authUser.userId.toString(),
      targetUserId: targetId,
      blocked,
    });

    res.json({ user: updated });
  })
);

/**
 * GET /api/admin/jobs
 */
adminRouter.get(
  "/jobs",
  asyncHandler(async (_req, res) => {
    const jobs = await Job.find()
      .sort({ createdAt: -1 })
      .limit(150)
      .populate("userId", "email displayName")
      .populate("projectId", "title")
      .lean();
    res.json({ jobs });
  })
);

/**
 * GET /api/admin/failures
 * Aggregates failed jobs, failed/blocked AI generations, and unresolved/recent error events.
 */
adminRouter.get(
  "/failures",
  asyncHandler(async (_req, res) => {
    const [failedJobs, failedGenerations, errorEvents] = await Promise.all([
      Job.find({ status: "failed" })
        .sort({ updatedAt: -1 })
        .limit(80)
        .populate("userId", "email")
        .lean(),
      Generation.find({ status: { $in: ["failed", "blocked"] } })
        .sort({ updatedAt: -1 })
        .limit(80)
        .populate("userId", "email")
        .lean(),
      ErrorEvent.find().sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    res.json({ failedJobs, failedGenerations, errorEvents });
  })
);

/**
 * PATCH /api/admin/errors/:errorId/resolve
 */
adminRouter.patch(
  "/errors/:errorId/resolve",
  validate({ params: z.object({ errorId: objectIdSchema }) }),
  asyncHandler(async (req, res) => {
    const updated = await ErrorEvent.findByIdAndUpdate(
      req.params.errorId,
      { $set: { resolved: true } },
      { new: true }
    ).lean();
    if (!updated) throw new AppError(404, "ERROR_NOT_FOUND", "Error event not found");
    res.json({ errorEvent: updated });
  })
);

/**
 * GET /api/admin/ai-cost
 * Returns real SpendLedger daily site costs and top spending users.
 */
adminRouter.get(
  "/ai-cost",
  asyncHandler(async (_req, res) => {
    const [dailySiteLedger, topUsers, byModel] = await Promise.all([
      SpendLedger.find({ scope: "site", scopeId: "global" })
        .sort({ dayKey: -1 })
        .limit(30)
        .lean(),
      Generation.aggregate<{ _id: string; totalUsd: number; count: number }>([
        { $match: { status: "completed" } },
        {
          $group: {
            _id: "$userId",
            totalUsd: { $sum: "$actualCostUsd" },
            count: { $sum: 1 },
          },
        },
        { $sort: { totalUsd: -1 } },
        { $limit: 20 },
      ]),
      Generation.aggregate<{ _id: string; totalUsd: number; count: number }>([
        { $match: { status: "completed" } },
        {
          $group: {
            _id: "$providerModel",
            totalUsd: { $sum: "$actualCostUsd" },
            count: { $sum: 1 },
          },
        },
        { $sort: { totalUsd: -1 } },
      ]),
    ]);

    const userIds = topUsers.map((u) => u._id);
    const userDocs = await User.find({ _id: { $in: userIds } })
      .select("email displayName")
      .lean();
    const userMap = new Map(userDocs.map((u) => [u._id.toString(), u]));

    res.json({
      dailySiteLedger,
      byModel,
      topUsers: topUsers.map((u) => ({
        userId: String(u._id),
        email: userMap.get(String(u._id))?.email ?? "deleted-user",
        totalUsd: Math.round(u.totalUsd * 10000) / 10000,
        count: u.count,
      })),
    });
  })
);

/**
 * GET /api/admin/moderation
 */
adminRouter.get(
  "/moderation",
  asyncHandler(async (_req, res) => {
    const projects = await Project.find()
      .sort({ createdAt: -1 })
      .limit(120)
      .populate("userId", "email displayName isBlocked")
      .lean();
    res.json({ projects });
  })
);

const moderateProjectSchema = z.object({
  status: z.enum(["approved", "flagged", "removed"]),
  reason: z.string().trim().max(400).optional(),
});

/**
 * PATCH /api/admin/moderation/:projectId
 */
adminRouter.patch(
  "/moderation/:projectId",
  validate({
    params: z.object({ projectId: objectIdSchema }),
    body: moderateProjectSchema,
  }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { status, reason } = req.body as z.infer<typeof moderateProjectSchema>;

    const project = await Project.findById(req.params.projectId);
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found");

    if (status === "removed") {
      // Remove stored R2 media & clips for violating upload
      const clips = await Clip.find({ projectId: project._id }).lean();
      const keys = [project.r2Key];
      for (const c of clips) {
        if (c.videoKey) keys.push(c.videoKey);
        if (c.thumbnailKey) keys.push(c.thumbnailKey);
        if (c.coverKey) keys.push(c.coverKey);
        for (const k of c.filmstripKeys ?? []) keys.push(k);
        for (const k of c.maskKeys ?? []) keys.push(k);
      }
      await Promise.allSettled(keys.map((k) => deleteR2Object(k)));
      await Clip.deleteMany({ projectId: project._id });
      project.status = "failed";
      project.errorMessage = "Removed by moderation.";
    }

    project.moderationStatus = status;
    project.moderationReason = reason;
    project.moderatedBy = authUser.userId;
    project.moderatedAt = new Date();
    await project.save();

    res.json({ project });
  })
);

/**
 * GET /api/admin/reports
 */
adminRouter.get(
  "/reports",
  asyncHandler(async (_req, res) => {
    const reports = await AbuseReport.find().sort({ createdAt: -1 }).limit(150).lean();
    res.json({ reports });
  })
);

const updateReportSchema = z.object({
  status: z.enum(REPORT_STATUSES),
  resolutionNote: z.string().trim().max(800).optional(),
});

/**
 * PATCH /api/admin/reports/:reportId
 */
adminRouter.patch(
  "/reports/:reportId",
  validate({
    params: z.object({ reportId: objectIdSchema }),
    body: updateReportSchema,
  }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { status, resolutionNote } = req.body as z.infer<typeof updateReportSchema>;
    const updated = await AbuseReport.findByIdAndUpdate(
      req.params.reportId,
      {
        $set: {
          status,
          resolutionNote,
          resolvedBy: authUser.userId,
          resolvedAt: status === "resolved" || status === "dismissed" ? new Date() : undefined,
        },
      },
      { new: true }
    ).lean();
    if (!updated) throw new AppError(404, "REPORT_NOT_FOUND", "Report not found");
    res.json({ report: updated });
  })
);

/**
 * GET /api/admin/backups & POST /api/admin/backups
 */
adminRouter.get(
  "/backups",
  asyncHandler(async (_req, res) => {
    const backups = await BackupEntry.find().sort({ createdAt: -1 }).limit(50).lean();
    res.json({ backups });
  })
);

adminRouter.post(
  "/backups",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const entry = await runDatabaseBackup({
      triggeredBy: "admin",
      adminUserId: authUser.userId.toString(),
    });
    res.status(201).json({ backup: entry });
  })
);
