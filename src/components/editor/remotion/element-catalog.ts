import type { ElementBlendMode, ElementKind, ElementTextAlign } from "@/types/edit-doc";

export interface ElementFontOption {
  id: string;
  label: string;
  cssFamily: string;
  category: "Sans" | "Display" | "Serif" | "Indic" | "Mono";
  /** Optional Google Fonts family spec for headless Remotion MP4 export */
  googleFontSpec?: string;
}

export const ELEMENT_FONT_FAMILIES: ElementFontOption[] = [
  { id: "space-grotesk", label: "Space Grotesk", cssFamily: "var(--font-space-grotesk), 'Space Grotesk', sans-serif", category: "Sans", googleFontSpec: "Space+Grotesk:wght@400;500;600;700" },
  { id: "inter", label: "Inter", cssFamily: "var(--font-inter), 'Inter', sans-serif", category: "Sans", googleFontSpec: "Inter:wght@400;500;600;700;800;900" },
  { id: "poppins", label: "Poppins", cssFamily: "var(--font-poppins), 'Poppins', sans-serif", category: "Sans", googleFontSpec: "Poppins:wght@400;500;600;700;800" },
  { id: "montserrat", label: "Montserrat", cssFamily: "var(--font-montserrat), 'Montserrat', sans-serif", category: "Sans", googleFontSpec: "Montserrat:wght@400;500;600;700;800;900" },
  { id: "bebas-neue", label: "Bebas Neue", cssFamily: "var(--font-bebas-neue), 'Bebas Neue', sans-serif", category: "Display", googleFontSpec: "Bebas+Neue" },
  { id: "oswald", label: "Oswald", cssFamily: "var(--font-oswald), 'Oswald', sans-serif", category: "Display", googleFontSpec: "Oswald:wght@400;500;600;700" },
  { id: "playfair-display", label: "Playfair Display", cssFamily: "var(--font-playfair-display), 'Playfair Display', Georgia, serif", category: "Serif", googleFontSpec: "Playfair+Display:wght@400;500;600;700;800" },
  { id: "instrument-serif", label: "Instrument Serif", cssFamily: "var(--font-instrument-serif), 'Instrument Serif', Georgia, serif", category: "Serif", googleFontSpec: "Instrument+Serif:ital@0;1" },
  { id: "georgia", label: "Georgia", cssFamily: "Georgia, 'Times New Roman', serif", category: "Serif" },
  { id: "noto-gujarati", label: "Noto Sans Gujarati", cssFamily: "var(--font-noto-sans-gujarati), 'Noto Sans Gujarati', sans-serif", category: "Indic", googleFontSpec: "Noto+Sans+Gujarati:wght@400;600;700;800" },
  { id: "noto-devanagari", label: "Noto Sans Hindi", cssFamily: "var(--font-noto-sans-devanagari), 'Noto Sans Devanagari', sans-serif", category: "Indic", googleFontSpec: "Noto+Sans+Devanagari:wght@400;600;700;800" },
  { id: "mono", label: "Monospace", cssFamily: "ui-monospace, 'SFMono-Regular', Menlo, monospace", category: "Mono" },
];

export function getElementFontCss(fontId?: string): string {
  if (!fontId) return "var(--font-space-grotesk), 'Space Grotesk', sans-serif";
  const match = ELEMENT_FONT_FAMILIES.find((f) => f.id === fontId);
  return match?.cssFamily ?? fontId;
}

export function buildGoogleFontsHref(fontIds: Array<string | undefined>): string | null {
  const specs = Array.from(
    new Set(
      fontIds
        .map((id) => ELEMENT_FONT_FAMILIES.find((f) => f.id === id)?.googleFontSpec)
        .filter((s): s is string => Boolean(s))
    )
  );
  if (specs.length === 0) return null;
  return `https://fonts.googleapis.com/css2?${specs.map((s) => `family=${s}`).join("&")}&display=swap`;
}

export interface ElementPreset {
  id: string;
  kind: ElementKind;
  name: string;
  keywords: string[];
  defaultColor: string;
  defaultAccentColor: string;
  defaultScale: number;
  defaultOpacity: number;
  defaultBlendMode?: ElementBlendMode;
  defaultLabel?: string;
  supportsLabel?: boolean;
  defaultStrokeWidth?: number;
  defaultFontFamily?: string;
  defaultFontSize?: number;
  defaultFontWeight?: number;
  defaultTextAlign?: ElementTextAlign;
  defaultLetterSpacing?: number;
  defaultLineHeight?: number;
  defaultTextShadow?: boolean;
  defaultTextBgColor?: string;
}

export const TEXT_PRESETS: ElementPreset[] = [
  { id: "text-heading", kind: "text", name: "Bold Heading", keywords: ["title", "headline", "text", "big"], defaultColor: "#FFFFFF", defaultAccentColor: "#FF7A45", defaultScale: 0.82, defaultOpacity: 1, defaultLabel: "YOUR HEADING", supportsLabel: true, defaultFontFamily: "bebas-neue", defaultFontSize: 108, defaultFontWeight: 700, defaultTextAlign: "center", defaultLetterSpacing: 2, defaultLineHeight: 1.02, defaultTextShadow: true },
  { id: "text-subheading", kind: "text", name: "Clean Subheading", keywords: ["subtitle", "caption", "text", "modern"], defaultColor: "#F4F4F6", defaultAccentColor: "#0B0B0F", defaultScale: 0.78, defaultOpacity: 1, defaultLabel: "Add a crisp subheading", supportsLabel: true, defaultFontFamily: "poppins", defaultFontSize: 58, defaultFontWeight: 600, defaultTextAlign: "center", defaultLetterSpacing: 0, defaultLineHeight: 1.2, defaultTextShadow: true },
  { id: "text-hook-pill", kind: "text", name: "Hook Highlight", keywords: ["pill", "box", "hook", "viral"], defaultColor: "#FFFFFF", defaultAccentColor: "#0B0B0F", defaultScale: 0.76, defaultOpacity: 1, defaultLabel: "WAIT FOR THIS", supportsLabel: true, defaultFontFamily: "montserrat", defaultFontSize: 60, defaultFontWeight: 800, defaultTextAlign: "center", defaultLetterSpacing: 1, defaultLineHeight: 1.15, defaultTextShadow: false, defaultTextBgColor: "#FF3D77" },
  { id: "text-serif-title", kind: "text", name: "Editorial Serif", keywords: ["luxury", "aesthetic", "serif", "minimal"], defaultColor: "#FFFFFF", defaultAccentColor: "#FBBF24", defaultScale: 0.82, defaultOpacity: 1, defaultLabel: "Timeless Story", supportsLabel: true, defaultFontFamily: "playfair-display", defaultFontSize: 82, defaultFontWeight: 700, defaultTextAlign: "center", defaultLetterSpacing: 0, defaultLineHeight: 1.1, defaultTextShadow: true },
  { id: "text-oswald-impact", kind: "text", name: "Impact Banner", keywords: ["reel", "punch", "tall", "condensed"], defaultColor: "#FDE047", defaultAccentColor: "#0B0B0F", defaultScale: 0.84, defaultOpacity: 1, defaultLabel: "TOP 3 TIPS", supportsLabel: true, defaultFontFamily: "oswald", defaultFontSize: 96, defaultFontWeight: 700, defaultTextAlign: "center", defaultLetterSpacing: 1, defaultLineHeight: 1.05, defaultTextShadow: true },
  { id: "text-gujarati", kind: "text", name: "Gujarati Title", keywords: ["gujarati", "guj", "indic", "text"], defaultColor: "#FFFFFF", defaultAccentColor: "#FF7A45", defaultScale: 0.82, defaultOpacity: 1, defaultLabel: "તમારું ટાઈટલ", supportsLabel: true, defaultFontFamily: "noto-gujarati", defaultFontSize: 70, defaultFontWeight: 700, defaultTextAlign: "center", defaultLetterSpacing: 0, defaultLineHeight: 1.25, defaultTextShadow: true },
  { id: "text-hindi", kind: "text", name: "Hindi Title", keywords: ["hindi", "devanagari", "indic", "text"], defaultColor: "#FFFFFF", defaultAccentColor: "#FF7A45", defaultScale: 0.82, defaultOpacity: 1, defaultLabel: "आपका टाइटल", supportsLabel: true, defaultFontFamily: "noto-devanagari", defaultFontSize: 70, defaultFontWeight: 700, defaultTextAlign: "center", defaultLetterSpacing: 0, defaultLineHeight: 1.25, defaultTextShadow: true },
  { id: "text-mono-tag", kind: "text", name: "Mono Tag", keywords: ["code", "tag", "timestamp", "minimal"], defaultColor: "#34D399", defaultAccentColor: "#052E16", defaultScale: 0.62, defaultOpacity: 1, defaultLabel: "// TIP 01", supportsLabel: true, defaultFontFamily: "mono", defaultFontSize: 48, defaultFontWeight: 700, defaultTextAlign: "center", defaultLetterSpacing: 2, defaultLineHeight: 1.2, defaultTextShadow: false, defaultTextBgColor: "#09090F" },
  { id: "text-body", kind: "text", name: "Body Text", keywords: ["paragraph", "note", "desc", "text"], defaultColor: "#F4F4F6", defaultAccentColor: "#0B0B0F", defaultScale: 0.78, defaultOpacity: 0.96, defaultLabel: "Write your message here", supportsLabel: true, defaultFontFamily: "inter", defaultFontSize: 46, defaultFontWeight: 500, defaultTextAlign: "center", defaultLetterSpacing: 0, defaultLineHeight: 1.32, defaultTextShadow: true },
];

export const SHAPE_PRESETS: ElementPreset[] = [
  { id: "shape-square", kind: "shape", name: "Square", keywords: ["box", "rect", "block"], defaultColor: "#FF7A45", defaultAccentColor: "#FFFFFF", defaultScale: 0.28, defaultOpacity: 0.92, defaultStrokeWidth: 0 },
  { id: "shape-rounded-square", kind: "shape", name: "Rounded Card", keywords: ["card", "box", "rect", "panel"], defaultColor: "#1E1E2E", defaultAccentColor: "#FF7A45", defaultScale: 0.52, defaultOpacity: 0.88, defaultStrokeWidth: 4 },
  { id: "shape-circle", kind: "shape", name: "Circle", keywords: ["dot", "round", "ring"], defaultColor: "#FF3D77", defaultAccentColor: "#FFFFFF", defaultScale: 0.26, defaultOpacity: 0.92, defaultStrokeWidth: 0 },
  { id: "shape-pill", kind: "shape", name: "Pill Badge", keywords: ["capsule", "tag", "button", "label"], defaultColor: "#FF7A45", defaultAccentColor: "#FFFFFF", defaultScale: 0.48, defaultOpacity: 0.96, defaultLabel: "WATCH NOW", supportsLabel: true, defaultStrokeWidth: 0 },
  { id: "shape-triangle", kind: "shape", name: "Triangle", keywords: ["pyramid", "play", "delta"], defaultColor: "#FBBF24", defaultAccentColor: "#FFFFFF", defaultScale: 0.28, defaultOpacity: 0.92, defaultStrokeWidth: 0 },
  { id: "shape-diamond", kind: "shape", name: "Diamond", keywords: ["rhombus", "gem"], defaultColor: "#38BDF8", defaultAccentColor: "#FFFFFF", defaultScale: 0.26, defaultOpacity: 0.92, defaultStrokeWidth: 0 },
  { id: "shape-pentagon", kind: "shape", name: "Pentagon", keywords: ["polygon", "geo"], defaultColor: "#A78BFA", defaultAccentColor: "#FFFFFF", defaultScale: 0.28, defaultOpacity: 0.92, defaultStrokeWidth: 0 },
  { id: "shape-hexagon", kind: "shape", name: "Hexagon", keywords: ["polygon", "honeycomb"], defaultColor: "#2DD4BF", defaultAccentColor: "#FFFFFF", defaultScale: 0.28, defaultOpacity: 0.92, defaultStrokeWidth: 0 },
  { id: "shape-star", kind: "shape", name: "Star", keywords: ["rating", "spark", "favorite"], defaultColor: "#FBBF24", defaultAccentColor: "#FFFFFF", defaultScale: 0.28, defaultOpacity: 0.96, defaultStrokeWidth: 0 },
  { id: "shape-heart", kind: "shape", name: "Heart", keywords: ["love", "like"], defaultColor: "#FB7185", defaultAccentColor: "#FFFFFF", defaultScale: 0.26, defaultOpacity: 0.95, defaultStrokeWidth: 0 },
  { id: "shape-arrow-right", kind: "shape", name: "Arrow Right", keywords: ["pointer", "next", "direction"], defaultColor: "#FF7A45", defaultAccentColor: "#FFFFFF", defaultScale: 0.34, defaultOpacity: 0.95, defaultStrokeWidth: 0 },
  { id: "shape-arrow-left", kind: "shape", name: "Arrow Left", keywords: ["pointer", "back", "direction"], defaultColor: "#38BDF8", defaultAccentColor: "#FFFFFF", defaultScale: 0.34, defaultOpacity: 0.95, defaultStrokeWidth: 0 },
  { id: "shape-speech-bubble", kind: "shape", name: "Speech Bubble", keywords: ["chat", "quote", "comment", "dialog"], defaultColor: "#FFFFFF", defaultAccentColor: "#0F172A", defaultScale: 0.44, defaultOpacity: 0.96, defaultLabel: "TIP!", supportsLabel: true, defaultStrokeWidth: 0 },
  { id: "shape-line", kind: "shape", name: "Divider Line", keywords: ["bar", "underline", "rule"], defaultColor: "#FF7A45", defaultAccentColor: "#FF3D77", defaultScale: 0.65, defaultOpacity: 0.95, defaultStrokeWidth: 6 },
  { id: "shape-frame", kind: "shape", name: "Highlight Frame", keywords: ["border", "outline", "box", "focus"], defaultColor: "#FF7A45", defaultAccentColor: "#FF3D77", defaultScale: 0.78, defaultOpacity: 0.95, defaultStrokeWidth: 8 },
  { id: "shape-ribbon", kind: "shape", name: "Ribbon Banner", keywords: ["banner", "header", "strip"], defaultColor: "#FF3D77", defaultAccentColor: "#FFFFFF", defaultScale: 0.62, defaultOpacity: 0.96, defaultLabel: "MUST TRY", supportsLabel: true, defaultStrokeWidth: 0 },
];

export const GRAPHIC_PRESETS: ElementPreset[] = [
  { id: "gfx-verified", kind: "graphic", name: "Verified Badge", keywords: ["check", "blue", "trust", "tick"], defaultColor: "#38BDF8", defaultAccentColor: "#FFFFFF", defaultScale: 0.2, defaultOpacity: 1 },
  { id: "gfx-sparkles", kind: "graphic", name: "Sparkles", keywords: ["magic", "shine", "stars", "glow"], defaultColor: "#FBBF24", defaultAccentColor: "#FFF7ED", defaultScale: 0.24, defaultOpacity: 1 },
  { id: "gfx-fire", kind: "graphic", name: "Fire Flame", keywords: ["hot", "viral", "lit", "trending"], defaultColor: "#FF7A45", defaultAccentColor: "#FDE047", defaultScale: 0.22, defaultOpacity: 1 },
  { id: "gfx-crown", kind: "graphic", name: "Crown", keywords: ["king", "queen", "pro", "vip", "best"], defaultColor: "#FBBF24", defaultAccentColor: "#FF7A45", defaultScale: 0.24, defaultOpacity: 1 },
  { id: "gfx-bolt", kind: "graphic", name: "Lightning Bolt", keywords: ["flash", "power", "fast", "energy"], defaultColor: "#FDE047", defaultAccentColor: "#F97316", defaultScale: 0.2, defaultOpacity: 1 },
  { id: "gfx-starburst", kind: "graphic", name: "Starburst Tag", keywords: ["promo", "wow", "sticker", "burst"], defaultColor: "#FF3D77", defaultAccentColor: "#FFFFFF", defaultScale: 0.28, defaultOpacity: 1, defaultLabel: "HOT", supportsLabel: true },
  { id: "gfx-like", kind: "graphic", name: "Like Sticker", keywords: ["heart", "love", "instagram", "reel"], defaultColor: "#FB7185", defaultAccentColor: "#FFFFFF", defaultScale: 0.22, defaultOpacity: 1 },
  { id: "gfx-follow", kind: "graphic", name: "Follow Pill", keywords: ["subscribe", "cta", "button", "plus"], defaultColor: "#FF3D77", defaultAccentColor: "#FFFFFF", defaultScale: 0.44, defaultOpacity: 1, defaultLabel: "+ FOLLOW", supportsLabel: true },
  { id: "gfx-new-badge", kind: "graphic", name: "NEW Badge", keywords: ["fresh", "latest", "launch", "tag"], defaultColor: "#22C55E", defaultAccentColor: "#FFFFFF", defaultScale: 0.28, defaultOpacity: 1, defaultLabel: "NEW", supportsLabel: true },
  { id: "gfx-sale-tag", kind: "graphic", name: "SALE Tag", keywords: ["discount", "offer", "price", "shop"], defaultColor: "#EF4444", defaultAccentColor: "#FFFFFF", defaultScale: 0.3, defaultOpacity: 1, defaultLabel: "50% OFF", supportsLabel: true },
  { id: "gfx-check", kind: "graphic", name: "Check Circle", keywords: ["done", "yes", "correct", "tick"], defaultColor: "#34D399", defaultAccentColor: "#052E16", defaultScale: 0.2, defaultOpacity: 1 },
  { id: "gfx-warning", kind: "graphic", name: "Warning Alert", keywords: ["caution", "stop", "mistake", "important"], defaultColor: "#FBBF24", defaultAccentColor: "#111827", defaultScale: 0.22, defaultOpacity: 1 },
  { id: "gfx-pin", kind: "graphic", name: "Location Pin", keywords: ["map", "place", "travel", "spot"], defaultColor: "#FB7185", defaultAccentColor: "#FFFFFF", defaultScale: 0.2, defaultOpacity: 1 },
  { id: "gfx-trend", kind: "graphic", name: "Trend Up", keywords: ["growth", "stats", "chart", "profit"], defaultColor: "#34D399", defaultAccentColor: "#064E3B", defaultScale: 0.26, defaultOpacity: 1 },
  { id: "gfx-curved-arrow", kind: "graphic", name: "Curved Arrow", keywords: ["hand", "point", "draw", "doodle"], defaultColor: "#FDE047", defaultAccentColor: "#FFFFFF", defaultScale: 0.3, defaultOpacity: 1 },
  { id: "gfx-quotes", kind: "graphic", name: "Quote Marks", keywords: ["testimonial", "speech", "review", "text"], defaultColor: "#FF7A45", defaultAccentColor: "#FFFFFF", defaultScale: 0.24, defaultOpacity: 0.92 },
];

export const PHOTO_PRESETS: ElementPreset[] = [
  { id: "photo-sunset", kind: "photo", name: "Sunset Glow", keywords: ["warm", "orange", "backdrop", "gradient"], defaultColor: "#FF7A45", defaultAccentColor: "#7C3AED", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-neon", kind: "photo", name: "Neon Cyber", keywords: ["pink", "blue", "glow", "tech"], defaultColor: "#EC4899", defaultAccentColor: "#06B6D4", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-studio-dark", kind: "photo", name: "Studio Dark", keywords: ["minimal", "black", "luxury", "matte"], defaultColor: "#18181B", defaultAccentColor: "#3F3F46", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-ocean", kind: "photo", name: "Ocean Mist", keywords: ["blue", "calm", "water", "sky"], defaultColor: "#0EA5E9", defaultAccentColor: "#1E3A8A", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-editorial", kind: "photo", name: "Warm Editorial", keywords: ["beige", "cream", "aesthetic", "fashion"], defaultColor: "#E7D5C0", defaultAccentColor: "#B08968", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-aurora", kind: "photo", name: "Pastel Aurora", keywords: ["mint", "purple", "dreamy", "soft"], defaultColor: "#A78BFA", defaultAccentColor: "#34D399", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-golden", kind: "photo", name: "Golden Hour", keywords: ["gold", "sun", "amber", "warm"], defaultColor: "#F59E0B", defaultAccentColor: "#78350F", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-forest", kind: "photo", name: "Forest Calm", keywords: ["green", "nature", "organic", "clean"], defaultColor: "#10B981", defaultAccentColor: "#064E3B", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-midnight", kind: "photo", name: "Midnight Slate", keywords: ["dark", "navy", "corporate", "business"], defaultColor: "#0F172A", defaultAccentColor: "#334155", defaultScale: 0.85, defaultOpacity: 0.95 },
  { id: "photo-coral", kind: "photo", name: "Coral Mesh", keywords: ["peach", "soft", "beauty", "lifestyle"], defaultColor: "#FB7185", defaultAccentColor: "#FDBA74", defaultScale: 0.85, defaultOpacity: 0.95 },
];

export const VIDEO_PRESETS: ElementPreset[] = [
  { id: "vid-golden-dust", kind: "video", name: "Golden Dust", keywords: ["particles", "gold", "floating", "sparkle"], defaultColor: "#FDE047", defaultAccentColor: "#F97316", defaultScale: 1, defaultOpacity: 0.85, defaultBlendMode: "screen" },
  { id: "vid-light-leak", kind: "video", name: "Warm Light Leak", keywords: ["flare", "cinema", "film", "glow"], defaultColor: "#FF7A45", defaultAccentColor: "#FF3D77", defaultScale: 1, defaultOpacity: 0.72, defaultBlendMode: "screen" },
  { id: "vid-bokeh", kind: "video", name: "Bokeh Orbs", keywords: ["blur", "lights", "dreamy", "circle"], defaultColor: "#FDE047", defaultAccentColor: "#38BDF8", defaultScale: 1, defaultOpacity: 0.7, defaultBlendMode: "screen" },
  { id: "vid-snow", kind: "video", name: "Falling Snow", keywords: ["winter", "flakes", "white", "weather"], defaultColor: "#FFFFFF", defaultAccentColor: "#BAE6FD", defaultScale: 1, defaultOpacity: 0.78, defaultBlendMode: "screen" },
  { id: "vid-confetti", kind: "video", name: "Confetti Burst", keywords: ["party", "celebrate", "win", "fun"], defaultColor: "#FF3D77", defaultAccentColor: "#FBBF24", defaultScale: 1, defaultOpacity: 0.92, defaultBlendMode: "normal" },
  { id: "vid-speed-lines", kind: "video", name: "Speed Lines", keywords: ["anime", "action", "fast", "zoom"], defaultColor: "#FFFFFF", defaultAccentColor: "#38BDF8", defaultScale: 1, defaultOpacity: 0.55, defaultBlendMode: "screen" },
  { id: "vid-neon-grid", kind: "video", name: "Neon Grid", keywords: ["retro", "synthwave", "tech", "3d"], defaultColor: "#22D3EE", defaultAccentColor: "#EC4899", defaultScale: 1, defaultOpacity: 0.65, defaultBlendMode: "screen" },
  { id: "vid-aura-wave", kind: "video", name: "Aura Wave", keywords: ["gradient", "motion", "smooth", "bg"], defaultColor: "#8B5CF6", defaultAccentColor: "#FF3D77", defaultScale: 1, defaultOpacity: 0.55, defaultBlendMode: "normal" },
  { id: "vid-lens-flare", kind: "video", name: "Lens Flare Sweep", keywords: ["shine", "light", "transition", "beam"], defaultColor: "#FFFFFF", defaultAccentColor: "#38BDF8", defaultScale: 1, defaultOpacity: 0.65, defaultBlendMode: "screen" },
  { id: "vid-embers", kind: "video", name: "Fire Embers", keywords: ["sparks", "hot", "rising", "flame"], defaultColor: "#F97316", defaultAccentColor: "#FDE047", defaultScale: 1, defaultOpacity: 0.85, defaultBlendMode: "screen" },
  { id: "vid-film-grain", kind: "video", name: "Cinema Film Grain", keywords: ["vintage", "noise", "retro", "analog"], defaultColor: "#FFFFFF", defaultAccentColor: "#000000", defaultScale: 1, defaultOpacity: 0.28, defaultBlendMode: "overlay" },
  { id: "vid-scanlines", kind: "video", name: "VHS Scanlines", keywords: ["glitch", "tv", "retro", "crt"], defaultColor: "#22D3EE", defaultAccentColor: "#000000", defaultScale: 1, defaultOpacity: 0.32, defaultBlendMode: "overlay" },
];

export const ALL_ELEMENT_PRESETS: ElementPreset[] = [
  ...TEXT_PRESETS,
  ...SHAPE_PRESETS,
  ...GRAPHIC_PRESETS,
  ...PHOTO_PRESETS,
  ...VIDEO_PRESETS,
];

export function getElementPreset(presetId: string): ElementPreset | undefined {
  return ALL_ELEMENT_PRESETS.find((p) => p.id === presetId);
}
