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
  | "box-highlight"
  | "karaoke-bar"
  | "underline-snap"
  | "outline-stroke"
  | "neon-pill"
  | "typewriter-mono"
  | "split-shadow"
  | "glass-card"
  | "magazine-italic"
  | "comic-burst"
  | "news-ticker"
  | "double-line"
  | "cinema-yellow"
  | "retro-vhs"
  | "pulse-dot";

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
  | "text-behind-speaker"
  | "shake-impact"
  | "zoom-out-reveal"
  | "handheld-drift"
  | "whip-pan-left"
  | "whip-pan-right"
  | "dip-to-black"
  | "dip-to-white"
  | "iris-reveal"
  | "slide-up-reveal"
  | "blur-focus-pull"
  | "vignette-pulse"
  | "warm-flare"
  | "rgb-split"
  | "scanlines"
  | "film-grain"
  | "letterbox-bars"
  | "frame-border"
  | "lower-third-tag"
  | "rec-badge"
  | "chapter-banner"
  | "duotone-wash"
  | "freeze-tint"
  | "spotlight-focus";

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
  | "cinematic"
  | "teal-orange"
  | "golden-hour"
  | "arctic-blue"
  | "noir-contrast"
  | "vintage-fade"
  | "cyber-neon"
  | "pastel-soft"
  | "emerald-mood"
  | "sunset-coral"
  | "sepia-classic"
  | "punch-vivid";

export interface ColourGrading {
  strength: number;
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  exposure: number;
  preset: ColourPresetId;
}

export type AssetKind = "music" | "sfx" | "image";

export interface AudioTrackItem {
  id: string;
  assetId: string;
  kind: "music" | "sfx";
  name: string;
  url?: string;
  from: number;
  to: number;
  volume: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  autoDuck: boolean;
  duckLevel: number;
}

export interface ImageOverlayItem {
  id: string;
  assetId: string;
  name: string;
  url?: string;
  from: number;
  to: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  fadeInFrames: number;
  fadeOutFrames: number;
}

export type LoudnessTargetLufs = -14 | -16 | -23;

export interface AudioMixConfig {
  speechVolume: number;
  targetLufs: LoudnessTargetLufs;
}

export interface CoverConfig {
  frame: number;
  headline: string;
  textColor: string;
  accentColor: string;
  positionY: number;
  scrimOpacity: number;
}

export interface EditDoc {
  clipId: string;
  fps: 30;
  trim: FrameRange;
  segments?: SegmentItem[];
  markers?: MarkerItem[];
  crop?: CropConfig;
  audioTracks?: AudioTrackItem[];
  imageOverlays?: ImageOverlayItem[];
  audioMix?: AudioMixConfig;
  cover?: CoverConfig;
  words: WordCue[];
  subtitleStyle: SubtitleStyleConfig;
  effects: EffectItem[];
  colour: ColourGrading;
}
