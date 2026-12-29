export interface FrameRange {
  from: number;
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
  centerX: number;
  centerY: number;
  zoom?: number;
}

export interface CropConfig {
  mode: "auto-face" | "manual";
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

export type ColourPresetId = "natural" | "warm" | "cool" | "mono" | "cinematic";

export interface ColourGrading {
  strength: number;
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  exposure: number;
  preset: ColourPresetId;
}

export interface EditDoc {
  clipId: string;
  fps: 30;
  trim: FrameRange;
  segments?: SegmentItem[];
  markers?: MarkerItem[];
  crop?: CropConfig;
  words: WordCue[];
  subtitleStyle: SubtitleStyleConfig;
  effects: EffectItem[];
  colour: ColourGrading;
}
