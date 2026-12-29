"use client";

import * as React from "react";
import type { SubtitleStylePreset } from "@/types/edit-doc";
import type { SubtitleStyleProps } from "./types";
import { BoldPopSubtitle } from "./bold-pop";
import { GlowSubtitle } from "./glow";
import { PaperLabelSubtitle } from "./paper-label";
import { GradientSubtitle } from "./gradient";
import { MinimalSerifSubtitle } from "./minimal-serif";
import { BoxHighlightSubtitle } from "./box-highlight";
import {
  CinemaYellowSubtitle,
  ComicBurstSubtitle,
  DoubleLineSubtitle,
  GlassCardSubtitle,
  KaraokeBarSubtitle,
  MagazineItalicSubtitle,
  NeonPillSubtitle,
  NewsTickerSubtitle,
  OutlineStrokeSubtitle,
  PulseDotSubtitle,
  RetroVhsSubtitle,
  SplitShadowSubtitle,
  TypewriterMonoSubtitle,
  UnderlineSnapSubtitle,
} from "./extended";

export type SubtitleCategory =
  | "All"
  | "Punchy"
  | "Modern"
  | "Editorial"
  | "Neon"
  | "Motion"
  | "Retro"
  | "Film";

export interface SubtitleStyleMeta {
  id: SubtitleStylePreset;
  name: string;
  category: Exclude<SubtitleCategory, "All">;
  description: string;
  defaultUppercase: boolean;
  component: React.FC<SubtitleStyleProps>;
}

/** Canonical registry of all 20 original Remotion subtitle styles. */
export const SUBTITLE_STYLE_REGISTRY: SubtitleStyleMeta[] = [
  { id: "bold-pop", name: "Bold Pop", category: "Punchy", description: "Heavy uppercase pill with crisp offset shadow", defaultUppercase: true, component: BoldPopSubtitle },
  { id: "glow", name: "Glow", category: "Neon", description: "Luminous neon bloom around the spoken word", defaultUppercase: false, component: GlowSubtitle },
  { id: "paper-label", name: "Paper Label", category: "Editorial", description: "Tactile tilted sticker strips in warm ink", defaultUppercase: false, component: PaperLabelSubtitle },
  { id: "gradient", name: "Gradient", category: "Modern", description: "Editorial gradient fill with sweep underline", defaultUppercase: false, component: GradientSubtitle },
  { id: "minimal-serif", name: "Minimal Serif", category: "Editorial", description: "Refined italic serif accent for calm pacing", defaultUppercase: false, component: MinimalSerifSubtitle },
  { id: "box-highlight", name: "Box Highlight", category: "Modern", description: "Tight marker block tracking every word", defaultUppercase: false, component: BoxHighlightSubtitle },
  // Batch S1
  { id: "karaoke-bar", name: "Karaoke Sweep", category: "Motion", description: "Progressive fill across the spoken word", defaultUppercase: false, component: KaraokeBarSubtitle },
  { id: "underline-snap", name: "Underline Snap", category: "Modern", description: "Bold bottom underline snaps per word", defaultUppercase: false, component: UnderlineSnapSubtitle },
  { id: "outline-stroke", name: "Hollow Stroke", category: "Punchy", description: "Outlined words fill solid when spoken", defaultUppercase: true, component: OutlineStrokeSubtitle },
  { id: "neon-pill", name: "Neon Pill", category: "Neon", description: "Glowing capsule border around active word", defaultUppercase: false, component: NeonPillSubtitle },
  { id: "typewriter-mono", name: "Typewriter Mono", category: "Retro", description: "Monospace console captions with cursor", defaultUppercase: false, component: TypewriterMonoSubtitle },
  // Batch S2
  { id: "split-shadow", name: "Hard Offset", category: "Punchy", description: "Solid coloured poster drop shadow", defaultUppercase: true, component: SplitShadowSubtitle },
  { id: "glass-card", name: "Frosted Glass", category: "Modern", description: "Translucent blurred glass capsule", defaultUppercase: false, component: GlassCardSubtitle },
  { id: "magazine-italic", name: "Magazine Italic", category: "Editorial", description: "Slanted serif with accent bar rule", defaultUppercase: false, component: MagazineItalicSubtitle },
  { id: "comic-burst", name: "Comic Stamp", category: "Punchy", description: "Tilted thick-ink sticker badges", defaultUppercase: true, component: ComicBurstSubtitle },
  { id: "news-ticker", name: "Broadcast Bar", category: "Modern", description: "Clean lower-third TV ribbon", defaultUppercase: false, component: NewsTickerSubtitle },
  // Batch S3
  { id: "double-line", name: "Dual Frame", category: "Editorial", description: "Parallel accent rules framing text", defaultUppercase: false, component: DoubleLineSubtitle },
  { id: "cinema-yellow", name: "Cinema Amber", category: "Film", description: "Classic warm cinema subtitle ink", defaultUppercase: false, component: CinemaYellowSubtitle },
  { id: "retro-vhs", name: "VHS Track", category: "Retro", description: "Chromatic red/cyan analog tape split", defaultUppercase: true, component: RetroVhsSubtitle },
  { id: "pulse-dot", name: "Beat Dot", category: "Motion", description: "Accent dot marks the spoken beat", defaultUppercase: false, component: PulseDotSubtitle },
];

export const SUBTITLE_CATEGORIES: SubtitleCategory[] = [
  "All",
  "Punchy",
  "Modern",
  "Editorial",
  "Neon",
  "Motion",
  "Retro",
  "Film",
];

const COMPONENT_MAP: Record<SubtitleStylePreset, React.FC<SubtitleStyleProps>> = Object.fromEntries(
  SUBTITLE_STYLE_REGISTRY.map((meta) => [meta.id, meta.component])
) as Record<SubtitleStylePreset, React.FC<SubtitleStyleProps>>;

export const SubtitleRenderer: React.FC<SubtitleStyleProps> = (props) => {
  const Component = COMPONENT_MAP[props.style.preset] ?? BoldPopSubtitle;
  return <Component {...props} />;
};

export type { SubtitleStyleProps } from "./types";
export { MAX_WORDS_PER_LINE, getActiveWordLine, chunkWordsIntoLines } from "./utils";
