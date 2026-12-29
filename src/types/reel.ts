export type ReelStatus = "ready" | "processing" | "exported" | "draft";

export type CaptionStyle = "kinetic" | "bold-pop" | "minimal" | "subtitle";

export interface CaptionSegment {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  highlightWords?: string[];
}

export interface ReelClip {
  id: string;
  projectId: string;
  title: string;
  hookQuote: string;
  whyThisMoment: string;
  thumbnailUrl?: string;
  viralScore: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  aspectRatio: "9:16";
  status: ReelStatus;
  captionStyle: CaptionStyle;
  accentGradient: string;
  tags: string[];
  captions: CaptionSegment[];
  volume: number;
  zoom: number;
}

export interface SourceProject {
  id: string;
  title: string;
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  resolution: string;
  uploadedAt: string;
  status: "idle" | "uploading" | "analyzing" | "ready" | "error";
  progress: number;
  videoObjectUrl?: string;
  thumbnailUrl?: string;
  reelsCount: number;
}
