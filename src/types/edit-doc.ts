export interface FrameRange {
  /** Inclusive start frame (at fps = 30). */
  from: number;
  /** End frame (at fps = 30). */
  to: number;
}

export interface SegmentItem {
  id: string;
  from: number;
  to: number;
}

export interface MarkerItem {
  id: string;
  frame: number;
  label: string;
  color: string;
}

export interface CropKeyframe {
  frame: number;
  /** Normalized horizontal center [0..1] in source frame (0.5 = center). */
  centerX: number;
  /** Normalized vertical center [0..1] in source frame (0.5 = center). */
  centerY: number;
  /** Zoom factor [1..2.2]. */
  zoom?: number;
}

export interface CropConfig {
  mode: "auto-face" | "manual";
  /** EMA smoothing strength [0..0.95]. */
  smoothing: number;
  manualX: number;
  manualY: number;
  manualZoom: number;
  keyframes: CropKeyframe[];
}

export interface WordCue {
  text: string;
  from: number;
  to: number;
}

export type SubtitleStylePreset =
  | "bold-pop"
  | "glow"
  | "paper-label"
  | "gradient"
  | "minimal-serif"
  | "box-highlight";

export interface SubtitleStyleConfig {
  preset: SubtitleStylePreset;
  fontSize: number;
  accentColor: string;
  textColor: string;
  /** Vertical position percentage from top (10 - 90). */
  positionY: number;
  uppercase: boolean;
}

export type EffectType =
  | "punch-zoom"
  | "slow-zoom"
  | "flash-transition"
  | "bw-moment"
  | "keyword-stack"
  | "progress-bar"
  | "text-behind-speaker";

export interface EffectItem {
  id: string;
  type: EffectType;
  from: number;
  to: number;
  params: Record<string, number | string | boolean>;
}

export type ColourPresetId =
  | "natural"
  | "warm"
  | "cool"
  | "mono"
  | "cinematic";

export interface ColourGrading {
  /** 0–100 blend strength toward the active colour preset. */
  strength: number;
  /** 50–150, 100 = neutral */
  brightness: number;
  /** 50–150, 100 = neutral */
  contrast: number;
  /** 0–200, 100 = neutral */
  saturation: number;
  /** -50–50, 0 = neutral */
  temperature: number;
  /** -50–50, 0 = neutral */
  exposure: number;
  preset: ColourPresetId;
}

/**
 * Canonical JSON edit document persisted in Zustand with frame-based timing (fps: 30).
 */
export interface EditDoc {
  clipId: string;
  fps: 30;
  trim: FrameRange;
  /** Ordered non-overlapping kept playback segments. Defaults to `[trim]`. */
  segments?: SegmentItem[];
  /** Named timeline markers at exact frame positions. */
  markers?: MarkerItem[];
  /** Face-tracking keyframes and manual crop override (shared by preview & export). */
  crop?: CropConfig;
  words: WordCue[];
  subtitleStyle: SubtitleStyleConfig;
  effects: EffectItem[];
  colour: ColourGrading;
}
