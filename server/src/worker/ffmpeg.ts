import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { env } from "../config/env.js";

const execFileAsync = promisify(execFile);

/**
 * 1. Extracts mono 16 kHz MP3 audio (compact enough for Whisper upload limits).
 */
export async function extractAudioToMp3(
  inputVideoPath: string,
  outputAudioPath: string
): Promise<void> {
  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-i",
      inputVideoPath,
      "-vn",
      "-ac",
      "1",
      "-ar",
      "16000",
      "-b:a",
      "64k",
      outputAudioPath,
    ],
    {
      timeout: 5 * 60 * 1000,
      maxBuffer: 4 * 1024 * 1024,
    }
  );
}

/**
 * 4. Cuts `[startSec, endSec]` and reframes cleanly into a 1080×1920 9:16 MP4.
 * Supports normalized `cropCenterX` / `cropCenterY` in [0..1] (0.5 = center).
 */
export async function cutVerticalCenterCrop(
  inputVideoPath: string,
  outputClipPath: string,
  startSec: number,
  endSec: number,
  cropCenterX = 0.5,
  cropCenterY = 0.5
): Promise<void> {
  const durationSec = Math.max(1, endSec - startSec);
  const cx = Math.min(1, Math.max(0, cropCenterX));
  const cy = Math.min(1, Math.max(0, cropCenterY));

  // Weighted crop offset safely clamped within [0, in_w - 1080] / [0, in_h - 1920]
  const vfFilter =
    `scale=1080:1920:force_original_aspect_ratio=increase,` +
    `crop=1080:1920:max(0\\,min(in_w-1080\\,(in_w-1080)*${cx.toFixed(4)})):max(0\\,min(in_h-1920\\,(in_h-1920)*${cy.toFixed(4)})),` +
    `setsar=1`;

  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-ss",
      startSec.toFixed(3),
      "-i",
      inputVideoPath,
      "-t",
      durationSec.toFixed(3),
      "-vf",
      vfFilter,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-r",
      "30",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outputClipPath,
    ],
    {
      timeout: 5 * 60 * 1000,
      maxBuffer: 4 * 1024 * 1024,
    }
  );
}

/**
 * Extracts a single frame JPG thumbnail at `timeSec` from a clip.
 */
export async function extractThumbnailJpg(
  inputClipPath: string,
  outputThumbPath: string,
  timeSec = 1.0
): Promise<void> {
  const safeTime = Math.max(0, timeSec);
  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-ss",
      safeTime.toFixed(3),
      "-i",
      inputClipPath,
      "-frames:v",
      "1",
      "-q:v",
      "2",
      outputThumbPath,
    ],
    {
      timeout: 60 * 1000,
      maxBuffer: 2 * 1024 * 1024,
    }
  );
}

/**
 * Extracts evenly spaced small JPEG filmstrip thumbnails across a clip for the timeline track.
 * Returns the generated local file paths in chronological order.
 */
export async function extractFilmstripThumbnails(
  inputClipPath: string,
  outputDir: string,
  durationSec: number,
  count = 10
): Promise<string[]> {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  await fs.mkdir(outputDir, { recursive: true });

  const safeDuration = Math.max(1, durationSec);
  const safeCount = Math.min(20, Math.max(4, Math.round(count)));
  const fpsFilter = (safeCount / safeDuration).toFixed(4);
  const pattern = path.join(outputDir, "strip-%02d.jpg");

  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-i",
      inputClipPath,
      "-vf",
      `fps=${fpsFilter},scale=144:-2`,
      "-q:v",
      "6",
      "-frames:v",
      String(safeCount),
      pattern,
    ],
    {
      timeout: 90 * 1000,
      maxBuffer: 2 * 1024 * 1024,
    }
  );

  const files = await fs.readdir(outputDir);
  return files
    .filter((f) => f.startsWith("strip-") && f.endsWith(".jpg"))
    .sort()
    .map((f) => path.join(outputDir, f));
}

/**
 * Applies EBU R128 loudness normalization (`-14`, `-16`, or `-23` LUFS) via FFmpeg `loudnorm`.
 */
export async function normalizeLoudness(
  inputMp4Path: string,
  outputMp4Path: string,
  targetLufs: -14 | -16 | -23
): Promise<void> {
  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-i",
      inputMp4Path,
      "-c:v",
      "copy",
      "-af",
      `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      outputMp4Path,
    ],
    {
      timeout: 5 * 60 * 1000,
      maxBuffer: 4 * 1024 * 1024,
    }
  );
}
