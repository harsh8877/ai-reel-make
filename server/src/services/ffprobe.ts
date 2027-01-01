import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { env } from "../config/env.js";
import { AppError } from "../middleware/error-handler.js";

const execFileAsync = promisify(execFile);

export interface MediaProbeResult {
  durationSec: number;
  width?: number;
  height?: number;
  resolution?: string;
  formatName?: string;
}

interface FfprobeStream {
  codec_type?: string;
  width?: number;
  height?: number;
}

interface FfprobeJson {
  format?: {
    duration?: string;
    format_name?: string;
  };
  streams?: FfprobeStream[];
}

/**
 * Runs `ffprobe` against a local file path or short-lived presigned S3/R2 GET URL
 * to verify duration and video stream metadata.
 */
export async function probeMediaDuration(source: string): Promise<MediaProbeResult> {
  const isRemote = /^https?:\/\//i.test(source);
  const args = [
    "-v",
    "error",
    ...(isRemote ? ["-rw_timeout", "12000000"] : []),
    "-print_format",
    "json",
    "-show_entries",
    "format=duration,format_name:stream=codec_type,codec_name,width,height",
    source,
  ];

  let stdout = "";
  try {
    const result = await execFileAsync(env.FFPROBE_PATH, args, {
      timeout: isRemote ? 15_000 : 20_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    stdout = result.stdout;
  } catch (err) {
    const nodeErr = err as NodeJS.ErrnoException & { killed?: boolean };
    if (nodeErr.code === "ENOENT") {
      throw new AppError(
        500,
        "FFPROBE_MISSING",
        `ffprobe binary not found at "${env.FFPROBE_PATH}". Install ffmpeg/ffprobe or set FFPROBE_PATH.`
      );
    }
    if (nodeErr.killed || nodeErr.code === "ETIMEDOUT") {
      throw new AppError(
        504,
        "FFPROBE_TIMEOUT",
        "Timed out inspecting the uploaded video over the network."
      );
    }
    throw new AppError(
      400,
      "UNREADABLE_MEDIA",
      "ffprobe could not inspect the uploaded video. Verify it is a valid MP4, MOV, or WebM file."
    );
  }

  let parsed: FfprobeJson;
  try {
    parsed = JSON.parse(stdout) as FfprobeJson;
  } catch {
    throw new AppError(500, "FFPROBE_PARSE_ERROR", "Failed to parse ffprobe output");
  }

  const videoStream = parsed.streams?.find((s) => s.codec_type === "video");
  if (!videoStream) {
    throw new AppError(
      400,
      "NO_VIDEO_STREAM",
      "Uploaded file does not contain a valid video stream"
    );
  }

  const durationSec = Number(parsed.format?.duration);
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new AppError(
      400,
      "INVALID_DURATION",
      "Could not determine a valid duration for the uploaded video"
    );
  }

  const width = videoStream.width;
  const height = videoStream.height;

  return {
    durationSec: Number(durationSec.toFixed(2)),
    width,
    height,
    resolution: width && height ? `${width} × ${height}` : undefined,
    formatName: parsed.format?.format_name,
  };
}
