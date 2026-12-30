import { execFile } from "node:child_process";
import fsp from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { env } from "../config/env.js";
import {
  generateImageWithCloudflare,
  generateImageWithPollinations,
} from "./free-image.js";

const execFileAsync = promisify(execFile);

/**
 * Generates a free, watermark-free 4s/6s/8s H.264 MP4 motion reel by creating a sharp
 * keyframe image (Cloudflare FLUX.1 [schnell] — free 10k neurons/day) and animating it
 * with smooth Ken Burns push-in + subtle fade in/out via FFmpeg 9.1.
 *
 * Switch VIDEO_PROVIDER=gemini (+ CREDIT_COST_GEN_VIDEO=10) whenever ready to charge
 * for full AI video generation (Veo / Gemini Omni).
 */
export async function generateFreeMotionVideo(params: {
  prompt: string;
  aspectRatio: "16:9" | "9:16";
  durationSec: 4 | 6 | 8;
  outputMp4Path: string;
  onProgress?: (progress: number, message: string) => Promise<void>;
}): Promise<{ model: string; resolution: string; fileSizeBytes: number }> {
  const tempDir = path.dirname(params.outputMp4Path);
  const keyframePath = path.join(tempDir, "keyframe.jpg");
  const isVertical = params.aspectRatio === "9:16";
  const outW = isVertical ? 1080 : 1920;
  const outH = isVertical ? 1920 : 1080;
  const resolution = isVertical ? "1080x1920" : "1920x1080";
  const fps = 30;
  const totalFrames = params.durationSec * fps;

  // Step 1: Generate crisp keyframe image (free Cloudflare FLUX.1 preferred)
  const useCloudflare = Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN);
  const imgPrompt = `${params.prompt}, cinematic composition, rich lighting, high detail, centered subject`;

  if (useCloudflare) {
    await generateImageWithCloudflare({
      prompt: imgPrompt,
      aspectRatio: params.aspectRatio,
      outputImagePath: keyframePath,
      onProgress: async (pct, msg) => {
        await params.onProgress?.(Math.min(55, Math.round(pct * 0.6)), msg);
      },
    });
  } else {
    await generateImageWithPollinations({
      prompt: imgPrompt,
      aspectRatio: params.aspectRatio,
      outputImagePath: keyframePath,
      onProgress: async (pct, msg) => {
        await params.onProgress?.(Math.min(55, Math.round(pct * 0.6)), msg);
      },
    });
  }

  // Step 2: Animate keyframe into smooth H.264 MP4 with Ken Burns zoom + fade transitions
  await params.onProgress?.(
    68,
    `Animating ${params.durationSec}s ${resolution} motion reel with FFmpeg…`
  );

  // Oversample source canvas cleanly so zoompan stays silky-smooth without jitter
  const scaleCrop = isVertical
    ? "scale=2160:2160:force_original_aspect_ratio=increase,crop=1215:2160"
    : "scale=2160:2160:force_original_aspect_ratio=increase,crop=2160:1215";

  const zoomStep = (0.16 / totalFrames).toFixed(5);
  const fadeOutStart = Math.max(0.5, params.durationSec - 0.45).toFixed(2);

  // Alternate smooth gentle push-in with subtle vignette feel
  const vf = [
    scaleCrop,
    `zoompan=z='min(zoom+${zoomStep},1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${outW}x${outH}:fps=${fps}`,
    `fade=t=in:st=0:d=0.4`,
    `fade=t=out:st=${fadeOutStart}:d=0.45`,
    "format=yuv420p",
  ].join(",");

  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-loop",
      "1",
      "-i",
      keyframePath,
      "-vf",
      vf,
      "-t",
      String(params.durationSec),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "22",
      "-movflags",
      "+faststart",
      params.outputMp4Path,
    ],
    { timeout: 120_000, maxBuffer: 10 * 1024 * 1024 }
  );

  const stat = await fsp.stat(params.outputMp4Path);
  if (stat.size <= 0) {
    throw new Error("Rendered motion MP4 is empty.");
  }

  return {
    model: useCloudflare ? "free-motion (FLUX.1 + FFmpeg)" : "free-motion (Pollinations + FFmpeg)",
    resolution,
    fileSizeBytes: stat.size,
  };
}
