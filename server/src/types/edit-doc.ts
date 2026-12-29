export interface FrameRange {
  from: number;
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
  words: WordCue[];
  subtitleStyle: SubtitleStyleConfig;
  effects: EffectItem[];
  colour: ColourGrading;
}
