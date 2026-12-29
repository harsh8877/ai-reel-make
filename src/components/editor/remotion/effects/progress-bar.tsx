"use client";

import * as React from "react";
import type { EffectDefinition, EffectOverlayProps } from "./types";

const ProgressBarOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;

  const duration = Math.max(1, effect.to - effect.from);
  const pct = Math.min(100, Math.max(0, ((frame - effect.from) / duration) * 100));
  const height = Number(effect.params.height ?? 14);
  const color = String(effect.params.color ?? "#FF7A45");

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height,
        backgroundColor: "rgba(255,255,255,0.18)",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${pct.toFixed(2)}%`,
          background: `linear-gradient(90deg, ${color} 0%, #FF3D77 100%)`,
          boxShadow: `0 0 24px ${color}`,
        }}
      />
    </div>
  );
};

/**
 * Progress Bar — Clean retention meter sweeping across the bottom edge of the 9:16 frame.
 */
export const progressBarEffect: EffectDefinition = {
  type: "progress-bar",
  label: "Progress Bar",
  description: "Bottom retention bar sweeping across the clip",
  color: "#34D399",
  defaultDurationFrames: 300,
  defaultParams: { height: 14, color: "#FF7A45" },
  paramsSchema: [
    { kind: "number", key: "height", label: "Bar Thickness", min: 6, max: 28, step: 2, unit: "px" },
    { kind: "color", key: "color", label: "Accent Colour" },
  ],
  Overlay: ProgressBarOverlay,
};
