export interface FrameRange {
  /** Inclusive start frame (at fps = 30). */
  from: number;
  /** End frame (at fps = 30). */
  to: number;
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
  | "progress-bar";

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
  words: WordCue[];
  subtitleStyle: SubtitleStyleConfig;
  effects: EffectItem[];
  colour: ColourGrading;
}
