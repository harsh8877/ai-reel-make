"use client";

import * as React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import type { EffectDefinition, EffectOverlayProps } from "./types";

const FlashOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const local = frame - effect.from;
  const duration = Math.max(1, effect.to - effect.from);
  const peakFrame = Math.min(3, duration * 0.3);
  const maxIntensity = Number(effect.params.intensity ?? 0.9);
  const color = String(effect.params.color ?? "#FFFFFF");

  const opacity = interpolate(
    local,
    [0, peakFrame, duration],
    [0, maxIntensity, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: color,
        opacity,
        mixBlendMode: "screen",
        pointerEvents: "none",
      }}
    />
  );
};

/**
 * Flash Transition — Brief luminous burst separating beats or hook cuts.
 */
export const flashTransitionEffect: EffectDefinition = {
  type: "flash-transition",
  label: "Flash Transition",
  description: "Quick luminous flash across a scene cut",
  color: "#FBBF24",
  defaultDurationFrames: 18,
  defaultParams: { intensity: 0.9, color: "#FFFFFF" },
  paramsSchema: [
    { kind: "number", key: "intensity", label: "Intensity", min: 0.2, max: 1, step: 0.05 },
    { kind: "color", key: "color", label: "Flash Colour" },
  ],
  Overlay: FlashOverlay,
};
