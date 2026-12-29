import type { CaptionStyle, ReelClip, SourceProject } from "@/types/reel";

/**
 * Single source of truth for client-side and backend-mirroring upload rules.
 */
export const UPLOAD_CONSTRAINTS = {
  maxSizeBytes: 500 * 1024 * 1024, // 500 MB
  maxSizeLabel: "500 MB",
  maxDurationSec: 10 * 60, // 10 minutes
  maxDurationLabel: "10 minutes",
  acceptedExtensions: [".mp4", ".mov", ".webm"] as const,
  acceptedMimeTypes: ["video/mp4", "video/quicktime", "video/webm"] as const,
  acceptAttribute: ".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm",
} as const;

export type ApiErrorCode =
  | "INVALID_FORMAT"
  | "FILE_TOO_LARGE"
  | "DURATION_EXCEEDED"
  | "UNREADABLE_VIDEO"
  | "NETWORK_ERROR"
  | "CANCELLED";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly detail?: string;

  constructor(code: ApiErrorCode, message: string, detail?: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.detail = detail;
  }
}

export type ProcessingStepId =
  | "uploading"
  | "transcribing"
  | "finding_moments"
  | "creating_reels";

export interface ProcessingStepDefinition {
  id: ProcessingStepId;
  label: string;
  description: string;
}

export const PROCESSING_STEPS: ProcessingStepDefinition[] = [
  {
    id: "uploading",
    label: "Uploading",
    description: "Sending your source video to the processing queue",
  },
  {
    id: "transcribing",
    label: "Transcribing",
    description: "Extracting speech with word-level timestamps",
  },
  {
    id: "finding_moments",
    label: "Finding best moments",
    description: "Scoring pacing, energy peaks, and strong opening hooks",
  },
  {
    id: "creating_reels",
    label: "Creating reels",
    description: "Framing active speakers to 9:16 and styling captions",
  },
];

export interface VideoMetadata {
  durationSec: number;
  width: number;
  height: number;
  resolution: string;
  thumbnailUrl: string | null;
  objectUrl: string;
}

export interface CreateUploadJobInput {
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  resolution: string;
  thumbnailUrl: string | null;
  objectUrl?: string;
}

export interface CreateUploadJobResponse {
  jobId: string;
  project: SourceProject;
}

export interface ProcessingProgressEvent {
  jobId: string;
  stepId: ProcessingStepId;
  stepIndex: number;
  progress: number;
  message: string;
}

export interface UploadJobResult {
  jobId: string;
  project: SourceProject;
  reels: ReelClip[];
}

export interface ValidationResult {
  ok: true;
}
export interface ValidationFailure {
  ok: false;
  error: ApiError;
}

/**
 * Validates file extension, MIME type, and maximum 500 MB size.
 * Swap/mirror on the backend upload-init endpoint.
 */
export function validateVideoFile(file: File): ValidationResult | ValidationFailure {
  const lowerName = file.name.toLowerCase();
  const hasValidExtension = UPLOAD_CONSTRAINTS.acceptedExtensions.some((ext) =>
    lowerName.endsWith(ext)
  );
  const hasValidMime =
    file.type === "" ||
    UPLOAD_CONSTRAINTS.acceptedMimeTypes.some((mime) => mime === file.type);

  if (!hasValidExtension || !hasValidMime) {
    return {
      ok: false,
      error: new ApiError(
        "INVALID_FORMAT",
        "Unsupported video format",
        `"${file.name}" isn't supported. Please upload an MP4, MOV, or WebM file.`
      ),
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: new ApiError(
        "UNREADABLE_VIDEO",
        "Empty video file",
        "This file has 0 bytes. Please select a valid recording."
      ),
    };
  }

  if (file.size > UPLOAD_CONSTRAINTS.maxSizeBytes) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: new ApiError(
        "FILE_TOO_LARGE",
        "File exceeds the 500 MB limit",
        `Your file is ${sizeMb} MB. Please trim or compress it below 500 MB.`
      ),
    };
  }

  return { ok: true };
}

/**
 * Validates video duration against the 10-minute maximum.
 */
export function validateVideoDuration(durationSec: number): ValidationResult | ValidationFailure {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return {
      ok: false,
      error: new ApiError(
        "UNREADABLE_VIDEO",
        "Could not read video duration",
        "The video metadata appears invalid or corrupted. Try re-exporting as MP4 (H.264)."
      ),
    };
  }

  if (durationSec > UPLOAD_CONSTRAINTS.maxDurationSec) {
    const mins = Math.floor(durationSec / 60);
    const secs = Math.floor(durationSec % 60);
    return {
      ok: false,
      error: new ApiError(
        "DURATION_EXCEEDED",
        "Video exceeds the 10-minute limit",
        `Your video is ${mins}:${String(secs).padStart(2, "0")} long. Please upload a clip 10 minutes or shorter.`
      ),
    };
  }

  return { ok: true };
}

/**
 * Creates a clean CSS-rendered canvas thumbnail for sample clips or codecs that fail frame decode.
 */
export function generatePlaceholderThumbnail(title: string): string | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, 640, 360);
  bg.addColorStop(0, "#1C1C26");
  bg.addColorStop(0.55, "#14141B");
  bg.addColorStop(1, "#0B0B0F");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 360);

  const glow = ctx.createRadialGradient(480, 90, 10, 480, 90, 260);
  glow.addColorStop(0, "rgba(255, 61, 119, 0.35)");
  glow.addColorStop(0.5, "rgba(255, 122, 69, 0.16)");
  glow.addColorStop(1, "rgba(11, 11, 15, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 640, 360);

  // Framing reticle
  ctx.strokeStyle = "rgba(255, 122, 69, 0.45)";
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 2;
  ctx.strokeRect(230, 44, 180, 272);
  ctx.setLineDash([]);

  // Abstract subject silhouette
  ctx.fillStyle = "rgba(244, 244, 246, 0.18)";
  ctx.beginPath();
  ctx.arc(320, 148, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(274, 196, 92, 92, [40, 40, 12, 12]);
  ctx.fill();

  // Caption label
  ctx.fillStyle = "rgba(244, 244, 246, 0.92)";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(title.slice(0, 34), 28, 326);

  return canvas.toDataURL("image/jpeg", 0.86);
}

/**
 * Reads local video metadata (duration, dimensions) and captures a real frame thumbnail.
 */
export async function extractVideoMetadata(file: File): Promise<VideoMetadata> {
  const objectUrl = URL.createObjectURL(file);

  return new Promise<VideoMetadata>((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    let settled = false;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
      clearTimeout(timeoutId);
    };

    const fail = (error: ApiError) => {
      if (settled) return;
      settled = true;
      cleanup();
      URL.revokeObjectURL(objectUrl);
      reject(error);
    };

    const finishWithThumbnail = (thumb: string | null) => {
      if (settled) return;
      settled = true;
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;
      cleanup();
      resolve({
        durationSec: video.duration,
        width,
        height,
        resolution: `${width} × ${height}`,
        thumbnailUrl: thumb ?? generatePlaceholderThumbnail(file.name),
        objectUrl,
      });
    };

    const timeoutId = setTimeout(() => {
      fail(
        new ApiError(
          "UNREADABLE_VIDEO",
          "Timed out reading video metadata",
          "Your browser couldn't inspect this file quickly enough. Try a smaller MP4 (H.264) clip."
        )
      );
    }, 8000);

    video.onloadedmetadata = () => {
      const check = validateVideoDuration(video.duration);
      if (!check.ok) {
        fail(check.error);
        return;
      }

      const seekTarget = Math.min(Math.max(video.duration * 0.12, 0.25), 2.5, Math.max(0, video.duration - 0.1));
      try {
        video.currentTime = seekTarget;
      } catch {
        finishWithThumbnail(null);
      }
    };

    video.onseeked = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finishWithThumbnail(null);
          return;
        }
        const maxWidth = 640;
        const scale = Math.min(1, maxWidth / vw);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(vw * scale);
        canvas.height = Math.round(vh * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finishWithThumbnail(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        finishWithThumbnail(dataUrl);
      } catch {
        finishWithThumbnail(null);
      }
    };

    video.onerror = () => {
      fail(
        new ApiError(
          "UNREADABLE_VIDEO",
          "Couldn't decode this video file",
          "The file may use an unsupported codec or be corrupted. Export as MP4 (H.264) and try again."
        )
      );
    };
  });
}

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError("CANCELLED", "Processing cancelled", "Upload job was stopped."));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new ApiError("CANCELLED", "Processing cancelled", "Upload job was stopped."));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function buildMockReels(project: SourceProject): ReelClip[] {
  const safeDuration = Math.max(25, Math.floor(project.durationSec));
  const clipLen = Math.min(42, Math.max(20, Math.floor(safeDuration / 3)));

  const templates: Array<{
    suffix: string;
    title: string;
    hookQuote: string;
    whyThisMoment: string;
    score: number;
    style: CaptionStyle;
    gradient: string;
    tags: string[];
  }> = [
    {
      suffix: "hook-1",
      title: "Opening Hook",
      hookQuote: "Lead with tension so viewers stay past the first beat.",
      whyThisMoment: "Opens with an assertive claim and clean vocal emphasis.",
      score: 95,
      style: "kinetic",
      gradient: "from-[#FF7A45]/35 via-[#FF3D77]/20 to-[#0B0B0F]",
      tags: ["Hook", "High Energy"],
    },
    {
      suffix: "hook-2",
      title: "Core Insight",
      hookQuote: "Every clear takeaway deserves a frame that breathes.",
      whyThisMoment: "Concise standalone point with zero filler before the punchline.",
      score: 90,
      style: "bold-pop",
      gradient: "from-[#7C3AED]/30 via-[#FF3D77]/20 to-[#0B0B0F]",
      tags: ["Insight", "Auto-Framed"],
    },
    {
      suffix: "hook-3",
      title: "Quotable Moment",
      hookQuote: "Clarity outperforms noise on every vertical feed.",
      whyThisMoment: "Short, quotable phrasing that reads effortlessly as captions.",
      score: 87,
      style: "minimal",
      gradient: "from-[#FF7A45]/28 via-[#F59E0B]/15 to-[#0B0B0F]",
      tags: ["Quote", "Shareable"],
    },
    {
      suffix: "hook-4",
      title: "Closing Loop",
      hookQuote: "End tight so the replay flows right back into the hook.",
      whyThisMoment: "Natural final cadence suited for seamless vertical replays.",
      score: 83,
      style: "subtitle",
      gradient: "from-[#3B82F6]/30 via-[#FF3D77]/15 to-[#0B0B0F]",
      tags: ["Outro", "Loopable"],
    },
  ];

  return templates.map((tpl, index) => {
    const startSec = Math.min(index * clipLen, Math.max(0, safeDuration - clipLen));
    const endSec = Math.min(startSec + clipLen, safeDuration);
    return {
      id: `${project.id}-${tpl.suffix}`,
      projectId: project.id,
      title: `${project.title} — ${tpl.title}`,
      hookQuote: tpl.hookQuote,
      whyThisMoment: tpl.whyThisMoment,
      thumbnailUrl: project.thumbnailUrl,
      viralScore: tpl.score,
      startSec,
      endSec,
      durationSec: Math.max(12, endSec - startSec),
      aspectRatio: "9:16",
      status: index < 3 ? "ready" : "draft",
      captionStyle: tpl.style,
      accentGradient: tpl.gradient,
      tags: tpl.tags,
      volume: 90,
      zoom: 108,
      captions: [
        {
          id: `${project.id}-cap-${index}-1`,
          text: tpl.hookQuote,
          startSec: 0,
          endSec: 3.4,
        },
      ],
    };
  });
}

/**
 * MOCK API: Creates an upload job and returns a draft project record.
 * Replace body with `POST /api/uploads` when connecting the real backend.
 */
export async function createUploadJob(
  input: CreateUploadJobInput
): Promise<CreateUploadJobResponse> {
  await waitWithSignal(220);
  const id = `proj-${Date.now()}`;
  const cleanTitle =
    input.fileName.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim() || "Untitled Video";

  const project: SourceProject = {
    id,
    title: cleanTitle,
    fileName: input.fileName,
    fileSizeBytes: input.fileSizeBytes,
    durationSec: input.durationSec,
    resolution: input.resolution,
    uploadedAt: "Just now",
    status: "uploading",
    progress: 0,
    videoObjectUrl: input.objectUrl,
    thumbnailUrl: input.thumbnailUrl ?? undefined,
    reelsCount: 0,
  };

  return {
    jobId: `job-${id}`,
    project,
  };
}

/**
 * MOCK API: Simulates the 4-stage server processing pipeline with progress events.
 * Replace with SSE / WebSocket / polling against `GET /api/jobs/:jobId` later.
 */
export async function processVideoJob(input: {
  jobId: string;
  project: SourceProject;
  signal?: AbortSignal;
  onProgress: (event: ProcessingProgressEvent) => void;
}): Promise<UploadJobResult> {
  const { jobId, project, signal, onProgress } = input;

  const schedule: Array<{
    stepId: ProcessingStepId;
    stepIndex: number;
    ticks: Array<{ progress: number; message: string; delayMs: number }>;
  }> = [
    {
      stepId: "uploading",
      stepIndex: 0,
      ticks: [
        { progress: 8, message: "Initializing multipart upload…", delayMs: 280 },
        { progress: 19, message: "Transferring video chunks…", delayMs: 420 },
        { progress: 28, message: "Upload verified.", delayMs: 320 },
      ],
    },
    {
      stepId: "transcribing",
      stepIndex: 1,
      ticks: [
        { progress: 38, message: "Isolating vocal track…", delayMs: 450 },
        { progress: 50, message: "Aligning word-level timestamps…", delayMs: 520 },
        { progress: 58, message: "Transcript complete.", delayMs: 300 },
      ],
    },
    {
      stepId: "finding_moments",
      stepIndex: 2,
      ticks: [
        { progress: 67, message: "Scanning for opening hooks…", delayMs: 480 },
        { progress: 78, message: "Ranking candidate clip boundaries…", delayMs: 500 },
        { progress: 84, message: "Selected 4 standout segments.", delayMs: 280 },
      ],
    },
    {
      stepId: "creating_reels",
      stepIndex: 3,
      ticks: [
        { progress: 91, message: "Reframing subjects to 9:16…", delayMs: 480 },
        { progress: 97, message: "Rendering caption overlays…", delayMs: 460 },
        { progress: 100, message: "4 reels ready to edit.", delayMs: 260 },
      ],
    },
  ];

  for (const stage of schedule) {
    for (const tick of stage.ticks) {
      await waitWithSignal(tick.delayMs, signal);
      onProgress({
        jobId,
        stepId: stage.stepId,
        stepIndex: stage.stepIndex,
        progress: tick.progress,
        message: tick.message,
      });
    }
  }

  const reels = buildMockReels(project);
  const completedProject: SourceProject = {
    ...project,
    status: "ready",
    progress: 100,
    reelsCount: reels.length,
  };

  return {
    jobId,
    project: completedProject,
    reels,
  };
}

/**
 * MOCK API: Retrieves generated reels for a project.
 */
export async function getGeneratedReels(project: SourceProject): Promise<ReelClip[]> {
  await waitWithSignal(200);
  return buildMockReels(project);
}

/**
 * MOCK API: Simulates fetching a project by ID from the backend.
 */
export async function fetchProjectById(
  projectId: string,
  knownProjects: SourceProject[],
  delayMs = 420
): Promise<SourceProject> {
  await waitWithSignal(delayMs);
  const found = knownProjects.find((p) => p.id === projectId);
  if (!found) {
    throw new ApiError(
      "NETWORK_ERROR",
      "Project not found",
      `We couldn't find a project matching ID "${projectId}". It may have been removed or expired.`
    );
  }
  return found;
}

/**
 * MOCK API: Deletes a single generated reel on the backend.
 */
export async function deleteReelById(reelId: string): Promise<{ deletedId: string }> {
  await waitWithSignal(260);
  return { deletedId: reelId };
}

/**
 * MOCK API: Returns a synthetic sample file metadata bundle so reviewers can test `/upload` instantly.
 */
export function getSampleUploadMeta(): {
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  resolution: string;
  thumbnailUrl: string | null;
} {
  return {
    fileName: "product-launch-keynote-1080p.mp4",
    fileSizeBytes: 84_600_000,
    durationSec: 268,
    resolution: "1920 × 1080",
    thumbnailUrl: generatePlaceholderThumbnail("Product Launch Keynote"),
  };
}
