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

export type SubtitleScriptMode = "original" | "hinglish" | "gujlish";

export interface SubtitleStyleConfig {
  preset: SubtitleStylePreset;
  fontSize: number;
  accentColor: string;
  textColor: string;
  positionY: number;
  uppercase: boolean;
  /** Optional Hinglish/Gujlish display mode */
  scriptMode?: SubtitleScriptMode;
  /** Show dual-line bilingual subtitle underneath primary caption */
  bilingualEnabled?: boolean;
  /** High-impact words highlighted with accent color */
  emphasisWords?: string[];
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

export type AssetKind = "music" | "sfx" | "image" | "video";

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

export type KenBurnsMotion = "none" | "zoom-in" | "zoom-out" | "pan-left" | "pan-right";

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
  kenBurns?: KenBurnsMotion;
  brollLabel?: string;
}

export interface BrandOverlayConfig {
  logoAssetId?: string;
  logoUrl?: string;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  introText?: string;
  outroText?: string;
  primaryColor?: string;
  accentColor?: string;
}

export type LoudnessTargetLufs = -14 | -16 | -23;

export interface AudioMixConfig {
  speechVolume: number;
  targetLufs: LoudnessTargetLufs;
  /** 1-click FFmpeg Podcast Studio Mic chain (highpass + denoise + EQ + compressor). */
  voiceEnhance?: boolean;
}

export interface CoverConfig {
  frame: number;
  headline: string;
  textColor: string;
  accentColor: string;
  positionY: number;
  scrimOpacity: number;
}

export type BgRemovalMode = "ai-object" | "ai-person" | "chroma-key";
export type BgReplaceType = "blur" | "solid" | "gradient" | "image" | "transparent";

export interface BgRemovalConfig {
  enabled: boolean;
  mode: BgRemovalMode;
  replaceType: BgReplaceType;
  solidColor: string;
  gradientFrom: string;
  gradientTo: string;
  blurAmount: number;
  backgroundAssetId?: string;
  backgroundImageUrl?: string;
  feather: number;
  keyColor: string;
  similarity: number;
  smoothness: number;
  maskVideoKey?: string;
  maskFps?: number;
  compositedVideoKey?: string;
  compositedVideoUrl?: string;
  transparentVideoKey?: string;
  transparentVideoUrl?: string;
}

export type ElementKind = "shape" | "graphic" | "photo" | "video" | "text";

export type ElementBlendMode = "normal" | "screen" | "overlay" | "multiply";

export type ElementTextAlign = "left" | "center" | "right";

export interface ElementOverlayItem {
  id: string;
  kind: ElementKind;
  presetId: string;
  name: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  from: number;
  to: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  color?: string;
  accentColor?: string;
  strokeWidth?: number;
  assetId?: string;
  url?: string;
  blendMode?: ElementBlendMode;
  layer?: "behind" | "front";
  label?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  textAlign?: ElementTextAlign;
  letterSpacing?: number;
  lineHeight?: number;
  textShadow?: boolean;
  textBgColor?: string;
}

export interface EditDoc {
  clipId: string;
  fps: 30;
  trim: FrameRange;
  segments?: SegmentItem[];
  markers?: MarkerItem[];
  crop?: CropConfig;
  bgRemoval?: BgRemovalConfig;
  audioTracks?: AudioTrackItem[];
  imageOverlays?: ImageOverlayItem[];
  elements?: ElementOverlayItem[];
  /** Unified global front-to-back stacking order across all overlays. */
  layerOrder?: string[];
  audioMix?: AudioMixConfig;
  cover?: CoverConfig;
  skillOverlay?: string | null;
  /** Optional secondary translated word cues for dual-line bilingual subtitles */
  bilingualWords?: WordCue[];
  /** Optional brand kit watermark & intro/outro overlay */
  brandOverlay?: BrandOverlayConfig;
  words: WordCue[];
  subtitleStyle: SubtitleStyleConfig;
  effects: EffectItem[];
  colour: ColourGrading;
}
