import rateLimit from "express-rate-limit";
import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { getNextUtcMidnight, User } from "../models/User.js";
import { AppError } from "./error-handler.js";

/**
 * Global API rate limiter (protects all endpoints from bursts).
 * Health checks and authenticated job-status polls use their own handling so
 * normal progress polling never locks out the user's session with 429s.
 */
export const globalRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX_REQUESTS,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (req) =>
    req.path === "/health" ||
    (req.method === "GET" && req.path.startsWith("/api/jobs/")),
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Please slow down and try again shortly.",
      },
    });
  },
});

/**
 * Dedicated generous rate limiter for GET /api/jobs/:jobId polling.
 */
export const jobPollRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: Math.max(600, env.RATE_LIMIT_MAX_REQUESTS * 5),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: "RATE_LIMITED",
        message: "Too many status checks. Please wait a moment and try again.",
      },
    });
  },
});

/**
 * Stricter per-user/IP limiter for upload initialization and confirmation routes.
 */
export const uploadRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: env.UPLOAD_RATE_LIMIT_MAX_REQUESTS,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.authUser?.firebaseUid ?? req.ip ?? "unknown",
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: "UPLOAD_RATE_LIMITED",
        message: "Upload rate limit reached for this hour. Please try again later.",
      },
    });
  },
});

/**
 * Enforces per-user daily upload quota stored in MongoDB (resets at UTC midnight).
 */
export const enforceDailyUploadQuota: RequestHandler = async (req, res, next) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }

    const user = await User.findById(authUser.userId);
    if (!user) {
      next(new AppError(401, "UNAUTHORIZED", "User record not found"));
      return;
    }

    const now = new Date();
    if (!user.dailyResetAt || user.dailyResetAt <= now) {
      user.dailyUploadCount = 0;
      user.dailyResetAt = getNextUtcMidnight();
      await user.save();
    }

    const remaining = Math.max(0, env.DAILY_UPLOAD_LIMIT - user.dailyUploadCount);
    res.setHeader("X-Daily-Upload-Limit", String(env.DAILY_UPLOAD_LIMIT));
    res.setHeader("X-Daily-Upload-Remaining", String(remaining));

    if (user.dailyUploadCount >= env.DAILY_UPLOAD_LIMIT) {
      next(
        new AppError(
          429,
          "DAILY_LIMIT_EXCEEDED",
          `Daily upload limit of ${env.DAILY_UPLOAD_LIMIT} videos reached. Quota resets at ${user.dailyResetAt.toISOString()}.`,
          { resetAt: user.dailyResetAt.toISOString(), limit: env.DAILY_UPLOAD_LIMIT }
        )
      );
      return;
    }

    next();
  } catch (err) {
    next(err);
  }
};

/**
 * Atomically increments the user's daily upload counter after an upload is confirmed.
 */
export async function consumeDailyUploadQuota(userId: string): Promise<{
  count: number;
  remaining: number;
}> {
  const now = new Date();
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "User not found");
  }

  if (!user.dailyResetAt || user.dailyResetAt <= now) {
    user.dailyUploadCount = 1;
    user.dailyResetAt = getNextUtcMidnight();
  } else {
    user.dailyUploadCount += 1;
  }

  await user.save();
  return {
    count: user.dailyUploadCount,
    remaining: Math.max(0, env.DAILY_UPLOAD_LIMIT - user.dailyUploadCount),
  };
}
