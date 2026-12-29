import { interpolate } from "remotion";
import type { EffectDefinition } from "./types";

/**
 * Slow Zoom — Smooth continuous Ken Burns push-in across the effect range.
 */
export const slowZoomEffect: EffectDefinition = {
  type: "slow-zoom",
  label: "Slow Zoom",
  description: "Gradual push-in to build tension steadily",
  color: "#FB923C",
  defaultDurationFrames: 150,
  defaultParams: { endScale: 1.14 },
  paramsSchema: [
    { kind: "number", key: "endScale", label: "End Scale", min: 1.03, max: 1.35, step: 0.01, unit: "×" },
  ],
  evaluate: (effect, frame) => {
    if (frame < effect.from || frame > effect.to) return {};
    const endScale = Number(effect.params.endScale ?? 1.14);
    const progress = (frame - effect.from) / Math.max(1, effect.to - effect.from);
    const scale = interpolate(progress, [0, 1], [1, endScale], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });

    return { transform: { scale } };
  },
};
