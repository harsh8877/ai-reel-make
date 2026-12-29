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
 * 4. Cuts `[startSec, endSec]` and center-crops cleanly into a 1080×1920 9:16 MP4.
 */
export async function cutVerticalCenterCrop(
  inputVideoPath: string,
  outputClipPath: string,
  startSec: number,
  endSec: number
): Promise<void> {
  const durationSec = Math.max(1, endSec - startSec);

  // Center-crop to 9:16 aspect ratio safely for both landscape & portrait sources
  const vfFilter =
    "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:(in_w-1080)/2:(in_h-1920)/2,setsar=1";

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
 * Extracts a single mid-opening frame JPG thumbnail from a rendered 9:16 clip.
 */
export async function extractThumbnailJpg(
  inputClipPath: string,
  outputThumbPath: string
): Promise<void> {
  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-ss",
      "1.0",
      "-i",
      inputClipPath,
      "-frames:v",
      "1",
      "-q:v",
      "3",
      outputThumbPath,
    ],
    {
      timeout: 60 * 1000,
      maxBuffer: 2 * 1024 * 1024,
    }
  );
}
