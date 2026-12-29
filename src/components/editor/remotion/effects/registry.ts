import type { EffectType } from "@/types/edit-doc";
import type { EffectDefinition } from "./types";
import { punchZoomEffect } from "./punch-zoom";
import { slowZoomEffect } from "./slow-zoom";
import { flashTransitionEffect } from "./flash-transition";
import { bwMomentEffect } from "./bw-moment";
import { keywordStackEffect } from "./keyword-stack";
import { progressBarEffect } from "./progress-bar";
import { textBehindSpeakerEffect } from "./text-behind-speaker";

/**
 * Single registry for all Remotion effects.
 * To add a new effect: create its file in this folder and register it below.
 */
export const EFFECT_REGISTRY: Record<EffectType, EffectDefinition> = {
  "punch-zoom": punchZoomEffect,
  "slow-zoom": slowZoomEffect,
  "flash-transition": flashTransitionEffect,
  "bw-moment": bwMomentEffect,
  "keyword-stack": keywordStackEffect,
  "progress-bar": progressBarEffect,
  "text-behind-speaker": textBehindSpeakerEffect,
};

export const EFFECT_LIST: EffectDefinition[] = Object.values(EFFECT_REGISTRY);

export function getEffectDefinition(type: EffectType): EffectDefinition {
  return EFFECT_REGISTRY[type];
}

export type { EffectDefinition, EffectOverlayProps, EffectParamSchema } from "./types";
