import type * as React from "react";
import type { EffectItem, EffectType } from "@/types/edit-doc";

export interface EffectTransformPatch {
  scale?: number;
  translateX?: number;
  translateY?: number;
}

export interface EffectFilterPatch {
  grayscale?: number; // 0 - 1
  contrast?: number;  // multiplier, 1 = neutral
  brightness?: number; // multiplier, 1 = neutral
}

export interface EffectParamNumberSchema {
  kind: "number";
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export interface EffectParamTextSchema {
  kind: "text";
  key: string;
  label: string;
  placeholder?: string;
}

export interface EffectParamColorSchema {
  kind: "color";
  key: string;
  label: string;
}

export type EffectParamSchema =
  | EffectParamNumberSchema
  | EffectParamTextSchema
  | EffectParamColorSchema;

export interface EffectOverlayProps {
  effect: EffectItem;
  frame: number;
  totalFrames: number;
  fps: number;
}

/**
 * Contract for a single self-contained effect registered in `effects/registry.ts`.
 * Every effect is evaluated strictly from the EditDoc JSON and current frame.
 */
export type EffectCategory =
  | "All"
  | "Zoom"
  | "Motion"
  | "Transition"
  | "Light & Glow"
  | "Retro"
  | "Colour FX"
  | "Graphics"
  | "AI / Mask";

export interface EffectDefinition {
  type: EffectType;
  label: string;
  category?: Exclude<EffectCategory, "All">;
  description: string;
  /** Timeline block colour token */
  color: string;
  defaultDurationFrames: number;
  defaultParams: Record<string, number | string | boolean>;
  paramsSchema: EffectParamSchema[];
  /** Optional transform/filter evaluation applied to the main 9:16 visual layer. */
  evaluate?: (
    effect: EffectItem,
    frame: number,
    totalFrames: number
  ) => {
    transform?: EffectTransformPatch;
    filter?: EffectFilterPatch;
  };
  /** Optional overlay component rendered above the visual layer inside the Remotion composition. */
  Overlay?: React.FC<EffectOverlayProps>;
}
