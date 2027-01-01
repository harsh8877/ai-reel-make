import { useAuthStore } from "@/stores/auth-store";
import type { EditDoc } from "@/types/edit-doc";
import type { ApiClip, ApiJob, ApiProject, ClipStatus } from "@/types/reel";

/**
 * Single source of truth for client-side upload checks (mirrored by Express server + ffprobe).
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

export const PROCESSING_STEPS = [
  {
    id: "uploading",
    label: "Uploading",
    description: "Uploading video directly to Cloudflare R2",
  },
  {
    id: "transcribing",
    label: "Transcribing",
    description: "Extracting audio and word-level timestamps",
  },
  {
    id: "finding_moments",
    label: "Finding best moments",
    description: "Selecting 3–5 self-contained 30–60s moments",
  },
  {
    id: "creating_reels",
    label: "Creating reels",
    description: "Center-cropping to 9:16 and saving EditDoc clips",
  },
] as const;

export class ApiError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly detail?: string;

  constructor(code: string, message: string, options?: { status?: number; detail?: string }) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = options?.status;
    this.detail = options?.detail;
  }
}

function getApiBaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
  if (!url) {
    throw new ApiError(
      "MISSING_API_URL",
      "NEXT_PUBLIC_API_URL is not configured",
      { detail: "Set NEXT_PUBLIC_API_URL in .env.local pointing to your Express API server." }
    );
  }
  return url;
}

/**
 * Authenticated fetch wrapper attaching Firebase Auth ID token on every request.
 * Automatically refreshes the ID token once if the server returns 401.
 */
async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  didRetryAuth = false
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const idToken = await useAuthStore.getState().getIdToken(didRetryAuth);

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${idToken}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
    });
  } catch (err) {
    if (err instanceof TypeError) {
      let isLocalBackend = false;
      try {
        const hostname = new URL(baseUrl).hostname;
        isLocalBackend =
          hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
      } catch {
        isLocalBackend = false;
      }

      const message = isLocalBackend
        ? `Cannot reach API server at ${baseUrl}. Start the backend in a separate terminal with: npm.cmd run dev:backend`
        : `Cannot reach API server at ${baseUrl}. The server may be restarting or temporarily overloaded — please wait a moment and try again.`;

      throw new ApiError("NETWORK_ERROR", message, { detail: err.message });
    }
    throw err;
  }

  if (response.status === 401 && !didRetryAuth) {
    return apiFetch<T>(path, init, true);
  }

  if (!response.ok) {
    let code = "HTTP_ERROR";
    let message = `Request failed (${response.status})`;
    let detail: string | undefined;

    try {
      const payload = (await response.json()) as {
        error?: { code?: string; message?: string; details?: unknown };
      };
      if (payload.error?.code) code = payload.error.code;
      if (payload.error?.message) message = payload.error.message;
      if (typeof payload.error?.details === "string") detail = payload.error.details;
    } catch {
      // Leave fallback error message
    }

    throw new ApiError(code, message, { status: response.status, detail });
  }

  return (await response.json()) as T;
}

/* -------------------------------------------------------------------------- */
/* Client-side pre-flight validation & metadata inspection                    */
/* -------------------------------------------------------------------------- */

export interface VideoMetadata {
  durationSec: number;
  width: number;
  height: number;
  resolution: string;
  thumbnailUrl: string | null;
  objectUrl: string;
}

export function validateVideoFile(
  file: File
): { ok: true } | { ok: false; error: ApiError } {
  const lowerName = file.name.toLowerCase();
  const validExt = UPLOAD_CONSTRAINTS.acceptedExtensions.some((ext) =>
    lowerName.endsWith(ext)
  );
  const validMime =
    file.type === "" ||
    UPLOAD_CONSTRAINTS.acceptedMimeTypes.some((mime) => mime === file.type);

  if (!validExt || !validMime) {
    return {
      ok: false,
      error: new ApiError("INVALID_FORMAT", "Unsupported video format", {
        detail: `"${file.name}" isn't supported. Please choose an MP4, MOV, or WebM video.`,
      }),
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: new ApiError("UNREADABLE_VIDEO", "Empty video file", {
        detail: "This file has 0 bytes. Please select a valid recording.",
      }),
    };
  }

  if (file.size > UPLOAD_CONSTRAINTS.maxSizeBytes) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: new ApiError("FILE_TOO_LARGE", "File exceeds the 500 MB limit", {
        detail: `Your file is ${sizeMb} MB. Please trim or compress it below 500 MB.`,
      }),
    };
  }

  return { ok: true };
}

export function validateVideoDuration(
  durationSec: number
): { ok: true } | { ok: false; error: ApiError } {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return {
      ok: false,
      error: new ApiError("UNREADABLE_VIDEO", "Could not read video duration", {
        detail: "The video metadata appears invalid or corrupted.",
      }),
    };
  }

  if (durationSec > UPLOAD_CONSTRAINTS.maxDurationSec) {
    const mins = Math.floor(durationSec / 60);
    const secs = Math.floor(durationSec % 60);
    return {
      ok: false,
      error: new ApiError("DURATION_EXCEEDED", "Video exceeds the 10-minute limit", {
        detail: `Your video is ${mins}:${String(secs).padStart(2, "0")} long. Upload a video 10 minutes or shorter.`,
      }),
    };
  }

  return { ok: true };
}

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
      clearTimeout(timer);
    };

    const fail = (err: ApiError) => {
      if (settled) return;
      settled = true;
      cleanup();
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };

    const finish = (thumbnailUrl: string | null) => {
      if (settled) return;
      settled = true;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      cleanup();
      resolve({
        durationSec: video.duration,
        width,
        height,
        resolution: width && height ? `${width} × ${height}` : "Unknown",
        thumbnailUrl,
        objectUrl,
      });
    };

    const timer = setTimeout(() => {
      fail(
        new ApiError("UNREADABLE_VIDEO", "Timed out reading video metadata", {
          detail: "Try another MP4 (H.264), MOV, or WebM file.",
        })
      );
    }, 8000);

    video.onloadedmetadata = () => {
      const check = validateVideoDuration(video.duration);
      if (!check.ok) {
        fail(check.error);
        return;
      }
      const seekTarget = Math.min(
        Math.max(video.duration * 0.12, 0.25),
        2.5,
        Math.max(0, video.duration - 0.1)
      );
      try {
        video.currentTime = seekTarget;
      } catch {
        finish(null);
      }
    };

    video.onseeked = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finish(null);
          return;
        }
        const scale = Math.min(1, 640 / vw);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(vw * scale);
        canvas.height = Math.round(vh * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/jpeg", 0.85));
      } catch {
        finish(null);
      }
    };

    video.onerror = () => {
      fail(
        new ApiError("UNREADABLE_VIDEO", "Couldn't decode this video file", {
          detail: "Export as MP4 (H.264) and try again.",
        })
      );
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Real Express API Endpoints                                                 */
/* -------------------------------------------------------------------------- */

export interface CreateProjectResponse {
  project: ApiProject;
  job: ApiJob;
  upload: {
    method: "PUT";
    url: string;
    key: string;
    expiresInSec: number;
    requiredHeaders: Record<string, string>;
  };
}

export async function createProject(input: {
  title?: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}): Promise<CreateProjectResponse> {
  return apiFetch<CreateProjectResponse>("/api/projects", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * Direct browser PUT upload to Cloudflare R2 presigned URL with real byte progress.
 */
export function uploadFileToPresignedUrl(params: {
  url: string;
  file: File;
  contentType: string;
  onProgress: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", params.url, true);
    xhr.setRequestHeader("Content-Type", params.contentType);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        params.onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress(100);
        resolve();
      } else {
        reject(
          new ApiError("R2_UPLOAD_FAILED", `Storage upload failed (${xhr.status})`, {
            status: xhr.status,
            detail: "Verify Cloudflare R2 CORS allows PUT requests from this origin.",
          })
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiError("R2_NETWORK_ERROR", "Network error uploading to Cloudflare R2", {
          detail: "Check your internet connection and R2 bucket CORS configuration.",
        })
      );
    };

    xhr.onabort = () => {
      reject(new ApiError("CANCELLED", "Upload cancelled"));
    };

    if (params.signal) {
      if (params.signal.aborted) {
        xhr.abort();
        return;
      }
      params.signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }

    xhr.send(params.file);
  });
}

export async function confirmProjectUpload(projectId: string): Promise<{
  project: ApiProject;
  job: ApiJob;
}> {
  return apiFetch<{ project: ApiProject; job: ApiJob }>(
    `/api/projects/${encodeURIComponent(projectId)}/confirm-upload`,
    { method: "POST" }
  );
}

export async function retryProjectJob(projectId: string): Promise<{
  project: ApiProject;
  job: ApiJob;
}> {
  return apiFetch<{ project: ApiProject; job: ApiJob }>(
    `/api/projects/${encodeURIComponent(projectId)}/retry`,
    { method: "POST" }
  );
}

export async function listProjects(): Promise<ApiProject[]> {
  const data = await apiFetch<{ projects: ApiProject[] }>("/api/projects");
  return data.projects;
}

export async function getProject(projectId: string): Promise<{
  project: ApiProject;
  latestJob: ApiJob | null;
}> {
  return apiFetch<{ project: ApiProject; latestJob: ApiJob | null }>(
    `/api/projects/${encodeURIComponent(projectId)}`
  );
}

export async function deleteProject(projectId: string): Promise<void> {
  await apiFetch<{ deletedProjectId: string }>(
    `/api/projects/${encodeURIComponent(projectId)}`,
    { method: "DELETE" }
  );
}

export interface JobStatusResponse {
  job: ApiJob;
  queuePosition: number | null;
  downloadUrl: string | null;
  expired: boolean;
  expiresAt: string | null;
}

export async function getJobStatus(jobId: string): Promise<JobStatusResponse> {
  return apiFetch<JobStatusResponse>(`/api/jobs/${encodeURIComponent(jobId)}`);
}

export async function listClips(projectId?: string): Promise<ApiClip[]> {
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
  const data = await apiFetch<{ clips: ApiClip[] }>(`/api/clips${query}`);
  return data.clips;
}

export async function getClip(clipId: string): Promise<ApiClip> {
  const data = await apiFetch<{ clip: ApiClip }>(
    `/api/clips/${encodeURIComponent(clipId)}`
  );
  return data.clip;
}

export async function updateClip(
  clipId: string,
  patch: {
    title?: string;
    status?: ClipStatus;
    whyThisMoment?: string;
    caption?: string;
    hashtags?: string[];
    editDoc?: EditDoc;
  }
): Promise<ApiClip> {
  const data = await apiFetch<{ clip: ApiClip }>(
    `/api/clips/${encodeURIComponent(clipId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(patch),
    }
  );
  return data.clip;
}

export async function deleteClip(clipId: string): Promise<void> {
  await apiFetch<{ deletedClipId: string }>(
    `/api/clips/${encodeURIComponent(clipId)}`,
    { method: "DELETE" }
  );
}

export async function chatEditClip(
  clipId: string,
  payload: { message: string; currentFrame: number; editDoc: EditDoc }
): Promise<{
  summary: string;
  actions: unknown[];
  rejectedCount: number;
  editDoc: EditDoc;
}> {
  return apiFetch(`/api/clips/${encodeURIComponent(clipId)}/chat`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type ExportAspectRatio = "9:16" | "1:1" | "4:5" | "16:9";
export type ExportQuality = "1080p" | "4k";
export type ExportFps = 30 | 60;

export async function exportClip(
  clipId: string,
  editDoc: EditDoc,
  options?: {
    aspectRatio?: ExportAspectRatio;
    quality?: ExportQuality;
    fps?: ExportFps;
  }
): Promise<{
  job: ApiJob;
  queuePosition: number;
  priorityLane?: "priority" | "standard";
  resolved?: {
    aspectRatio: ExportAspectRatio;
    quality: ExportQuality;
    fps: ExportFps;
    showWatermark: boolean;
  };
}> {
  return apiFetch(`/api/clips/${encodeURIComponent(clipId)}/export`, {
    method: "POST",
    body: JSON.stringify({
      editDoc,
      ...(options ?? {}),
    }),
  });
}

export interface DetectedCut {
  id: string;
  kind: "pause" | "filler";
  label: string;
  detail: string;
  from: number;
  to: number;
  durationSec: number;
  wordIndices: number[];
}

export interface DetectCutsResponse {
  suggestions: DetectedCut[];
  stats: {
    pauseCount: number;
    fillerCount: number;
    totalSavedFrames: number;
    totalSavedSec: number;
  };
}

export async function detectClipCuts(
  clipId: string,
  payload: {
    minPauseSec: number;
    padFrames?: number;
    includePauses: boolean;
    includeFillers: boolean;
    customFillers?: string[];
    editDoc?: EditDoc;
  }
): Promise<DetectCutsResponse> {
  return apiFetch<DetectCutsResponse>(
    `/api/clips/${encodeURIComponent(clipId)}/detect-cuts`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function generateClipThumbnails(
  clipId: string
): Promise<{ filmstripUrls: string[] }> {
  return apiFetch<{ filmstripUrls: string[] }>(
    `/api/clips/${encodeURIComponent(clipId)}/thumbnails`,
    { method: "POST" }
  );
}

export async function saveClipCover(
  clipId: string,
  payload: { frame: number; fps?: number } | { imageDataUrl: string }
): Promise<{ coverKey: string; coverUrl: string }> {
  return apiFetch<{ coverKey: string; coverUrl: string }>(
    `/api/clips/${encodeURIComponent(clipId)}/cover`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export type MetadataLanguage = "auto" | "en" | "hi" | "gu";
export type MetadataTone = "punchy" | "educational" | "casual" | "professional";

export interface GeneratedClipMetadata {
  title: string;
  caption: string;
  hashtags: string[];
}

export async function generateClipMetadata(
  clipId: string,
  payload: {
    language: MetadataLanguage;
    tone: MetadataTone;
    editDoc?: EditDoc;
  }
): Promise<GeneratedClipMetadata> {
  return apiFetch<GeneratedClipMetadata>(
    `/api/clips/${encodeURIComponent(clipId)}/generate-metadata`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function reframeClip(
  clipId: string,
  payload: { cropCenterX: number; cropCenterY: number }
): Promise<ApiClip> {
  const data = await apiFetch<{ clip: ApiClip }>(
    `/api/clips/${encodeURIComponent(clipId)}/reframe`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return data.clip;
}

export async function uploadSegmentationMask(
  clipId: string,
  payload: { effectId: string; imageDataUrl: string }
): Promise<{ maskKey: string; maskUrl: string }> {
  return apiFetch<{ maskKey: string; maskUrl: string }>(
    `/api/clips/${encodeURIComponent(clipId)}/segmentation-mask`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

/* -------------------------------------------------------------------------- */
/* Media Assets (Music, SFX, Images)                                          */
/* -------------------------------------------------------------------------- */

export interface ApiAsset {
  _id: string;
  userId: string;
  kind: "music" | "sfx" | "image" | "video";
  name: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  durationSec?: number;
  r2Key: string;
  uploaded: boolean;
  url: string | null;
  createdAt: string;
}

export async function createAsset(input: {
  kind: "music" | "sfx" | "image" | "video";
  name?: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  durationSec?: number;
}): Promise<{ asset: ApiAsset; upload: { method: "PUT"; url: string; key: string; expiresInSec: number } }> {
  return apiFetch("/api/assets", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function confirmAssetUpload(assetId: string): Promise<ApiAsset> {
  const data = await apiFetch<{ asset: ApiAsset }>(
    `/api/assets/${encodeURIComponent(assetId)}/confirm`,
    { method: "POST" }
  );
  return data.asset;
}

export async function listAssets(
  kind?: "music" | "sfx" | "image" | "video"
): Promise<ApiAsset[]> {
  const query = kind ? `?kind=${encodeURIComponent(kind)}` : "";
  const data = await apiFetch<{ assets: ApiAsset[] }>(`/api/assets${query}`);
  return data.assets;
}

export async function deleteAsset(assetId: string): Promise<void> {
  await apiFetch<{ deletedAssetId: string }>(
    `/api/assets/${encodeURIComponent(assetId)}`,
    { method: "DELETE" }
  );
}

export interface ApiBuiltinMusicTrack {
  id: string;
  assetId: string;
  name: string;
  mood: string;
  bpm: number;
  durationSec: number;
  description: string;
  accentColor: string;
  url: string | null;
}

export async function listBuiltinMusic(): Promise<ApiBuiltinMusicTrack[]> {
  const data = await apiFetch<{ tracks: ApiBuiltinMusicTrack[] }>(
    "/api/assets/builtin-music"
  );
  return data.tracks;
}

export async function prepareBuiltinMusic(
  trackId: string
): Promise<ApiBuiltinMusicTrack & { url: string }> {
  const data = await apiFetch<{ track: ApiBuiltinMusicTrack & { url: string } }>(
    `/api/assets/builtin-music/${encodeURIComponent(trackId)}/prepare`,
    { method: "POST" }
  );
  return data.track;
}

export interface ApiBuiltinSfxItem {
  id: string;
  assetId: string;
  name: string;
  category: string;
  durationSec: number;
  description: string;
  accentColor: string;
  url: string | null;
}

export async function listBuiltinSfx(): Promise<ApiBuiltinSfxItem[]> {
  const data = await apiFetch<{ sfx: ApiBuiltinSfxItem[] }>(
    "/api/assets/builtin-sfx"
  );
  return data.sfx;
}

export async function prepareBuiltinSfx(
  sfxId: string
): Promise<ApiBuiltinSfxItem & { url: string }> {
  const data = await apiFetch<{ sfx: ApiBuiltinSfxItem & { url: string } }>(
    `/api/assets/builtin-sfx/${encodeURIComponent(sfxId)}/prepare`,
    { method: "POST" }
  );
  return data.sfx;
}

/* -------------------------------------------------------------------------- */
/* User Favourites (Subtitles, Colour Grades, Effects)                        */
/* -------------------------------------------------------------------------- */

export type FavouriteSection = "subtitles" | "colours" | "effects";

export interface UserFavourites {
  subtitles: string[];
  colours: string[];
  effects: string[];
}

export async function getUserFavourites(): Promise<UserFavourites> {
  const data = await apiFetch<{ favourites: UserFavourites }>(
    "/api/users/me/favourites"
  );
  return data.favourites;
}

export async function toggleUserFavourite(
  section: FavouriteSection,
  itemId: string,
  favourited: boolean
): Promise<UserFavourites> {
  const data = await apiFetch<{ favourites: UserFavourites }>(
    "/api/users/me/favourites",
    {
      method: "PATCH",
      body: JSON.stringify({ section, itemId, favourited }),
    }
  );
  return data.favourites;
}

/* -------------------------------------------------------------------------- */
/* /generate — Official Gemini Veo Video & Image Generation                   */
/* -------------------------------------------------------------------------- */

export type GenerationType = "video" | "image";
export type GenerationStatus = "queued" | "processing" | "completed" | "failed" | "blocked";
export type VideoDurationSec = 4 | 6 | 8;
export type VideoAspectRatio = "16:9" | "9:16";
export type ImageAspectRatio = "16:9" | "9:16" | "1:1" | "4:5";

export interface ApiGeneration {
  _id: string;
  userId: string;
  type: GenerationType;
  status: GenerationStatus;
  prompt: string;
  aspectRatio: ImageAspectRatio;
  durationSec?: VideoDurationSec;
  providerModel: string;
  resolution: string;
  estimatedCostUsd: number;
  actualCostUsd: number;
  mimeType?: string;
  fileSizeBytes?: number;
  progress: number;
  message: string;
  errorMessage?: string;
  safetyFlagged: boolean;
  safetyReason?: string;
  expiresAt: string;
  daysRemaining: number;
  outputUrl: string | null;
  thumbnailUrl: string | null;
  referenceImageUrl: string | null;
  createdAt: string;
}

export interface GenerationMetaResponse {
  configured: boolean;
  imageConfigured?: boolean;
  videoConfigured?: boolean;
  imageProvider?: "gemini" | "cloudflare" | "pollinations";
  videoProvider?: "gemini" | "free-motion";
  models: {
    video: string;
    image: string;
  };
  pricing: {
    videoPerSecUsd: number;
    imagePerUnitUsd: number;
    videoEstimates: Record<"4" | "6" | "8", number>;
  };
  limits: {
    userDailySpendLimitUsd: number;
    userDailyCountLimit: number;
    userDailyImageLimit?: number;
    userDailyVideoLimit?: number;
    siteDailySpendLimitUsd: number;
    retentionDays: number;
    oneActiveJobPerUser: boolean;
  };
  usage: {
    dayKey: string;
    resetAt: string;
    userSpentTodayUsd: number;
    userCountToday: number;
    userRemainingUsd: number;
    userRemainingCount: number;
    siteSpentTodayUsd: number;
    siteRemainingUsd: number;
    byType?: {
      image: {
        countToday: number;
        dailyLimit?: number;
        remainingCount?: number;
        spentTodayUsd: number;
      };
      video: {
        countToday: number;
        dailyLimit?: number;
        remainingCount?: number;
        spentTodayUsd: number;
      };
    };
  };
  activeJobId: string | null;
}

export async function getGenerationMeta(): Promise<GenerationMetaResponse> {
  return apiFetch<GenerationMetaResponse>("/api/generations/meta");
}

export async function createReferenceUpload(input: {
  fileName: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  fileSizeBytes: number;
}): Promise<{
  upload: {
    method: "PUT";
    url: string;
    key: string;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    expiresInSec: number;
  };
}> {
  return apiFetch("/api/generations/reference-upload", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type CreateGenerationPayload =
  | {
      type: "video";
      prompt: string;
      aspectRatio: VideoAspectRatio;
      durationSec: VideoDurationSec;
    }
  | {
      type: "image";
      prompt: string;
      aspectRatio: ImageAspectRatio;
      referenceImageKey?: string;
      referenceImageMimeType?: "image/png" | "image/jpeg" | "image/webp";
    };

export async function createGeneration(
  payload: CreateGenerationPayload
): Promise<{ generation: ApiGeneration; queuePosition: number }> {
  return apiFetch("/api/generations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listGenerations(): Promise<{
  generations: ApiGeneration[];
  activeJobId: string | null;
  queuePosition: number | null;
}> {
  return apiFetch("/api/generations");
}

export async function getGeneration(
  id: string
): Promise<{ generation: ApiGeneration; queuePosition: number | null }> {
  return apiFetch(`/api/generations/${encodeURIComponent(id)}`);
}

export async function deleteGeneration(id: string): Promise<void> {
  await apiFetch(`/api/generations/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function saveGenerationToAssets(id: string): Promise<ApiAsset> {
  const data = await apiFetch<{ asset: ApiAsset }>(
    `/api/generations/${encodeURIComponent(id)}/save-to-assets`,
    { method: "POST" }
  );
  return data.asset;
}

/* -------------------------------------------------------------------------- */
/* Profile, Storage Usage, Delete Account & Razorpay Billing                  */
/* -------------------------------------------------------------------------- */

export interface CreditCosts {
  uploadProject: number;
  exportClip: number;
  generateImage: number;
  generateVideo: number;
}

export interface UserProfileResponse {
  profile: {
    id: string;
    firebaseUid: string;
    email: string;
    displayName: string;
    role: "user" | "admin";
    plan: "free" | "pro";
    planName: string;
    planExpiresAt: string | null;
    creditsBalance: number;
    monthlyCredits: number;
    creditsResetAt: string;
    createdAt: string;
  };
  storage: {
    totalBytes: number;
    projectsBytes: number;
    assetsBytes: number;
    generationsBytes: number;
    projectCount: number;
    clipCount: number;
    assetCount: number;
    generationCount: number;
    limitBytes: number;
    percentUsed: number;
  };
  creditCosts: CreditCosts;
}

export async function getUserProfile(): Promise<UserProfileResponse> {
  return apiFetch<UserProfileResponse>("/api/users/me");
}

export async function updateUserProfile(displayName: string): Promise<{ displayName: string }> {
  return apiFetch<{ displayName: string }>("/api/users/me", {
    method: "PATCH",
    body: JSON.stringify({ displayName }),
  });
}

export async function deleteUserAccount(): Promise<{
  deleted: boolean;
  deletedFilesCount: number;
}> {
  return apiFetch("/api/users/me", {
    method: "DELETE",
    body: JSON.stringify({ confirm: "DELETE" }),
  });
}

export interface BillingPlan {
  id: "free" | "pro";
  name: string;
  pricePaise: number;
  currency: string;
  monthlyCredits: number;
  storageLimitBytes: number;
  billingCycleDays: number;
  features: string[];
}

export interface BillingPlansResponse {
  razorpay: {
    configured: boolean;
    testMode: boolean;
    keyId: string | null;
  };
  plans: BillingPlan[];
  creditCosts: CreditCosts;
  current: {
    plan: "free" | "pro";
    planExpiresAt: string | null;
    creditsBalance: number;
    creditsResetAt: string;
  };
}

export interface ApiBillingOrder {
  _id: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  plan: "pro";
  amount: number;
  currency: string;
  creditsGranted: number;
  receipt: string;
  status: "created" | "paid" | "failed" | "refunded";
  verifiedBy?: "checkout" | "webhook";
  failureReason?: string;
  paidAt?: string;
  createdAt: string;
}

export async function getBillingPlans(): Promise<BillingPlansResponse> {
  return apiFetch<BillingPlansResponse>("/api/billing/plans");
}

export async function createBillingOrder(idempotencyKey: string): Promise<{
  order: ApiBillingOrder;
  reused: boolean;
  razorpay: {
    keyId: string | null;
    orderId: string;
    amount: number;
    currency: string;
    name: string;
    description: string;
  };
}> {
  return apiFetch("/api/billing/orders", {
    method: "POST",
    headers: {
      "Idempotency-Key": idempotencyKey,
    },
  });
}

export async function verifyBillingPayment(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{
  verified: boolean;
  newlyActivated: boolean;
  order: ApiBillingOrder;
  account: {
    plan: "free" | "pro";
    planExpiresAt: string | null;
    creditsBalance: number;
    creditsResetAt: string | null;
  };
}> {
  return apiFetch("/api/billing/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getBillingHistory(): Promise<ApiBillingOrder[]> {
  const data = await apiFetch<{ orders: ApiBillingOrder[] }>("/api/billing/history");
  return data.orders;
}

/* -------------------------------------------------------------------------- */
/* Abuse Reporting, Client Error Monitoring & Role-Protected Admin Panel      */
/* -------------------------------------------------------------------------- */

export type ReportCategory =
  | "copyright"
  | "harassment"
  | "explicit_content"
  | "violence"
  | "fraud_spam"
  | "security"
  | "support"
  | "other";

export async function submitReport(payload: {
  reporterEmail: string;
  category: ReportCategory;
  targetType?: "project" | "clip" | "user" | "generation" | "general";
  targetId?: string;
  subject: string;
  details: string;
}): Promise<{ reportId: string; status: string; message: string }> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/api/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: { message?: string } };
      if (data.error?.message) message = data.error.message;
    } catch {
      // keep fallback
    }
    throw new ApiError("REPORT_FAILED", message, { status: res.status });
  }
  return (await res.json()) as { reportId: string; status: string; message: string };
}

export async function reportClientError(payload: {
  message: string;
  route?: string;
  stack?: string;
  code?: string;
}): Promise<void> {
  try {
    const baseUrl = getApiBaseUrl();
    await fetch(`${baseUrl}/api/monitoring/client-error`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Monitoring must never break UX
  }
}

export interface AdminOverview {
  users: { total: number; blocked: number; pro: number };
  projects: { total: number; pendingModeration: number };
  jobs: { active: number; failed: number };
  reports: { open: number };
  errors: { unresolved: number };
  aiCost: {
    todayUsd: number;
    todayCount: number;
    totalCompletedUsd: number;
    totalCompletedCount: number;
  };
  latestBackup: {
    _id: string;
    r2Key: string;
    sizeBytes: number;
    createdAt: string;
  } | null;
}

export interface AdminUserRow {
  _id: string;
  email: string;
  displayName?: string;
  role: "user" | "admin";
  plan: "free" | "pro";
  creditsBalance: number;
  isBlocked: boolean;
  blockedReason?: string;
  createdAt: string;
}

export interface AdminJobRow {
  _id: string;
  type: string;
  status: string;
  step: string;
  progress: number;
  message: string;
  errorMessage?: string;
  userId?: { email?: string; displayName?: string } | string;
  projectId?: { title?: string } | string;
  createdAt: string;
}

export interface AdminErrorEvent {
  _id: string;
  source: string;
  level: string;
  code?: string;
  message: string;
  route?: string;
  requestId?: string;
  resolved: boolean;
  createdAt: string;
}

export interface AdminReportRow {
  _id: string;
  reporterEmail: string;
  category: ReportCategory;
  targetType: string;
  targetId?: string;
  subject: string;
  details: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  resolutionNote?: string;
  createdAt: string;
}

export interface AdminModerationProject {
  _id: string;
  title: string;
  fileName: string;
  fileSizeBytes: number;
  status: string;
  moderationStatus: "pending" | "approved" | "flagged" | "removed";
  moderationReason?: string;
  userId?: { email?: string; displayName?: string; isBlocked?: boolean } | string;
  createdAt: string;
}

export interface AdminBackupRow {
  _id: string;
  r2Key: string;
  triggeredBy: string;
  sizeBytes: number;
  status: "completed" | "failed";
  errorMessage?: string;
  documentCounts: Record<string, number>;
  createdAt: string;
}

export async function getAdminOverview(): Promise<AdminOverview> {
  return apiFetch("/api/admin/overview");
}

export async function getAdminUsers(): Promise<AdminUserRow[]> {
  const data = await apiFetch<{ users: AdminUserRow[] }>("/api/admin/users");
  return data.users;
}

export async function setAdminUserBlocked(
  userId: string,
  blocked: boolean,
  reason?: string
): Promise<AdminUserRow> {
  const data = await apiFetch<{ user: AdminUserRow }>(
    `/api/admin/users/${encodeURIComponent(userId)}/block`,
    { method: "PATCH", body: JSON.stringify({ blocked, reason }) }
  );
  return data.user;
}

export async function getAdminJobs(): Promise<AdminJobRow[]> {
  const data = await apiFetch<{ jobs: AdminJobRow[] }>("/api/admin/jobs");
  return data.jobs;
}

export async function getAdminFailures(): Promise<{
  failedJobs: AdminJobRow[];
  failedGenerations: Array<{
    _id: string;
    type: string;
    status: string;
    prompt: string;
    errorMessage?: string;
    safetyReason?: string;
    userId?: { email?: string } | string;
    updatedAt: string;
  }>;
  errorEvents: AdminErrorEvent[];
}> {
  return apiFetch("/api/admin/failures");
}

export async function resolveAdminError(errorId: string): Promise<void> {
  await apiFetch(`/api/admin/errors/${encodeURIComponent(errorId)}/resolve`, {
    method: "PATCH",
  });
}

export async function getAdminAiCost(): Promise<{
  dailySiteLedger: Array<{
    _id: string;
    dayKey: string;
    reservedUsd: number;
    jobCount: number;
  }>;
  byModel: Array<{ _id: string; totalUsd: number; count: number }>;
  topUsers: Array<{ userId: string; email: string; totalUsd: number; count: number }>;
}> {
  return apiFetch("/api/admin/ai-cost");
}

export async function getAdminModeration(): Promise<AdminModerationProject[]> {
  const data = await apiFetch<{ projects: AdminModerationProject[] }>("/api/admin/moderation");
  return data.projects;
}

export async function moderateProject(
  projectId: string,
  status: "approved" | "flagged" | "removed",
  reason?: string
): Promise<AdminModerationProject> {
  const data = await apiFetch<{ project: AdminModerationProject }>(
    `/api/admin/moderation/${encodeURIComponent(projectId)}`,
    { method: "PATCH", body: JSON.stringify({ status, reason }) }
  );
  return data.project;
}

export async function getAdminReports(): Promise<AdminReportRow[]> {
  const data = await apiFetch<{ reports: AdminReportRow[] }>("/api/admin/reports");
  return data.reports;
}

export async function updateAdminReport(
  reportId: string,
  status: AdminReportRow["status"],
  resolutionNote?: string
): Promise<AdminReportRow> {
  const data = await apiFetch<{ report: AdminReportRow }>(
    `/api/admin/reports/${encodeURIComponent(reportId)}`,
    { method: "PATCH", body: JSON.stringify({ status, resolutionNote }) }
  );
  return data.report;
}

export async function getAdminBackups(): Promise<AdminBackupRow[]> {
  const data = await apiFetch<{ backups: AdminBackupRow[] }>("/api/admin/backups");
  return data.backups;
}

export async function triggerAdminBackup(): Promise<AdminBackupRow> {
  const data = await apiFetch<{ backup: AdminBackupRow }>("/api/admin/backups", {
    method: "POST",
  });
  return data.backup;
}

/* -------------------------------------------------------------------------- */
/* Pro Features: Hook Score, Hinglish/Gujlish, Auto B-Roll, My Skills, Brands */
/* -------------------------------------------------------------------------- */

import type { HookAnalysis } from "@/types/reel";
import type {
  AudioMixConfig,
  ColourGrading,
  EffectItem,
  ImageOverlayItem,
  LoudnessTargetLufs,
  SubtitleStyleConfig,
  WordCue,
} from "@/types/edit-doc";

export async function analyzeClipHook(
  clipId: string,
  editDoc?: EditDoc
): Promise<HookAnalysis> {
  const data = await apiFetch<{ hookAnalysis: HookAnalysis }>(
    `/api/clips/${encodeURIComponent(clipId)}/hook-analysis`,
    {
      method: "POST",
      body: JSON.stringify(editDoc ? { editDoc } : {}),
    }
  );
  return data.hookAnalysis;
}

export async function transliterateClipSubtitles(
  clipId: string,
  input: {
    targetScript: "hinglish" | "gujlish";
    includeEnglishBilingual: boolean;
    detectEmphasis: boolean;
    editDoc?: EditDoc;
  }
): Promise<{
  words: WordCue[];
  bilingualWords?: WordCue[];
  emphasisWords: string[];
  targetScript: "hinglish" | "gujlish";
}> {
  return apiFetch(`/api/clips/${encodeURIComponent(clipId)}/transliterate`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function generateClipAutoBroll(
  clipId: string,
  input: { maxClips?: number; editDoc?: EditDoc }
): Promise<{
  overlays: ImageOverlayItem[];
  momentsCount: number;
  creditsCharged: number;
}> {
  return apiFetch(`/api/clips/${encodeURIComponent(clipId)}/auto-broll`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function generateClipSmartSfx(
  clipId: string,
  editDoc?: EditDoc
): Promise<{
  tracks: import("@/types/edit-doc").AudioTrackItem[];
  placedCount: number;
}> {
  return apiFetch(`/api/clips/${encodeURIComponent(clipId)}/smart-sfx`, {
    method: "POST",
    body: JSON.stringify(editDoc ? { editDoc } : {}),
  });
}

export async function generateClipAiVoiceover(
  clipId: string,
  input: {
    language: "en" | "hi" | "gu";
    rewriteHook: boolean;
    customScript?: string;
    voice?: "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer";
    editDoc?: EditDoc;
  }
): Promise<{
  track: import("@/types/edit-doc").AudioTrackItem;
  script: string;
  creditsCharged: number;
}> {
  return apiFetch(`/api/clips/${encodeURIComponent(clipId)}/ai-voiceover`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export interface ApiCustomSkill {
  _id: string;
  name: string;
  category: "Artistic" | "Motion" | "Retro" | "Typography" | "Cinematic";
  description: string;
  shareToken?: string;
  isPublic: boolean;
  baseSkillId?: string | null;
  thumbnailUrl?: string | null;
  effects: EffectItem[];
  colour: ColourGrading;
  subtitleStyle: SubtitleStyleConfig;
  audioMix?: AudioMixConfig;
  createdAt: string;
}

export async function listCustomSkills(): Promise<ApiCustomSkill[]> {
  const data = await apiFetch<{ skills: ApiCustomSkill[] }>("/api/skills");
  return data.skills;
}

export async function getSharedCustomSkill(shareToken: string): Promise<ApiCustomSkill> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/api/skills/shared/${encodeURIComponent(shareToken)}`);
  const json = (await res.json().catch(() => ({}))) as {
    skill?: ApiCustomSkill;
    error?: { message?: string };
  };
  if (!res.ok || !json.skill) {
    throw new Error(json.error?.message || "Shared skill not found.");
  }
  return json.skill;
}

export async function createCustomSkill(input: {
  name: string;
  category: ApiCustomSkill["category"];
  description?: string;
  baseSkillId?: string | null;
  thumbnailUrl?: string | null;
  effects: EffectItem[];
  colour: ColourGrading;
  subtitleStyle: SubtitleStyleConfig;
  audioMix?: AudioMixConfig;
}): Promise<ApiCustomSkill> {
  const data = await apiFetch<{ skill: ApiCustomSkill }>("/api/skills", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.skill;
}

export async function shareCustomSkill(
  skillId: string
): Promise<{ shareToken: string; sharePath: string; skill: ApiCustomSkill }> {
  return apiFetch(`/api/skills/${encodeURIComponent(skillId)}/share`, {
    method: "POST",
  });
}

export async function deleteCustomSkill(skillId: string): Promise<void> {
  await apiFetch(`/api/skills/${encodeURIComponent(skillId)}`, {
    method: "DELETE",
  });
}

export type WatermarkPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface ApiBrandKit {
  _id: string;
  name: string;
  isDefault: boolean;
  logoAssetId?: string | null;
  logoUrl?: string | null;
  primaryColor: string;
  accentColor: string;
  subtitlePreset: string;
  subtitleFontSize: number;
  subtitleTextColor: string;
  subtitleUppercase: boolean;
  defaultSkillId?: string | null;
  colourPreset: string;
  introText: string;
  outroText: string;
  targetLufs: LoudnessTargetLufs;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number;
  watermarkScale: number;
  createdAt: string;
}

export async function listBrandKits(): Promise<ApiBrandKit[]> {
  const data = await apiFetch<{ brandKits: ApiBrandKit[] }>("/api/brand-kits");
  return data.brandKits;
}

export async function createBrandKit(
  input: Omit<ApiBrandKit, "_id" | "logoUrl" | "createdAt">
): Promise<ApiBrandKit> {
  const data = await apiFetch<{ brandKit: ApiBrandKit }>("/api/brand-kits", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.brandKit;
}

export async function deleteBrandKit(brandKitId: string): Promise<void> {
  await apiFetch(`/api/brand-kits/${encodeURIComponent(brandKitId)}`, {
    method: "DELETE",
  });
}

export async function applyBrandKitToProject(
  brandKitId: string,
  projectId: string
): Promise<{ appliedCount: number; brandKitName: string; projectId: string }> {
  return apiFetch(
    `/api/brand-kits/${encodeURIComponent(brandKitId)}/apply-project/${encodeURIComponent(projectId)}`,
    { method: "POST" }
  );
}

/* -------------------------------------------------------------------------- */
/* Growth & Workflow: Batch Export, Social Direct Publish & Client Reviews    */
/* -------------------------------------------------------------------------- */

export async function batchExportProject(
  projectId: string,
  input: {
    brandKitId?: string;
    skillId?: string;
    subtitlePreset?: string;
    colourPreset?: string;
    aspectRatio: ExportAspectRatio;
    quality: ExportQuality;
    fps: ExportFps;
  }
): Promise<{
  queuedCount: number;
  failedCount: number;
  creditsCharged: number;
}> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}/batch-export`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type SocialPlatform = "instagram_reels" | "youtube_shorts";

export interface ApiSocialPost {
  _id: string;
  clipId: string;
  platform: SocialPlatform;
  title: string;
  caption: string;
  hashtags: string[];
  scheduledAt: string;
  status: "scheduled" | "publishing" | "published" | "failed";
  externalNote?: string;
}

export async function listSocialPosts(clipId?: string): Promise<{
  posts: ApiSocialPost[];
  connectors: { instagramReels: boolean; youtubeShorts: boolean };
}> {
  const qs = clipId ? `?clipId=${encodeURIComponent(clipId)}` : "";
  return apiFetch(`/api/social-posts${qs}`);
}

export async function createSocialPost(input: {
  clipId: string;
  platform: SocialPlatform;
  title?: string;
  caption?: string;
  hashtags?: string[];
  scheduledAt?: string;
  publishNow?: boolean;
}): Promise<{ post: ApiSocialPost; connected: boolean }> {
  return apiFetch("/api/social-posts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function deleteSocialPost(postId: string): Promise<void> {
  await apiFetch(`/api/social-posts/${encodeURIComponent(postId)}`, {
    method: "DELETE",
  });
}

export interface ApiReviewComment {
  id: string;
  authorName: string;
  text: string;
  frame: number;
  timeSec: number;
  resolved: boolean;
  createdAt: string;
}

export async function createOrGetReviewLink(clipId: string): Promise<{
  token: string;
  sharePath: string;
  expiresAt: string;
  commentsCount: number;
  comments: ApiReviewComment[];
}> {
  const data = await apiFetch<{
    reviewLink: {
      token: string;
      sharePath: string;
      expiresAt: string;
      commentsCount: number;
      comments: ApiReviewComment[];
    };
  }>(`/api/reviews/clip/${encodeURIComponent(clipId)}`, { method: "POST" });
  return data.reviewLink;
}

export async function getPublicReview(token: string): Promise<{
  review: {
    token: string;
    allowComments: boolean;
    expiresAt: string;
    comments: ApiReviewComment[];
  };
  clip: {
    title: string;
    durationSec: number;
    fps: number;
    videoUrl: string | null;
    thumbnailUrl: string | null;
    coverUrl: string | null;
  };
}> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/api/reviews/${encodeURIComponent(token)}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || "Review link unavailable.");
  }
  return json;
}

export async function postPublicReviewComment(
  token: string,
  input: { authorName: string; text: string; frame: number }
): Promise<ApiReviewComment> {
  const base = getApiBaseUrl();
  const res = await fetch(`${base}/api/reviews/${encodeURIComponent(token)}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.comment) {
    throw new Error(json?.error?.message || "Could not post comment.");
  }
  return json.comment as ApiReviewComment;
}

export async function resolveReviewComment(
  token: string,
  commentId: string,
  resolved: boolean
): Promise<ApiReviewComment> {
  const data = await apiFetch<{ comment: ApiReviewComment }>(
    `/api/reviews/${encodeURIComponent(token)}/comments/${encodeURIComponent(commentId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ resolved }),
    }
  );
  return data.comment;
}

export interface ApiSocialConnection {
  _id: string;
  platform: SocialPlatform;
  accountId: string;
  accountLabel: string;
  expiresAt?: string;
  connectedAt: string;
}

export async function listSocialConnections(): Promise<{
  connections: ApiSocialConnection[];
  oauthConfigured: {
    instagram_reels: boolean;
    youtube_shorts: boolean;
  };
}> {
  return apiFetch("/api/social-posts/connections");
}

export async function startSocialOAuth(
  platform: SocialPlatform
): Promise<{ authUrl: string; platform: SocialPlatform }> {
  return apiFetch(`/api/social-posts/oauth/${encodeURIComponent(platform)}/start`);
}

export async function disconnectSocialPlatform(
  platform: SocialPlatform
): Promise<void> {
  await apiFetch(`/api/social-posts/connections/${encodeURIComponent(platform)}`, {
    method: "DELETE",
  });
}

/* -------------------------------------------------------------------------- */
/* Notifications & Referral Growth Loop                                       */
/* -------------------------------------------------------------------------- */

export interface ApiNotification {
  _id: string;
  type: "export_ready" | "batch_export_ready" | "client_comment" | "credits_low" | "referral_bonus";
  title: string;
  message: string;
  href?: string;
  read: boolean;
  createdAt: string;
}

export async function listNotifications(): Promise<{
  notifications: ApiNotification[];
  unreadCount: number;
}> {
  return apiFetch("/api/notifications");
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch("/api/notifications/read-all", { method: "POST" });
}

export interface ApiReferralInfo {
  referralCode: string;
  invitePath: string;
  referralCount: number;
  bonusPerReferral: number;
  creditsEarned: number;
  alreadyClaimed: boolean;
}

export async function getReferralInfo(): Promise<ApiReferralInfo> {
  return apiFetch("/api/notifications/referral");
}

export async function applyReferralCode(
  code: string
): Promise<{ applied: boolean; bonusCredits: number; newBalance: number }> {
  return apiFetch("/api/notifications/referral/apply", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

/* -------------------------------------------------------------------------- */
/* Video Background Removal (AI Object / AI Person / Chroma Key)              */
/* -------------------------------------------------------------------------- */

export async function getBgMaskUploadUrl(
  clipId: string,
  payload: { contentType: "video/webm" | "video/mp4"; fileSizeBytes: number }
): Promise<{ key: string; uploadUrl: string; expiresInSec: number; contentType: string }> {
  return apiFetch(`/api/clips/${encodeURIComponent(clipId)}/bg-mask-upload`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function uploadBlobToPresignedUrl(params: {
  url: string;
  blob: Blob;
  contentType: string;
  onProgress?: (pct: number) => void;
}): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", params.url, true);
    xhr.setRequestHeader("Content-Type", params.contentType);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        params.onProgress?.(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new ApiError("MASK_UPLOAD_FAILED", `Mask upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => {
      reject(new ApiError("MASK_UPLOAD_ERROR", "Network error uploading segmentation mask."));
    };
    xhr.send(params.blob);
  });
}

export async function applyClipBackgroundRemoval(
  clipId: string,
  payload: {
    mode: "ai-object" | "ai-person" | "chroma-key";
    replaceType: "blur" | "solid" | "gradient" | "image" | "transparent";
    solidColor: string;
    gradientFrom: string;
    gradientTo: string;
    blurAmount: number;
    backgroundAssetId?: string;
    feather: number;
    keyColor: string;
    similarity: number;
    smoothness: number;
    maskVideoKey?: string;
    maskFps?: number;
  }
): Promise<ApiClip> {
  const data = await apiFetch<{ clip: ApiClip }>(
    `/api/clips/${encodeURIComponent(clipId)}/remove-background`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return data.clip;
}

export async function disableClipBackgroundRemoval(clipId: string): Promise<ApiClip> {
  const data = await apiFetch<{ clip: ApiClip }>(
    `/api/clips/${encodeURIComponent(clipId)}/remove-background`,
    { method: "DELETE" }
  );
  return data.clip;
}

export async function exportTransparentWebm(
  clipId: string,
  payload: {
    mode: "ai-object" | "ai-person" | "chroma-key";
    feather: number;
    keyColor: string;
    similarity: number;
    smoothness: number;
    maskVideoKey?: string;
    maskFps?: number;
  }
): Promise<{ clip: ApiClip; downloadUrl: string; fileName: string }> {
  return apiFetch<{ clip: ApiClip; downloadUrl: string; fileName: string }>(
    `/api/clips/${encodeURIComponent(clipId)}/export-transparent-webm`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}
