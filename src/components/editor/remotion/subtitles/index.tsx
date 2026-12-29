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

export interface SubtitleStyleMeta {
  id: SubtitleStylePreset;
  name: string;
  description: string;
  defaultUppercase: boolean;
  component: React.FC<SubtitleStyleProps>;
}

export const SUBTITLE_STYLE_REGISTRY: SubtitleStyleMeta[] = [
  {
    id: "bold-pop",
    name: "Bold Pop",
    description: "Heavy uppercase pill with crisp offset shadow",
    defaultUppercase: true,
    component: BoldPopSubtitle,
  },
  {
    id: "glow",
    name: "Glow",
    description: "Luminous neon bloom around the spoken word",
    defaultUppercase: false,
    component: GlowSubtitle,
  },
  {
    id: "paper-label",
    name: "Paper Label",
    description: "Tactile tilted sticker strips in warm ink",
    defaultUppercase: false,
    component: PaperLabelSubtitle,
  },
  {
    id: "gradient",
    name: "Gradient",
    description: "Editorial gradient fill with sweep underline",
    defaultUppercase: false,
    component: GradientSubtitle,
  },
  {
    id: "minimal-serif",
    name: "Minimal Serif",
    description: "Refined italic serif accent for calm pacing",
    defaultUppercase: false,
    component: MinimalSerifSubtitle,
  },
  {
    id: "box-highlight",
    name: "Box Highlight",
    description: "Tight marker block tracking every word",
    defaultUppercase: false,
    component: BoxHighlightSubtitle,
  },
];

const COMPONENT_MAP: Record<SubtitleStylePreset, React.FC<SubtitleStyleProps>> = {
  "bold-pop": BoldPopSubtitle,
  glow: GlowSubtitle,
  "paper-label": PaperLabelSubtitle,
  gradient: GradientSubtitle,
  "minimal-serif": MinimalSerifSubtitle,
  "box-highlight": BoxHighlightSubtitle,
};

/**
 * Renders the active subtitle style component using the shared SubtitleStyleProps contract.
 */
export const SubtitleRenderer: React.FC<SubtitleStyleProps> = (props) => {
  const Component = COMPONENT_MAP[props.style.preset] ?? BoldPopSubtitle;
  return <Component {...props} />;
};

export type { SubtitleStyleProps } from "./types";
export {
  MAX_WORDS_PER_LINE,
  getActiveWordLine,
  chunkWordsIntoLines,
} from "./utils";
