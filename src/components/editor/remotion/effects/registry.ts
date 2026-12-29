import type { EffectType } from "@/types/edit-doc";
import type { EffectCategory, EffectDefinition } from "./types";
import { punchZoomEffect } from "./punch-zoom";
import { slowZoomEffect } from "./slow-zoom";
import { flashTransitionEffect } from "./flash-transition";
import { bwMomentEffect } from "./bw-moment";
import { keywordStackEffect } from "./keyword-stack";
import { progressBarEffect } from "./progress-bar";
import { textBehindSpeakerEffect } from "./text-behind-speaker";
import {
  blurFocusPullEffect,
  chapterBannerEffect,
  dipToBlackEffect,
  dipToWhiteEffect,
  duotoneWashEffect,
  filmGrainEffect,
  frameBorderEffect,
  freezeTintEffect,
  handheldDriftEffect,
  irisRevealEffect,
  letterboxBarsEffect,
  lowerThirdTagEffect,
  recBadgeEffect,
  rgbSplitEffect,
  scanlinesEffect,
  shakeImpactEffect,
  slideUpRevealEffect,
  spotlightFocusEffect,
  vignettePulseEffect,
  warmFlareEffect,
  whipPanLeftEffect,
  whipPanRightEffect,
  zoomOutRevealEffect,
} from "./extended";

/**
 * Single canonical registry for all 30 Remotion effects & transitions.
 */
export const EFFECT_REGISTRY: Record<EffectType, EffectDefinition> = {
  // Core 7
  "punch-zoom": { ...punchZoomEffect, category: "Zoom" },
  "slow-zoom": { ...slowZoomEffect, category: "Zoom" },
  "flash-transition": { ...flashTransitionEffect, category: "Transition" },
  "bw-moment": { ...bwMomentEffect, category: "Colour FX" },
  "keyword-stack": { ...keywordStackEffect, category: "Graphics" },
  "progress-bar": { ...progressBarEffect, category: "Graphics" },
  "text-behind-speaker": { ...textBehindSpeakerEffect, category: "AI / Mask" },
  // Batch E1
  "shake-impact": shakeImpactEffect,
  "zoom-out-reveal": zoomOutRevealEffect,
  "handheld-drift": handheldDriftEffect,
  "whip-pan-left": whipPanLeftEffect,
  "whip-pan-right": whipPanRightEffect,
  // Batch E2
  "dip-to-black": dipToBlackEffect,
  "dip-to-white": dipToWhiteEffect,
  "iris-reveal": irisRevealEffect,
  "slide-up-reveal": slideUpRevealEffect,
  "blur-focus-pull": blurFocusPullEffect,
  // Batch E3
  "vignette-pulse": vignettePulseEffect,
  "warm-flare": warmFlareEffect,
  "rgb-split": rgbSplitEffect,
  scanlines: scanlinesEffect,
  "film-grain": filmGrainEffect,
  // Batch E4
  "letterbox-bars": letterboxBarsEffect,
  "frame-border": frameBorderEffect,
  "lower-third-tag": lowerThirdTagEffect,
  "rec-badge": recBadgeEffect,
  "chapter-banner": chapterBannerEffect,
  // Batch E5
  "duotone-wash": duotoneWashEffect,
  "freeze-tint": freezeTintEffect,
  "spotlight-focus": spotlightFocusEffect,
};

export const EFFECT_LIST: EffectDefinition[] = Object.values(EFFECT_REGISTRY);

export const EFFECT_CATEGORIES: EffectCategory[] = [
  "All",
  "Zoom",
  "Motion",
  "Transition",
  "Light & Glow",
  "Retro",
  "Colour FX",
  "Graphics",
  "AI / Mask",
];

export function getEffectDefinition(type: EffectType): EffectDefinition {
  return EFFECT_REGISTRY[type];
}

export type {
  EffectCategory,
  EffectDefinition,
  EffectOverlayProps,
  EffectParamSchema,
} from "./types";
