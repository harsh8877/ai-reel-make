"use client";

import * as React from "react";
import { interpolate } from "remotion";
import type { EffectDefinition, EffectOverlayProps } from "./types";

const TextBehindSpeakerOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;

  const text = String(effect.params.text ?? "BOLD HOOK").trim() || "BOLD HOOK";
  const fontSize = Number(effect.params.fontSize ?? 176);
  const color = String(effect.params.color ?? "#FFFFFF");
  const positionY = Number(effect.params.positionY ?? 36);
  const baseOpacity = Number(effect.params.opacity ?? 0.95);
  const maskUrl = typeof effect.params.maskUrl === "string" ? effect.params.maskUrl : "";

  const local = frame - effect.from;
  const duration = Math.max(1, effect.to - effect.from);
  const fadeIn = interpolate(local, [0, Math.min(10, duration * 0.25)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const fadeOut = interpolate(
    local,
    [Math.max(0, duration - Math.min(10, duration * 0.25)), duration],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  const riseY = interpolate(local, [0, 12], [28, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const computedOpacity = Math.min(fadeIn, fadeOut) * baseOpacity;

  return (
    <>
      {/* Layer A: Giant editorial headline rendered BEHIND the segmented speaker cutout */}
      <div
        style={{
          position: "absolute",
          left: 40,
          right: 40,
          top: `${positionY}%`,
          transform: `translateY(-50%) translateY(${riseY.toFixed(1)}px)`,
          opacity: computedOpacity,
          textAlign: "center",
          fontFamily: "var(--font-space-grotesk), 'Space Grotesk', sans-serif",
          fontSize,
          fontWeight: 800,
          lineHeight: 0.92,
          letterSpacing: "-0.04em",
          color,
          textTransform: "uppercase",
          textShadow: "0 18px 48px rgba(0,0,0,0.45)",
          pointerEvents: "none",
          zIndex: 10,
        }}
      >
        {text}
      </div>

      {/* Layer B: Real MediaPipe person foreground cutout placed IN FRONT of the text */}
      {maskUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={maskUrl}
          alt=""
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 1,
            pointerEvents: "none",
            zIndex: 20,
          }}
        />
      )}
    </>
  );
};

/**
 * Text Behind Speaker — Places bold typography behind the MediaPipe-segmented foreground person.
 * Preview and `@remotion/renderer` export read the exact same signed `maskUrl` from EditDoc.
 */
export const textBehindSpeakerEffect: EffectDefinition = {
  type: "text-behind-speaker",
  label: "Text Behind Speaker",
  description: "Headline layered behind MediaPipe person cutout",
  color: "#A78BFA",
  defaultDurationFrames: 120,
  defaultParams: {
    text: "BOLD HOOK",
    fontSize: 176,
    color: "#FFFFFF",
    positionY: 36,
    opacity: 0.95,
    maskKey: "",
    maskUrl: "",
  },
  paramsSchema: [
    { kind: "text", key: "text", label: "Headline Text", placeholder: "BOLD HOOK" },
    { kind: "number", key: "fontSize", label: "Text Size", min: 80, max: 260, step: 4, unit: "px" },
    { kind: "number", key: "positionY", label: "Vertical Position", min: 15, max: 75, step: 1, unit: "%" },
    { kind: "number", key: "opacity", label: "Text Opacity", min: 0.2, max: 1, step: 0.05 },
    { kind: "color", key: "color", label: "Text Colour" },
  ],
  Overlay: TextBehindSpeakerOverlay,
};
