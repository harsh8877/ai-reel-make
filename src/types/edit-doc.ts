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
  /** Vertical position percentage from top (10 - 90). */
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

export type AssetKind = "music" | "sfx" | "image" | "video";

export interface AudioTrackItem {
  id: string;
  assetId: string;
  kind: "music" | "sfx";
  name: string;
  url?: string;
  from: number;
  to: number;
  /** 0..1.5 (1 = 100%) */
  volume: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  /** Automatically lowers volume while speech word timestamps are active. */
  autoDuck: boolean;
  /** Multiplier applied while ducked [0.05..0.8]. */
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
  /** Frame index (at fps = 30) chosen from the clip for the cover thumbnail. */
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
  /** R2/Supabase key of cached grayscale alpha mask WebM */
  maskVideoKey?: string;
  maskFps?: number;
  /** R2/Supabase key of FFmpeg-composited H.264 MP4 */
  compositedVideoKey?: string;
  /** Freshly signed URL attached by server asset-signer (used by preview & export) */
  compositedVideoUrl?: string;
  /** R2/Supabase key of true transparent WebM (VP9 yuva420p alpha) */
  transparentVideoKey?: string;
  /** Freshly signed download URL for transparent WebM */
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
  /** Normalized canvas position (0..1) */
  x: number;
  y: number;
  /** Width relative to frame width (0.05..1.5) */
  scale: number;
  /** Degrees (-180..180) */
  rotation: number;
  opacity: number;
  from: number;
  to: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  color?: string;
  accentColor?: string;
  strokeWidth?: number;
  /** Optional uploaded photo asset ID & signed URL */
  assetId?: string;
  url?: string;
  blendMode?: ElementBlendMode;
  /** Layer order relative to image overlays & B-roll ("behind" < image < "front" < subtitles). */
  layer?: "behind" | "front";
  label?: string;
  /** Font family ID for text elements and shape/badge labels */
  fontFamily?: string;
  /** Base font size in 1080×1920 composition px (for `text` elements) */
  fontSize?: number;
  /** CSS font weight (400..900) */
  fontWeight?: number;
  textAlign?: ElementTextAlign;
  letterSpacing?: number;
  lineHeight?: number;
  textShadow?: boolean;
  /** Optional background box/pill color behind text */
  textBgColor?: string;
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
  /** Non-destructive clip video background removal & replacement config. */
  bgRemoval?: BgRemovalConfig;
  /** Uploaded music & SFX tracks placed on the timeline. */
  audioTracks?: AudioTrackItem[];
  /** Uploaded image overlays placed on the timeline. */
  imageOverlays?: ImageOverlayItem[];
  /** Canva-style Elements (shapes, graphics, photo backdrops, animated video overlays). */
  elements?: ElementOverlayItem[];
  /** Unified global front-to-back stacking order across all overlays (`#1 Top -> #N Back`). */
  layerOrder?: string[];
  /** Master speech gain and export EBU R128 loudness preset (-14 / -16 / -23 LUFS). */
  audioMix?: AudioMixConfig;
  /** Selected cover frame and optional overlay headline styling. */
  cover?: CoverConfig;
  /** Optional active ReelCraft Skill artwork overlay rendered in preview & export. */
  skillOverlay?: string | null;
  /** Optional secondary translated word cues for dual-line bilingual subtitles. */
  bilingualWords?: WordCue[];
  /** Optional Brand Kit watermark logo & intro/outro overlay. */
  brandOverlay?: BrandOverlayConfig;
  words: WordCue[];
  subtitleStyle: SubtitleStyleConfig;
  effects: EffectItem[];
  colour: ColourGrading;
}
