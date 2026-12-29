import type { ErrorRequestHandler, RequestHandler } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logJson, recordErrorEvent } from "../services/logger.js";

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    new AppError(404, "NOT_FOUND", `Route not found: ${req.method} ${req.originalUrl}`)
  );
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: err.flatten(),
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      error: {
        code: "INVALID_ID",
        message: `Invalid identifier for field "${err.path}"`,
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    res.status(400).json({
      error: {
        code: "MONGO_VALIDATION_ERROR",
        message: err.message,
      },
    });
    return;
  }

  // Malformed JSON request body
  if (err instanceof SyntaxError && "status" in err && (err as { status?: number }).status === 400) {
    res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON payload",
      },
    });
    return;
  }

  const message = err instanceof Error ? err.message : "Internal server error";
  logJson("error", "unhandled_api_error", {
    requestId: req.requestId,
    method: req.method,
    route: req.originalUrl,
    userId: req.authUser?.userId?.toString(),
    message,
  });

  void recordErrorEvent({
    source: "api",
    level: "error",
    code: "INTERNAL_ERROR",
    message,
    route: `${req.method} ${req.originalUrl}`,
    requestId: req.requestId,
    userId: req.authUser?.userId?.toString(),
    stack: err instanceof Error ? err.stack : undefined,
  });

  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message:
        env.NODE_ENV === "production"
          ? "An unexpected server error occurred"
          : message,
      ...(req.requestId ? { requestId: req.requestId } : {}),
    },
  });
};

/**
 * Wraps async Express route handlers so rejected promises reach `errorHandler`.
 */
export function asyncHandler(
  fn: RequestHandler
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
