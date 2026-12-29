import type { ColourGrading, ColourPresetId } from "@/types/edit-doc";

export type ColourCategory =
  | "All"
  | "Everyday"
  | "Warm"
  | "Cool"
  | "Film"
  | "Monochrome"
  | "Retro"
  | "Stylized";

export interface ColourPresetMeta {
  id: ColourPresetId;
  label: string;
  category: Exclude<ColourCategory, "All">;
  description: string;
  swatch: string;
  values: Omit<ColourGrading, "preset" | "strength">;
}

/** Canonical registry of all 16 original colour grades. */
export const COLOUR_PRESET_REGISTRY: ColourPresetMeta[] = [
  { id: "natural", label: "Natural", category: "Everyday", description: "Balanced neutral baseline", swatch: "linear-gradient(135deg,#9CA3AF,#6B7280)", values: { brightness: 100, contrast: 100, saturation: 100, temperature: 0, exposure: 0 } },
  { id: "warm", label: "Warm", category: "Warm", description: "Soft amber lift for inviting skin tones", swatch: "linear-gradient(135deg,#FF9A56,#FF5E62)", values: { brightness: 104, contrast: 108, saturation: 118, temperature: 24, exposure: 4 } },
  { id: "cool", label: "Cool", category: "Cool", description: "Crisp slate-blue modern contrast", swatch: "linear-gradient(135deg,#60A5FA,#22D3EE)", values: { brightness: 99, contrast: 112, saturation: 104, temperature: -24, exposure: 0 } },
  { id: "mono", label: "Mono", category: "Monochrome", description: "Clean desaturated black & white", swatch: "linear-gradient(135deg,#F4F4F6,#27272A)", values: { brightness: 102, contrast: 128, saturation: 0, temperature: 0, exposure: 2 } },
  { id: "cinematic", label: "Cinematic", category: "Film", description: "Deep contrast with subtle warmth", swatch: "linear-gradient(135deg,#F59E0B,#1E3A5F)", values: { brightness: 96, contrast: 120, saturation: 90, temperature: 10, exposure: -4 } },
  // Batch C1
  { id: "teal-orange", label: "Teal & Orange", category: "Film", description: "Classic blockbuster split warmth", swatch: "linear-gradient(135deg,#14B8A6,#FF7A45)", values: { brightness: 98, contrast: 118, saturation: 124, temperature: 14, exposure: -2 } },
  { id: "golden-hour", label: "Golden Hour", category: "Warm", description: "Radiant late-afternoon sunlight", swatch: "linear-gradient(135deg,#FDE047,#F97316)", values: { brightness: 107, contrast: 106, saturation: 128, temperature: 34, exposure: 6 } },
  { id: "arctic-blue", label: "Arctic Blue", category: "Cool", description: "Airy icy shadows and crisp whites", swatch: "linear-gradient(135deg,#BAE6FD,#1D4ED8)", values: { brightness: 102, contrast: 110, saturation: 88, temperature: -36, exposure: 2 } },
  { id: "noir-contrast", label: "Noir High", category: "Monochrome", description: "Dramatic crushed-black monochrome", swatch: "linear-gradient(135deg,#E5E7EB,#09090B)", values: { brightness: 90, contrast: 146, saturation: 0, temperature: 0, exposure: -6 } },
  { id: "vintage-fade", label: "Vintage Fade", category: "Retro", description: "Lifted matte shadows and faded colour", swatch: "linear-gradient(135deg,#D6D3D1,#A8A29E)", values: { brightness: 106, contrast: 86, saturation: 74, temperature: 16, exposure: 4 } },
  // Batch C2
  { id: "cyber-neon", label: "Cyber Neon", category: "Stylized", description: "Electric saturation with cool edge", swatch: "linear-gradient(135deg,#EC4899,#6366F1)", values: { brightness: 96, contrast: 128, saturation: 155, temperature: -22, exposure: -2 } },
  { id: "pastel-soft", label: "Pastel Soft", category: "Everyday", description: "Gentle lifted highlights, airy tone", swatch: "linear-gradient(135deg,#FBCFE8,#C7D2FE)", values: { brightness: 108, contrast: 90, saturation: 82, temperature: 6, exposure: 6 } },
  { id: "emerald-mood", label: "Emerald Mood", category: "Film", description: "Rich atmospheric green-slate depth", swatch: "linear-gradient(135deg,#10B981,#0F172A)", values: { brightness: 95, contrast: 116, saturation: 96, temperature: -16, exposure: -3 } },
  { id: "sunset-coral", label: "Sunset Coral", category: "Warm", description: "Warm peach-to-rose creator glow", swatch: "linear-gradient(135deg,#FB7185,#FDBA74)", values: { brightness: 105, contrast: 112, saturation: 132, temperature: 28, exposure: 3 } },
  { id: "sepia-classic", label: "Sepia Archive", category: "Retro", description: "Warm archival paper patina", swatch: "linear-gradient(135deg,#D4A373,#6B4F35)", values: { brightness: 100, contrast: 104, saturation: 42, temperature: 42, exposure: -2 } },
  { id: "punch-vivid", label: "Vivid Pop", category: "Stylized", description: "Energetic contrast for product reels", swatch: "linear-gradient(135deg,#FF3D77,#FBBF24)", values: { brightness: 103, contrast: 124, saturation: 148, temperature: 4, exposure: 2 } },
];

export const COLOUR_CATEGORIES: ColourCategory[] = [
  "All",
  "Everyday",
  "Warm",
  "Cool",
  "Film",
  "Monochrome",
  "Retro",
  "Stylized",
];

export const COLOUR_PRESETS_MAP: Record<ColourPresetId, ColourPresetMeta> = Object.fromEntries(
  COLOUR_PRESET_REGISTRY.map((p) => [p.id, p])
) as Record<ColourPresetId, ColourPresetMeta>;

export function colourValuesToCssFilter(values: Omit<ColourGrading, "preset" | "strength">): string {
  const b = Math.max(0.2, (values.brightness + values.exposure * 0.7) / 100);
  const c = Math.max(0.2, values.contrast / 100);
  const s = Math.max(0, values.saturation / 100);
  const sep = values.temperature > 0 ? values.temperature / 140 : 0;
  const hue = values.temperature < 0 ? values.temperature * 0.8 : 0;
  return `brightness(${b.toFixed(2)}) contrast(${c.toFixed(2)}) saturate(${s.toFixed(2)}) sepia(${sep.toFixed(2)}) hue-rotate(${hue.toFixed(1)}deg)`;
}
