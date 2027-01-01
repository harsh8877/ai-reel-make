import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { env } from "../config/env.js";

const execFileAsync = promisify(execFile);

/**
 * Limits FFmpeg thread count in production (e.g. Render 512 MB free tier) to avoid
 * host-core thread inflation and OOM kills inside small containers while still
 * allowing 2 threads instead of starving at 1 thread on heavy HEVC/4K sources.
 */
function getFfmpegThreads(): string {
  const configured = process.env.FFMPEG_THREADS?.trim();
  if (configured && /^\d+$/.test(configured)) {
    return configured;
  }
  return env.NODE_ENV === "production" ? "2" : "0";
}

/**
 * 1. Extracts mono 16 kHz 32kbps MP3 audio (fast upload, stays well under Whisper limits).
 */
export async function extractAudioToMp3(
  inputVideoPath: string,
  outputAudioPath: string
): Promise<void> {
  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-threads",
      getFfmpegThreads(),
      "-i",
      inputVideoPath,
      "-vn",
      "-ac",
      "1",
      "-ar",
      "16000",
      "-b:a",
      "32k",
      outputAudioPath,
    ],
    {
      timeout: 5 * 60 * 1000,
      maxBuffer: 4 * 1024 * 1024,
    }
  );
}

/**
 * Optional cap on cropped clip height (default 1280 in production to keep
 * Render low-CPU/512MB encoding fast, 1920 locally). Never upscales smaller inputs.
 */
function getMaxClipHeight(): number {
  const configured = Number(process.env.FFMPEG_CLIP_MAX_HEIGHT?.trim());
  if (Number.isFinite(configured) && configured >= 360 && configured <= 2160) {
    return Math.floor(configured / 2) * 2;
  }
  return env.NODE_ENV === "production" ? 1280 : 1920;
}

export interface FastCutResult {
  actualStartSec: number;
  actualEndSec: number;
  usedStreamCopy: boolean;
}

export interface VideoStreamInfo {
  isH264AacCopyable: boolean;
  hasAudio: boolean;
  videoCodec?: string;
  audioCodec?: string;
  width?: number;
  height?: number;
  fps?: number;
}

/**
 * Probes codec, audio presence, resolution, and frame rate once per source video
 * so the worker avoids spawning `ffprobe` repeatedly for every clip.
 */
export async function probeVideoStreamInfo(
  inputVideoPath: string
): Promise<VideoStreamInfo> {
  try {
    const { stdout } = await execFileAsync(
      env.FFPROBE_PATH,
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate",
        "-of",
        "json",
        inputVideoPath,
      ],
      { timeout: 15_000, maxBuffer: 1024 * 1024 }
    );
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
        avg_frame_rate?: string;
      }>;
    };
    const video = parsed.streams?.find((s) => s.codec_type === "video");
    const audio = parsed.streams?.find((s) => s.codec_type === "audio");

    const parseRate = (raw?: string): number | undefined => {
      if (!raw || !raw.includes("/")) return undefined;
      const [numStr, denStr] = raw.split("/");
      const num = Number(numStr);
      const den = Number(denStr);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return undefined;
      const val = num / den;
      return val > 0 && val <= 240 ? Number(val.toFixed(2)) : undefined;
    };

    const fps = parseRate(video?.avg_frame_rate) ?? parseRate(video?.r_frame_rate);
    const isH264AacCopyable = Boolean(
      video?.codec_name === "h264" && (!audio || audio.codec_name === "aac")
    );

    return {
      isH264AacCopyable,
      hasAudio: Boolean(audio),
      videoCodec: video?.codec_name,
      audioCodec: audio?.codec_name,
      width: video?.width,
      height: video?.height,
      fps,
    };
  } catch {
    return {
      isH264AacCopyable: false,
      hasAudio: true,
    };
  }
}

/**
 * Finds the nearest video keyframe PTS at or before `targetSec` (within 15 seconds)
 * so stream-copy cutting stays frame- and subtitle-synced.
 */
async function findKeyframeAtOrBefore(
  inputVideoPath: string,
  targetSec: number
): Promise<number | null> {
  if (targetSec <= 0.05) return 0;
  const searchFrom = Math.max(0, targetSec - 15);
  const searchTo = targetSec + 0.25;
  try {
    const { stdout } = await execFileAsync(
      env.FFPROBE_PATH,
      [
        "-v",
        "error",
        "-read_intervals",
        `${searchFrom.toFixed(2)}%${searchTo.toFixed(2)}`,
        "-select_streams",
        "v:0",
        "-skip_frame",
        "nokey",
        "-show_entries",
        "frame=pts_time",
        "-of",
        "csv=p=0",
        inputVideoPath,
      ],
      { timeout: 15_000, maxBuffer: 1024 * 1024 }
    );
    const ptsList = stdout
      .split(/\r?\n/)
      .map((line) => Number.parseFloat(line.trim()))
      .filter((v) => Number.isFinite(v) && v >= 0 && v <= targetSec + 0.05);
    if (ptsList.length === 0) return null;
    return Math.max(...ptsList);
  } catch {
    return null;
  }
}

/**
 * Ultra-fast clip cutting using FFmpeg stream copy (`-c copy`) when the source is
 * H.264/AAC MP4/MOV and has a nearby keyframe (<= 10s before `startSec`).
 * Because the editor preview (`@remotion/player`) and final Remotion export already
 * apply 9:16 `object-fit: cover` + `object-position`, skipping re-encoding cuts
 * reel creation from minutes down to ~0.2-1s per clip while preserving the full
 * horizontal frame for face tracking & manual reframing.
 * Falls back automatically to `cutVerticalCenterCrop` when stream copy isn't compatible.
 */
export async function cutFastSegmentCopy(
  inputVideoPath: string,
  outputClipPath: string,
  startSec: number,
  endSec: number,
  cachedStreamInfo?: VideoStreamInfo
): Promise<FastCutResult> {
  const streamInfo = cachedStreamInfo ?? (await probeVideoStreamInfo(inputVideoPath));
  if (streamInfo.isH264AacCopyable) {
    const keyframeSec = await findKeyframeAtOrBefore(inputVideoPath, startSec);
    if (keyframeSec !== null && startSec - keyframeSec <= 10) {
      const durationSec = Math.max(1, endSec - keyframeSec);
      try {
        await execFileAsync(
          env.FFMPEG_PATH,
          [
            "-y",
            "-ss",
            keyframeSec.toFixed(3),
            "-i",
            inputVideoPath,
            "-t",
            durationSec.toFixed(3),
            "-map",
            "0:v:0",
            "-map",
            "0:a:0?",
            "-c",
            "copy",
            "-avoid_negative_ts",
            "make_zero",
            "-movflags",
            "+faststart",
            outputClipPath,
          ],
          {
            timeout: 2 * 60 * 1000,
            maxBuffer: 4 * 1024 * 1024,
          }
        );
        return {
          actualStartSec: Number(keyframeSec.toFixed(3)),
          actualEndSec: Number((keyframeSec + durationSec).toFixed(3)),
          usedStreamCopy: true,
        };
      } catch {
        // Fall through to re-encode fallback
      }
    }
  }

  await cutVerticalCenterCrop(
    inputVideoPath,
    outputClipPath,
    startSec,
    endSec,
    0.5,
    0.5,
    streamInfo.fps
  );
  return {
    actualStartSec: startSec,
    actualEndSec: endSec,
    usedStreamCopy: false,
  };
}

/**
 * 4. Cuts `[startSec, endSec]` and reframes cleanly into a 9:16 MP4.
 * Crops to 9:16 BEFORE scaling, drops 60fps inputs to 30fps BEFORE scaling, uses
 * fast_bilinear scaling, and strips QuickTime telemetry `data` streams so even
 * heavy 3K/4K 60fps HEVC `.MOV` sources encode several times faster.
 * Supports normalized `cropCenterX` / `cropCenterY` in [0..1] (0.5 = center).
 */
export async function cutVerticalCenterCrop(
  inputVideoPath: string,
  outputClipPath: string,
  startSec: number,
  endSec: number,
  cropCenterX = 0.5,
  cropCenterY = 0.5,
  sourceFps?: number
): Promise<void> {
  const durationSec = Math.max(1, endSec - startSec);
  const cx = Math.min(1, Math.max(0, cropCenterX));
  const cy = Math.min(1, Math.max(0, cropCenterY));
  const maxHeight = getMaxClipHeight();

  // Drop >31fps inputs to 30fps BEFORE scaling to halve pixel work on 60fps sources
  const shouldDownsampleFps = !sourceFps || sourceFps > 31;
  const cropW = `trunc(min(iw\\,ih*9/16)/2)*2`;
  const cropH = `trunc(min(ih\\,iw*16/9)/2)*2`;
  const vfFilter =
    (shouldDownsampleFps ? `fps=30,` : ``) +
    `crop=${cropW}:${cropH}:max(0\\,min(iw-ow\\,(iw-ow)*${cx.toFixed(4)})):max(0\\,min(ih-oh\\,(ih-oh)*${cy.toFixed(4)})),` +
    `scale=-2:min(ih\\,${maxHeight}):flags=fast_bilinear,` +
    `setsar=1`;

  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-threads",
      getFfmpegThreads(),
      "-ss",
      startSec.toFixed(3),
      "-i",
      inputVideoPath,
      "-t",
      durationSec.toFixed(3),
      "-map",
      "0:v:0",
      "-map",
      "0:a:0?",
      "-vf",
      vfFilter,
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "25",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "96k",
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

  const runExtract = async (keyframesOnly: boolean): Promise<string[]> => {
    const args = [
      "-y",
      "-threads",
      getFfmpegThreads(),
      ...(keyframesOnly ? ["-skip_frame", "nokey"] : []),
      "-i",
      inputClipPath,
      "-vf",
      `fps=${fpsFilter},scale=144:-2`,
      "-q:v",
      "8",
      "-frames:v",
      String(safeCount),
      pattern,
    ];
    await execFileAsync(env.FFMPEG_PATH, args, {
      timeout: 90 * 1000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const files = await fs.readdir(outputDir);
    return files
      .filter((f) => f.startsWith("strip-") && f.endsWith(".jpg"))
      .sort()
      .map((f) => path.join(outputDir, f));
  };

  // Fast keyframe-only pass avoids decoding B/P frames (~10-20x faster on low-CPU hosts)
  const fastFiles = await runExtract(true).catch(() => [] as string[]);
  if (fastFiles.length >= Math.min(4, safeCount)) {
    return fastFiles;
  }

  // Fallback: fast input-seeking (`-ss` before `-i`) jumps to nearest keyframes
  // without decoding the entire clip frame-by-frame.
  for (const f of fastFiles) {
    await fs.rm(f, { force: true }).catch(() => undefined);
  }
  const seekedPaths: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    const timeSec = Math.max(
      0,
      Math.min(safeDuration - 0.05, ((i + 0.5) / safeCount) * safeDuration)
    );
    const outPath = path.join(outputDir, `strip-${String(i + 1).padStart(2, "0")}.jpg`);
    try {
      await execFileAsync(
        env.FFMPEG_PATH,
        [
          "-y",
          "-threads",
          getFfmpegThreads(),
          "-ss",
          timeSec.toFixed(3),
          "-i",
          inputClipPath,
          "-frames:v",
          "1",
          "-vf",
          "scale=144:-2:flags=fast_bilinear",
          "-q:v",
          "8",
          outPath,
        ],
        {
          timeout: 30 * 1000,
          maxBuffer: 1024 * 1024,
        }
      );
      seekedPaths.push(outPath);
    } catch {
      // Skip individual timestamp failure safely
    }
  }
  return seekedPaths;
}

/**
 * Applies optional Studio Voice Enhance (highpass + denoise + presence EQ + compressor)
 * and EBU R128 loudness normalization (`-14`, `-16`, or `-23` LUFS) via FFmpeg.
 */
export async function normalizeLoudness(
  inputMp4Path: string,
  outputMp4Path: string,
  targetLufs: -14 | -16 | -23,
  voiceEnhance = false
): Promise<void> {
  const filters: string[] = [];
  if (voiceEnhance) {
    filters.push(
      "highpass=f=80",
      "afftdn=nf=-25",
      "equalizer=f=3200:t=q:w=1.2:g=3",
      "acompressor=threshold=-18dB:ratio=3:attack=5:release=60"
    );
  }
  filters.push(`loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`);

  await execFileAsync(
    env.FFMPEG_PATH,
    [
      "-y",
      "-i",
      inputMp4Path,
      "-c:v",
      "copy",
      "-af",
      filters.join(","),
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

/**
 * Synthesizes clean studio-grade royalty-free WAV SFX (whoosh / pop / riser) via FFmpeg.
 */
export async function synthesizeSfxWav(
  kind: "whoosh" | "pop" | "riser",
  outputWavPath: string
): Promise<void> {
  let lavfi = "";
  if (kind === "whoosh") {
    lavfi =
      "anoisesrc=d=0.45:c=pink:r=44100:a=0.45,bandpass=f=900:w=1200,afade=t=in:st=0:d=0.14,afade=t=out:st=0.22:d=0.23";
  } else if (kind === "pop") {
    lavfi =
      "aevalsrc='0.75*sin(2*PI*(520-340*t)*t)*exp(-22*t)':s=44100:d=0.18";
  } else {
    lavfi =
      "aevalsrc='0.35*sin(2*PI*(180+620*t*t)*t)*min(1\\,t*2.2)':s=44100:d=0.95,afade=t=out:st=0.72:d=0.23";
  }

  await execFileAsync(
    env.FFMPEG_PATH,
    ["-y", "-f", "lavfi", "-i", lavfi, "-ar", "44100", "-ac", "1", outputWavPath],
    {
      timeout: 30_000,
      maxBuffer: 2 * 1024 * 1024,
    }
  );
}
