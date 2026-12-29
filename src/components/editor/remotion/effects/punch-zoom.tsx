import { interpolate } from "remotion";
import type { EffectDefinition } from "./types";

/**
 * Punch Zoom — Snappy beat-driven zoom-in that eases smoothly back out at `effect.to`.
 */
export const punchZoomEffect: EffectDefinition = {
  type: "punch-zoom",
  label: "Punch Zoom",
  description: "Crisp punch-in emphasis for hook moments",
  color: "#FF7A45",
  defaultDurationFrames: 60,
  defaultParams: { scale: 1.18 },
  paramsSchema: [
    { kind: "number", key: "scale", label: "Zoom Scale", min: 1.05, max: 1.4, step: 0.01, unit: "×" },
  ],
  evaluate: (effect, frame) => {
    if (frame < effect.from || frame > effect.to) return {};
    const targetScale = Number(effect.params.scale ?? 1.18);
    const local = frame - effect.from;
    const duration = Math.max(1, effect.to - effect.from);
    const inEnd = Math.min(6, duration * 0.25);
    const outStart = Math.max(inEnd, duration - Math.min(8, duration * 0.25));

    const scale = interpolate(
      local,
      [0, inEnd, outStart, duration],
      [1, targetScale, targetScale, 1],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
    );

    return { transform: { scale } };
  },
};
