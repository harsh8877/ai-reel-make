import { z } from "zod";
import {
  ALLOWED_VIDEO_EXTENSIONS,
  ALLOWED_VIDEO_MIME_TYPES,
  env,
} from "../config/env.js";

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Must be a valid 24-character MongoDB ObjectId");

export const projectIdParamsSchema = z.object({
  id: objectIdSchema,
});

export const createProjectBodySchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160).optional(),
  fileName: z
    .string()
    .trim()
    .min(1, "fileName is required")
    .max(255)
    .refine(
      (name) =>
        ALLOWED_VIDEO_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext)),
      {
        message: `Unsupported extension. Allowed: ${ALLOWED_VIDEO_EXTENSIONS.join(", ")}`,
      }
    ),
  mimeType: z.enum(ALLOWED_VIDEO_MIME_TYPES, {
    errorMap: () => ({
      message: `Unsupported MIME type. Allowed: ${ALLOWED_VIDEO_MIME_TYPES.join(", ")}`,
    }),
  }),
  fileSizeBytes: z
    .number()
    .int("fileSizeBytes must be an integer")
    .positive("fileSizeBytes must be greater than 0")
    .max(
      env.MAX_UPLOAD_BYTES,
      `File exceeds maximum allowed size (${Math.round(env.MAX_UPLOAD_BYTES / (1024 * 1024))} MB)`
    ),
});

export type CreateProjectBody = z.infer<typeof createProjectBodySchema>;
