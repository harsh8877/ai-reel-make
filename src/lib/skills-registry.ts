import type { ColourPresetId, EffectType } from "@/types/edit-doc";

export type SkillCategory = "All" | "Artistic" | "Motion" | "Retro" | "Typography" | "Cinematic";

export interface SkillDefinition {
  id: string;
  label: string;
  category: Exclude<SkillCategory, "All">;
  description: string;
  featured: boolean;
  /** Mapped real ReelCraft editor ingredients */
  effects: EffectType[];
  colourPreset: ColourPresetId;
  chatCommand: string;
}

/**
 * Canonical catalog of 12 ReelCraft visual editing skills.
 * Each skill maps directly to real EditDoc effects, colour grades, and AI chat commands.
 */
export const SKILLS_REGISTRY: SkillDefinition[] = [
  {
    id: "dusk-garden",
    label: "Dusk Garden",
    category: "Artistic",
    description: "Floating warm floral blooms drifting softly behind the speaker with golden depth.",
    featured: true,
    effects: ["warm-flare", "slow-zoom"],
    colourPreset: "golden-hour",
    chatCommand: "Apply golden hour colour, add warm flare and slow zoom",
  },
  {
    id: "film-slip",
    label: "Film Slip",
    category: "Retro",
    description: "Crisp monochrome celluloid look with vertical projector scratches and subtle grain.",
    featured: true,
    effects: ["bw-moment", "film-grain"],
    colourPreset: "noir-contrast",
    chatCommand: "Make it black and white noir with film grain",
  },
  {
    id: "liquid-melt",
    label: "Liquid Melt",
    category: "Artistic",
    description: "Vibrant coral-magenta organic waves framing the subject for bold creator hooks.",
    featured: true,
    effects: ["duotone-wash", "punch-zoom"],
    colourPreset: "cyber-neon",
    chatCommand: "Add duotone wash and punch zoom with cyber neon colour",
  },
  {
    id: "gold-portrait",
    label: "Gold Portrait",
    category: "Cinematic",
    description: "Ornate golden arch frame set over deep emerald tapestry for luxury storytelling.",
    featured: true,
    effects: ["frame-border", "slow-zoom"],
    colourPreset: "emerald-mood",
    chatCommand: "Set emerald mood colour and add frame border with slow zoom",
  },
  {
    id: "royal-mandala",
    label: "Royal Mandala",
    category: "Artistic",
    description: "Geometric golden mandala halo radiating behind the speaker on dark forest green.",
    featured: false,
    effects: ["spotlight-focus", "slow-zoom"],
    colourPreset: "emerald-mood",
    chatCommand: "Set emerald mood colour with spotlight focus",
  },
  {
    id: "warm-studio",
    label: "Warm Studio",
    category: "Cinematic",
    description: "Inviting amber skin-tone warmth with gentle lens breathing for talking-head clips.",
    featured: false,
    effects: ["slow-zoom", "warm-flare"],
    colourPreset: "warm",
    chatCommand: "Give it a warm studio look with slow zoom",
  },
  {
    id: "marker-note",
    label: "Marker Note",
    category: "Typography",
    description: "Hand-drawn creator aside with a bright yellow underline and curved pointing arrow.",
    featured: false,
    effects: ["lower-third-tag", "punch-zoom"],
    colourPreset: "natural",
    chatCommand: "Add lower third tag and punch zoom on the hook",
  },
  {
    id: "solar-invert",
    label: "Solar Invert",
    category: "Artistic",
    description: "High-impact inverted cyan negative burst perfect for shocking reveals or beats.",
    featured: false,
    effects: ["rgb-split", "freeze-tint"],
    colourPreset: "arctic-blue",
    chatCommand: "Add freeze tint and RGB split transition",
  },
  {
    id: "punch-breathe",
    label: "Punch & Breathe",
    category: "Motion",
    description: "Dynamic punch-in zoom timed to emphasis words paired with soft pulsing vignette.",
    featured: false,
    effects: ["punch-zoom", "vignette-pulse"],
    colourPreset: "punch-vivid",
    chatCommand: "Add punch zoom and vignette pulse with vivid pop colour",
  },
  {
    id: "billboard-word",
    label: "Billboard Word",
    category: "Typography",
    description: "Oversized editorial keyword layered behind the speaker using AI person masking.",
    featured: false,
    effects: ["text-behind-speaker", "keyword-stack"],
    colourPreset: "cinematic",
    chatCommand: "Add text behind speaker and keyword stack with cinematic grade",
  },
  {
    id: "retro-scan",
    label: "Retro Scan",
    category: "Retro",
    description: "Nostalgic CRT horizontal scanlines with subtle RGB chromatic edge separation.",
    featured: false,
    effects: ["scanlines", "rgb-split"],
    colourPreset: "vintage-fade",
    chatCommand: "Apply vintage fade colour with scanlines and RGB split",
  },
  {
    id: "cinema-bars",
    label: "Cinema Bars",
    category: "Cinematic",
    description: "Widescreen letterbox framing with blockbuster teal-orange contrast and slow push.",
    featured: false,
    effects: ["letterbox-bars", "slow-zoom"],
    colourPreset: "teal-orange",
    chatCommand: "Add letterbox bars, slow zoom and teal orange colour",
  },
];

export const FEATURED_SKILLS = SKILLS_REGISTRY.filter((s) => s.featured);

export const SKILL_CATEGORIES: SkillCategory[] = [
  "All",
  "Artistic",
  "Motion",
  "Retro",
  "Typography",
  "Cinematic",
];
