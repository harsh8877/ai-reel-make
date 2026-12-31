import type { EditDoc } from "./edit-doc";

export type ProjectStatus =
  | "awaiting_upload"
  | "processing"
  | "ready"
  | "failed";

export type JobStatus =
  | "pending"
  | "queued"
  | "processing"
  | "completed"
  | "failed";

export type JobStep =
  | "uploading"
  | "transcribing"
  | "finding_moments"
  | "creating_reels"
  | "bundling"
  | "rendering"
  | "export_upload"
  | "done";

export type ClipStatus = "draft" | "ready" | "exported";

export interface ApiJob {
  _id: string;
  userId: string;
  projectId: string;
  clipId?: string;
  type: "ingest_and_generate" | "export_clip";
  status: JobStatus;
  step: JobStep;
  progress: number;
  message: string;
  errorMessage?: string;
  outputKey?: string;
  expiresAt?: string;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiProject {
  _id: string;
  userId: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  durationSec?: number;
  resolution?: string;
  r2Key: string;
  status: ProjectStatus;
  errorMessage?: string;
  reelsCount?: number;
  latestJob?: ApiJob | null;
  createdAt: string;
  updatedAt: string;
}

export interface HookAnalysis {
  totalScore: number;
  hookStrength: number;
  pacing: number;
  clarity: number;
  fillerDensity: number;
  verdict: string;
  summary: string;
  suggestedHooks: string[];
  source: "llm" | "heuristic";
  analyzedAt: string;
}

export interface ApiClip {
  _id: string;
  userId: string;
  projectId: string;
  title: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  whyThisMoment: string;
  caption?: string;
  hashtags?: string[];
  viralScore: number;
  hookAnalysis?: HookAnalysis | null;
  status: ClipStatus;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  coverUrl?: string | null;
  filmstripUrls?: string[];
  editDoc: EditDoc;
  createdAt: string;
  updatedAt: string;
}
