import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Job as BullJob } from "bullmq";
import { env } from "../config/env.js";
import { downloadR2ObjectToFile, uploadFileToR2 } from "../config/r2.js";
import { Generation } from "../models/Generation.js";
import { releaseDailySpend } from "../models/SpendLedger.js";
import { refundCredits } from "../services/plans.js";
import { generateImageWithGemini, generateVideoWithVeo } from "../services/gemini-media.js";
import {
  generateImageWithCloudflare,
  generateImageWithPollinations,
} from "../services/free-image.js";
import { generateFreeMotionVideo } from "../services/free-video.js";
import { SafetyBlockedError } from "../services/safety-filter.js";
import { extractThumbnailJpg } from "./ffmpeg.js";
import type { MediaGenerationJobData } from "./queue.js";

/**
 * Processes a queued text-to-video or text-to-image generation job via official
 * Google Gemini APIs (Veo 3.1 GA / Gemini 3.1 Flash Image), uploads output to R2
 * with a 7-day retention deadline, and releases reserved spend on error/safety block.
 */
export async function processGenerationJob(
  bullJob: BullJob<MediaGenerationJobData>
): Promise<{ generationId: string; outputKey: string }> {
  const { generationId, userId } = bullJob.data;
  const gen = await Generation.findOne({ _id: generationId, userId });

  if (!gen) {
    throw new Error(`Generation ${generationId} not found.`);
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-gen-${generationId}-`));

  try {
    gen.status = "processing";
    gen.startedAt = new Date();
    gen.progress = 5;
    gen.message =
      gen.type === "video"
        ? env.VIDEO_PROVIDER === "free-motion"
          ? "Preparing free motion reel (FLUX.1 + FFmpeg)…"
          : "Preparing Veo video generation…"
        : env.IMAGE_PROVIDER === "cloudflare"
          ? "Preparing FLUX.1 image generation (Cloudflare AI)…"
          : env.IMAGE_PROVIDER === "pollinations"
            ? "Preparing free image generation (Pollinations.ai)…"
            : "Preparing Gemini image generation…";
    await gen.save();

    const updateProgress = async (progress: number, message: string) => {
      await Generation.updateOne(
        { _id: gen._id },
        { $set: { progress: Math.round(progress), message } }
      );
      await bullJob.updateProgress(Math.round(progress));
    };

    const expiresAt = new Date(Date.now() + env.GEN_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    let outputKey: string;
    let thumbnailKey: string | undefined;
    let mimeType: string;
    let fileSizeBytes: number;
    let modelUsed: string;
    let resolutionUsed: string;

    if (gen.type === "video") {
      const localMp4 = path.join(tempDir, "output.mp4");
      const localThumb = path.join(tempDir, "thumb.jpg");
      const aspect = gen.aspectRatio === "9:16" ? "9:16" : "16:9";
      const duration = gen.durationSec === 4 || gen.durationSec === 8 ? gen.durationSec : 6;

      const result =
        env.VIDEO_PROVIDER === "free-motion"
          ? await generateFreeMotionVideo({
              prompt: gen.prompt,
              aspectRatio: aspect,
              durationSec: duration,
              outputMp4Path: localMp4,
              onProgress: updateProgress,
            })
          : await generateVideoWithVeo({
              prompt: gen.prompt,
              aspectRatio: aspect,
              durationSec: duration,
              outputMp4Path: localMp4,
              onOperationStarted: async (operationName) => {
                await Generation.updateOne(
                  { _id: gen._id },
                  { $set: { providerOperationName: operationName } }
                );
              },
              onProgress: updateProgress,
            });

      outputKey = `generations/${userId}/${generationId}.mp4`;
      mimeType = "video/mp4";
      fileSizeBytes = result.fileSizeBytes;
      modelUsed = result.model;
      resolutionUsed = result.resolution;

      await updateProgress(92, "Uploading generated MP4 to Cloudflare R2…");
      await uploadFileToR2(localMp4, outputKey, mimeType);

      try {
        await extractThumbnailJpg(localMp4, localThumb, Math.min(1, duration / 2));
        thumbnailKey = `generations/${userId}/${generationId}-thumb.jpg`;
        await uploadFileToR2(localThumb, thumbnailKey, "image/jpeg");
      } catch {
        thumbnailKey = undefined;
      }
    } else {
      let localRefPath: string | undefined;
      if (gen.referenceImageKey && gen.referenceImageMimeType) {
        const refExt =
          gen.referenceImageMimeType === "image/jpeg"
            ? "jpg"
            : gen.referenceImageMimeType === "image/webp"
              ? "webp"
              : "png";
        localRefPath = path.join(tempDir, `ref.${refExt}`);
        await updateProgress(12, "Downloading reference image…");
        await downloadR2ObjectToFile(gen.referenceImageKey, localRefPath);
      }

      const localImage = path.join(tempDir, "output.img");
      const result =
        env.IMAGE_PROVIDER === "cloudflare"
          ? await generateImageWithCloudflare({
              prompt: gen.prompt,
              aspectRatio: gen.aspectRatio as "16:9" | "9:16" | "1:1" | "4:5",
              hasReferenceImage: Boolean(gen.referenceImageKey),
              outputImagePath: localImage,
              onProgress: updateProgress,
            })
          : env.IMAGE_PROVIDER === "pollinations"
            ? await generateImageWithPollinations({
                prompt: gen.prompt,
                aspectRatio: gen.aspectRatio as "16:9" | "9:16" | "1:1" | "4:5",
                hasReferenceImage: Boolean(gen.referenceImageKey),
                outputImagePath: localImage,
                onProgress: updateProgress,
              })
            : await generateImageWithGemini({
                prompt: gen.prompt,
                aspectRatio: gen.aspectRatio as "16:9" | "9:16" | "1:1" | "4:5",
                referenceImagePath: localRefPath,
                referenceImageMimeType: gen.referenceImageMimeType ?? undefined,
                outputImagePath: localImage,
                onProgress: updateProgress,
              });

      const ext =
        result.mimeType === "image/jpeg"
          ? "jpg"
          : result.mimeType === "image/webp"
            ? "webp"
            : "png";
      outputKey = `generations/${userId}/${generationId}.${ext}`;
      mimeType = result.mimeType;
      fileSizeBytes = result.fileSizeBytes;
      modelUsed = result.model;
      resolutionUsed = result.resolution;

      await updateProgress(92, "Uploading generated image to Cloudflare R2…");
      await uploadFileToR2(localImage, outputKey, mimeType);
    }

    gen.status = "completed";
    gen.providerModel = modelUsed;
    gen.resolution = resolutionUsed;
    gen.outputKey = outputKey;
    gen.thumbnailKey = thumbnailKey;
    gen.mimeType = mimeType;
    gen.fileSizeBytes = fileSizeBytes;
    gen.actualCostUsd = gen.estimatedCostUsd;
    gen.progress = 100;
    gen.message = `Ready (auto-deletes in ${env.GEN_RETENTION_DAYS} days)`;
    gen.expiresAt = expiresAt;
    gen.completedAt = new Date();
    await gen.save();

    return { generationId, outputKey };
  } catch (err) {
    const isSafety = err instanceof SafetyBlockedError;
    const message = err instanceof Error ? err.message : "Generation failed unexpectedly.";

    gen.status = isSafety ? "blocked" : "failed";
    gen.safetyFlagged = isSafety;
    gen.safetyReason = isSafety ? message : undefined;
    gen.errorMessage = message;
    gen.message = isSafety
      ? "Blocked by safety filter (spend refunded)."
      : "Generation failed (spend refunded).";
    gen.completedAt = new Date();

    // Release reserved spend and refund credits since Google does not bill failed/blocked outputs
    if (gen.costReserved) {
      await Promise.all([
        releaseDailySpend({
          userId,
          costUsd: gen.estimatedCostUsd,
          kind: gen.type,
          dayKey: gen.dayKey,
        }),
        refundCredits(userId, gen.creditsCharged ?? 0),
      ]);
      gen.costReserved = false;
      gen.actualCostUsd = 0;
    }

    await gen.save();
    throw err;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
