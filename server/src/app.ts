import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { ALLOWED_ORIGINS, env } from "./config/env.js";
import { globalRateLimiter } from "./middleware/rate-limit.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { logJson } from "./services/logger.js";
import { healthRouter } from "./routes/health.routes.js";
import { projectRouter } from "./routes/project.routes.js";
import { jobRouter } from "./routes/job.routes.js";
import { clipRouter } from "./routes/clip.routes.js";
import { assetRouter } from "./routes/asset.routes.js";
import { userRouter } from "./routes/user.routes.js";
import { generationRouter } from "./routes/generation.routes.js";
import { billingRouter, razorpayWebhookHandler } from "./routes/billing.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { monitoringRouter, reportRouter } from "./routes/report.routes.js";
import { skillRouter } from "./routes/skill.routes.js";
import { brandKitRouter } from "./routes/brand-kit.routes.js";
import { reviewRouter } from "./routes/review.routes.js";
import { socialRouter } from "./routes/social.routes.js";
import { notificationRouter } from "./routes/notification.routes.js";

export function createApp(): express.Express {
  const app = express();

  app.set("trust proxy", 1);

  // Security headers
  app.use(helmet());

  // Request correlation ID & structured JSON request log
  app.use((req, res, next) => {
    const start = Date.now();
    const requestId = crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    res.on("finish", () => {
      if (req.originalUrl === "/health") return;
      logJson(res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info", "http_request", {
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  // Strict CORS allowlist
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || ALLOWED_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      exposedHeaders: [
        "X-Daily-Upload-Limit",
        "X-Daily-Upload-Remaining",
        "RateLimit-Limit",
        "RateLimit-Remaining",
      ],
    })
  );

  // Razorpay verified webhook MUST receive raw unparsed bytes BEFORE express.json()
  app.post(
    "/api/billing/webhook",
    express.raw({ type: "application/json" }),
    razorpayWebhookHandler
  );

  // Body parsing with conservative size cap (video uploads bypass Express via R2 presigned URLs)
  app.use(express.json({ limit: "2mb" }));

  // Global rate limit
  app.use(globalRateLimiter);

  // Public health check
  app.use("/health", healthRouter);

  // Private authenticated routes (Firebase ID token verified inside each router)
  app.use("/api/projects", projectRouter);
  app.use("/api/jobs", jobRouter);
  app.use("/api/clips", clipRouter);
  app.use("/api/assets", assetRouter);
  app.use("/api/users", userRouter);
  app.use("/api/generations", generationRouter);
  app.use("/api/billing", billingRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/reports", reportRouter);
  app.use("/api/monitoring", monitoringRouter);
  app.use("/api/skills", skillRouter);
  app.use("/api/brand-kits", brandKitRouter);
  app.use("/api/reviews", reviewRouter);
  app.use("/api/social-posts", socialRouter);
  app.use("/api/notifications", notificationRouter);

  // 404 + central error handler
  app.use(notFoundHandler);
  app.use(errorHandler);

  if (env.NODE_ENV !== "test") {
    console.log(`[app] Express initialized (CORS: ${ALLOWED_ORIGINS.join(", ")})`);
  }

  return app;
}
