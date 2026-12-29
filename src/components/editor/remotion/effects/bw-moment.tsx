import { interpolate } from "remotion";
import type { EffectDefinition } from "./types";

/**
 * Black & White Moment — Smoothly desaturates the frame with crisp dramatic contrast.
 */
export const bwMomentEffect: EffectDefinition = {
  type: "bw-moment",
  label: "B&W Moment",
  description: "Dramatic monochrome cut with contrast lift",
  color: "#9A9AA8",
  defaultDurationFrames: 90,
  defaultParams: { amount: 1, contrast: 1.16 },
  paramsSchema: [
    { kind: "number", key: "amount", label: "Mono Amount", min: 0.2, max: 1, step: 0.05 },
    { kind: "number", key: "contrast", label: "Contrast Boost", min: 1, max: 1.45, step: 0.02, unit: "×" },
  ],
  evaluate: (effect, frame) => {
    if (frame < effect.from || frame > effect.to) return {};
    const targetAmount = Number(effect.params.amount ?? 1);
    const targetContrast = Number(effect.params.contrast ?? 1.16);
    const local = frame - effect.from;
    const duration = Math.max(1, effect.to - effect.from);
    const fade = Math.min(8, duration * 0.2);

    const envelope = interpolate(
      local,
      [0, fade, Math.max(fade, duration - fade), duration],
      [0, 1, 1, 0],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
    );

    return {
      filter: {
        grayscale: targetAmount * envelope,
        contrast: 1 + (targetContrast - 1) * envelope,
      },
    };
  },
};
