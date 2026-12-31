import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Job as BullJob } from "bullmq";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { env } from "../config/env.js";
import { createPresignedReadUrl, uploadFileToR2 } from "../config/r2.js";
import { signEditDocMediaUrls } from "../services/asset-signer.js";
import { normalizeLoudness } from "./ffmpeg.js";
import { Clip } from "../models/Clip.js";
import { createNotification } from "../models/Notification.js";
import { Job } from "../models/Job.js";
import type { ExportClipJobData } from "./queue.js";

const COMPOSITION_ID = "ReelCraftExport";
let cachedBundleLocation: string | null = null;

function resolveEntryPoint(): string {
  if (env.REMOTION_ENTRY_PATH) {
    return path.resolve(process.cwd(), env.REMOTION_ENTRY_PATH);
  }
  return path.resolve(process.cwd(), "../src/remotion/index.ts");
}

function resolveProjectSrcAlias(): string {
  const entry = resolveEntryPoint();
  // `.../src/remotion/index.ts` -> `.../src`
  return path.resolve(path.dirname(entry), "..");
}

async function getOrCreateBundle(): Promise<string> {
  if (cachedBundleLocation) {
    return cachedBundleLocation;
  }

  const entryPoint = resolveEntryPoint();
  const srcDir = resolveProjectSrcAlias();

  cachedBundleLocation = await bundle({
    entryPoint,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        alias: {
          ...(config.resolve?.alias ?? {}),
          "@": srcDir,
        },
      },
    }),
  });

  return cachedBundleLocation;
}

async function reportExportProgress(
  bullJob: BullJob<ExportClipJobData>,
  jobDocId: string,
  step: "bundling" | "rendering" | "export_upload" | "done",
  progress: number,
  message: string,
  extra?: Record<string, unknown>
): Promise<void> {
  await bullJob.updateProgress(progress);
  await Job.findByIdAndUpdate(jobDocId, {
    $set: {
      status: progress >= 100 ? "completed" : "processing",
      step,
      progress,
      message,
      ...(progress >= 100 ? { completedAt: new Date() } : {}),
      ...(extra ?? {}),
    },
  });
}

/**
 * Renders the saved EditDoc using the shared `ReelCraftExport` Remotion composition at 1080×1920,
 * uploads the MP4 to Cloudflare R2, sets a 7-day `expiresAt`, and cleans up temp files.
 */
export async function processExportJob(
  bullJob: BullJob<ExportClipJobData>
): Promise<{ outputKey: string; expiresAt: string }> {
  const {
    jobDocId,
    clipId,
    userId,
    aspectRatio = "9:16",
    quality = "1080p",
    fps = 30,
    showWatermark = false,
  } = bullJob.data;

  const is4k = quality === "4k";
  const DIMENSIONS: Record<string, { width: number; height: number }> = {
    "9:16": is4k ? { width: 2160, height: 3840 } : { width: 1080, height: 1920 },
    "1:1": is4k ? { width: 2160, height: 2160 } : { width: 1080, height: 1080 },
    "4:5": is4k ? { width: 2160, height: 2700 } : { width: 1080, height: 1350 },
    "16:9": is4k ? { width: 3840, height: 2160 } : { width: 1920, height: 1080 },
  };
  const targetDim = DIMENSIONS[aspectRatio] ?? DIMENSIONS["9:16"]!;

  const clip = await Clip.findOne({ _id: clipId, userId });
  if (!clip) {
    throw new Error(`Clip "${clipId}" not found for user "${userId}"`);
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-export-${clipId}-`));
  const rawOutputPath = path.join(tempDir, `${clipId}-raw.mp4`);
  const normalizedOutputPath = path.join(tempDir, `${clipId}.mp4`);
  const outputKey = `exports/${userId}/${clipId}/${jobDocId}.mp4`;

  try {
    await reportExportProgress(
      bullJob,
      jobDocId,
      "bundling",
      8,
      `Preparing ${targetDim.width}×${targetDim.height} (${fps}fps) Remotion composition…`
    );

    const serveUrl = await getOrCreateBundle();
    const videoUrl = clip.videoKey
      ? await createPresignedReadUrl(clip.videoKey, 3600).catch(() => null)
      : null;

    // Sign masks, audio tracks, and image overlays for exact preview === export parity
    const signedDoc = await signEditDocMediaUrls(clip.editDoc, userId);

    const inputProps = {
      doc: signedDoc,
      title: clip.title,
      hookQuote: clip.editDoc.words.map((w) => w.text).join(" "),
      videoUrl: videoUrl ?? undefined,
      showWatermark,
      exportWidth: targetDim.width,
      exportHeight: targetDim.height,
      exportFps: fps,
    };

    const composition = await selectComposition({
      serveUrl,
      id: COMPOSITION_ID,
      inputProps,
    });

    await reportExportProgress(
      bullJob,
      jobDocId,
      "rendering",
      15,
      `Rendering ${composition.durationInFrames} frames at ${targetDim.width}×${targetDim.height} (${fps} fps)…`
    );

    let lastReportedPct = 15;
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: rawOutputPath,
      inputProps,
      onProgress: ({ progress }) => {
        const mapped = Math.round(15 + progress * 67);
        if (mapped >= lastReportedPct + 3 || mapped >= 82) {
          lastReportedPct = mapped;
          void reportExportProgress(
            bullJob,
            jobDocId,
            "rendering",
            mapped,
            `Rendering ${targetDim.width}×${targetDim.height} video… ${Math.round(progress * 100)}%`
          );
        }
      },
    });

    // Apply optional Studio Voice Enhance + EBU R128 loudness normalization (-14, -16, or -23 LUFS)
    const targetLufs = clip.editDoc.audioMix?.targetLufs ?? -14;
    const voiceEnhance = Boolean(clip.editDoc.audioMix?.voiceEnhance);
    await reportExportProgress(
      bullJob,
      jobDocId,
      "rendering",
      86,
      voiceEnhance
        ? `Applying Studio Voice Enhance & ${targetLufs} LUFS loudness…`
        : `Normalizing audio loudness to ${targetLufs} LUFS…`
    );

    let finalUploadPath = rawOutputPath;
    try {
      await normalizeLoudness(rawOutputPath, normalizedOutputPath, targetLufs, voiceEnhance);
      finalUploadPath = normalizedOutputPath;
    } catch {
      // Fallback safely if clip has no audio stream
      finalUploadPath = rawOutputPath;
    }

    await reportExportProgress(
      bullJob,
      jobDocId,
      "export_upload",
      92,
      "Uploading rendered MP4 to Cloudflare R2…"
    );

    await uploadFileToR2(finalUploadPath, outputKey, "video/mp4");

    const expiresAt = new Date(
      Date.now() + env.EXPORT_RETENTION_DAYS * 24 * 60 * 60 * 1000
    );

    clip.status = "exported";
    await clip.save();

    await reportExportProgress(
      bullJob,
      jobDocId,
      "done",
      100,
      `Export ready. Download link and file expire in ${env.EXPORT_RETENTION_DAYS} days.`,
      { outputKey, expiresAt }
    );

    await createNotification({
      userId,
      type: "export_ready",
      title: "Reel export ready",
      message: `"${clip.title}" (${aspectRatio} ${quality}) is ready to download.`,
      href: `/editor/${clipId}`,
    });

    return { outputKey, expiresAt: expiresAt.toISOString() };
  } catch (err) {
    const isFinalAttempt = bullJob.attemptsMade + 1 >= (bullJob.opts.attempts ?? 1);
    const errorMessage = err instanceof Error ? err.message : "Export render failed";

    await Job.findByIdAndUpdate(jobDocId, {
      $set: {
        status: isFinalAttempt ? "failed" : "queued",
        errorMessage,
        message: isFinalAttempt
          ? "Export failed after retries."
          : `Export attempt ${bullJob.attemptsMade + 1} failed — retrying…`,
        ...(isFinalAttempt ? { completedAt: new Date() } : {}),
      },
    });

    throw err;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
