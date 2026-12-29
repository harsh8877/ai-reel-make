import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { AbuseReport, REPORT_CATEGORIES } from "../models/AbuseReport.js";
import { logJson, recordErrorEvent } from "../services/logger.js";

const publicSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many submissions. Please wait 15 minutes before trying again.",
    },
  },
});

const createReportSchema = z.object({
  reporterEmail: z.string().trim().email().max(180),
  category: z.enum(REPORT_CATEGORIES),
  targetType: z.enum(["project", "clip", "user", "generation", "general"]).default("general"),
  targetId: z.string().trim().max(120).optional(),
  subject: z.string().trim().min(3).max(160),
  details: z.string().trim().min(10).max(3000),
});

export const reportRouter = Router();

/**
 * POST /api/reports
 * Submits an abuse report or support message directly into MongoDB for admin triage.
 */
reportRouter.post(
  "/",
  publicSubmitLimiter,
  validate({ body: createReportSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createReportSchema>;

    const report = await AbuseReport.create({
      reporterUserId: req.authUser?.userId,
      reporterEmail: body.reporterEmail,
      category: body.category,
      targetType: body.targetType,
      targetId: body.targetId || undefined,
      subject: body.subject,
      details: body.details,
      status: "open",
    });

    logJson("info", "abuse_report_created", {
      reportId: report._id.toString(),
      category: body.category,
      targetType: body.targetType,
    });

    res.status(201).json({
      reportId: report._id.toString(),
      status: report.status,
      message: "Thank you. Your report has been logged for review.",
    });
  })
);

const clientErrorSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  route: z.string().trim().max(300).optional(),
  stack: z.string().max(2000).optional(),
  code: z.string().trim().max(80).optional(),
});

export const monitoringRouter = Router();

/**
 * POST /api/monitoring/client-error
 * Captures real frontend runtime errors for admin error monitoring (rate-limited).
 */
monitoringRouter.post(
  "/client-error",
  publicSubmitLimiter,
  validate({ body: clientErrorSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof clientErrorSchema>;
    await recordErrorEvent({
      source: "client",
      level: "error",
      code: body.code ?? "CLIENT_ERROR",
      message: body.message,
      route: body.route,
      stack: body.stack,
      requestId: req.requestId,
      userId: req.authUser?.userId?.toString(),
    });
    res.status(202).json({ recorded: true });
  })
);
