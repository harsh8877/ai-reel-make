"use client";

import * as React from "react";
import { interpolate } from "remotion";
import type { EffectDefinition, EffectOverlayProps } from "./types";

const KeywordStackOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;

  const rawKeywords = String(effect.params.keywords ?? "HOOK,PACING,CLARITY");
  const keywords = rawKeywords
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 4);
  const accentColor = String(effect.params.color ?? "#FF7A45");

  const local = frame - effect.from;
  const duration = Math.max(1, effect.to - effect.from);
  const exitOpacity = interpolate(
    local,
    [Math.max(0, duration - 10), duration],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <div
      style={{
        position: "absolute",
        left: 72,
        top: 220,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        opacity: exitOpacity,
        pointerEvents: "none",
      }}
    >
      {keywords.map((kw, idx) => {
        const startAt = idx * 8;
        const opacity = interpolate(local, [startAt, startAt + 8], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        const translateX = interpolate(local, [startAt, startAt + 10], [-36, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

        return (
          <div
            key={`${kw}-${idx}`}
            style={{
              opacity,
              transform: `translateX(${translateX.toFixed(1)}px)`,
              display: "inline-flex",
              alignItems: "center",
              gap: 14,
              padding: "14px 26px",
              borderRadius: 16,
              backgroundColor: idx === 0 ? accentColor : "rgba(11,11,15,0.82)",
              border: "2px solid rgba(255,255,255,0.16)",
              color: idx === 0 ? "#0B0B0F" : "#F4F4F6",
              fontFamily: "var(--font-space-grotesk), 'Space Grotesk', sans-serif",
              fontSize: 40,
              fontWeight: 800,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              boxShadow: "0 14px 32px rgba(0,0,0,0.45)",
              width: "fit-content",
            }}
          >
            <span style={{ opacity: 0.65, fontSize: 28 }}>{`0${idx + 1}`}</span>
            <span>{kw}</span>
          </div>
        );
      })}
    </div>
  );
};

/**
 * Keyword Stack — Animated stacked callout badges highlighting key talking points.
 */
export const keywordStackEffect: EffectDefinition = {
  type: "keyword-stack",
  label: "Keyword Stack",
  description: "Stacked animated keyword badges in the safe corner",
  color: "#FF3D77",
  defaultDurationFrames: 110,
  defaultParams: { keywords: "HOOK,PACING,CLARITY", color: "#FF7A45" },
  paramsSchema: [
    { kind: "text", key: "keywords", label: "Keywords (comma-separated)", placeholder: "HOOK,PACING,CLARITY" },
    { kind: "color", key: "color", label: "Lead Badge Colour" },
  ],
  Overlay: KeywordStackOverlay,
};
