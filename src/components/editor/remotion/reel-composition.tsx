"use client";

import * as React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { EditDoc } from "@/types/edit-doc";
import { getActiveWordLine, MAX_WORDS_PER_LINE, SubtitleRenderer } from "./subtitles";

export interface ReelCompositionProps {
  doc: EditDoc;
  title: string;
  hookQuote: string;
}

/**
 * 1080×1920 vertical Remotion composition driven directly by the Zustand EditDoc JSON.
 */
export const ReelComposition: React.FC<ReelCompositionProps> = ({
  doc,
  title,
}) => {
  const frame = useCurrentFrame();
  const { trim, words, subtitleStyle, effects, colour, fps } = doc;

  const isOutsideTrim = frame < trim.from || frame >= trim.to;

  // Evaluate active effects at the current frame
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let blurPx = 0;
  let vignetteStrength = 0;
  let glowStrength = 0;

  for (const fx of effects) {
    if (frame < fx.from || frame > fx.to) continue;
    const dur = Math.max(1, fx.to - fx.from);
    const localProgress = (frame - fx.from) / dur;

    if (fx.type === "zoom-pulse") {
      const intensity = Number(fx.params.intensity ?? 1.08);
      const wave = Math.sin(localProgress * Math.PI);
      scale *= interpolate(wave, [0, 1], [1, intensity]);
    } else if (fx.type === "shake") {
      const amp = Number(fx.params.amplitude ?? 12);
      offsetX += Math.sin(frame * 1.9) * amp;
      offsetY += Math.cos(frame * 2.3) * amp * 0.6;
    } else if (fx.type === "vignette") {
      vignetteStrength = Math.max(vignetteStrength, Number(fx.params.strength ?? 0.5));
    } else if (fx.type === "glow") {
      glowStrength = Math.max(glowStrength, Number(fx.params.strength ?? 0.45));
    } else if (fx.type === "blur-intro") {
      const maxBlur = Number(fx.params.blur ?? 14);
      blurPx = Math.max(blurPx, interpolate(localProgress, [0, 1], [maxBlur, 0]));
    }
  }

  // Compute CSS filter string from ColourGrading
  const brightness = Math.max(0.2, (colour.brightness + colour.exposure * 0.7) / 100);
  const contrast = Math.max(0.2, colour.contrast / 100);
  const saturate = Math.max(0, colour.saturation / 100);
  const sepia = colour.temperature > 0 ? colour.temperature / 140 : 0;
  const hueRotate = colour.temperature < 0 ? colour.temperature * 0.8 : 0;

  const filterString = `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturate.toFixed(2)}) sepia(${sepia.toFixed(2)}) hue-rotate(${hueRotate.toFixed(1)}deg)${blurPx > 0.2 ? ` blur(${blurPx.toFixed(1)}px)` : ""}`;

  // Strict max 4 words per line based on current word timestamps
  const activeLine = getActiveWordLine(words, frame, MAX_WORDS_PER_LINE);
  // Clamp vertical position inside 9:16 platform safe margins (top 20% to bottom 78%)
  const safePositionY = Math.min(78, Math.max(20, subtitleStyle.positionY));

  // Subtle ambient orb drift
  const orbX = 50 + Math.sin(frame / 36) * 14;
  const orbY = 30 + Math.cos(frame / 48) * 10;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0B0B0F",
        fontFamily: "var(--font-space-grotesk), 'Space Grotesk', system-ui, sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Colour-graded & effect-transformed visual layer */}
      <AbsoluteFill
        style={{
          filter: filterString,
          transform: `translate(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px) scale(${scale.toFixed(4)})`,
          transformOrigin: "center center",
        }}
      >
        {/* Studio lighting gradients */}
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle at ${orbX}% ${orbY}%, rgba(255,122,69,0.42) 0%, transparent 48%), radial-gradient(circle at ${100 - orbX}% 72%, rgba(255,61,119,0.34) 0%, transparent 50%), linear-gradient(180deg, #1A1A28 0%, #101018 55%, #0B0B0F 100%)`,
          }}
        />

        {/* Subtle geometric studio grid */}
        <AbsoluteFill
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.04) 2px, transparent 2px), linear-gradient(to bottom, rgba(255,255,255,0.04) 2px, transparent 2px)",
            backgroundSize: "96px 96px",
            opacity: 0.65,
          }}
        />

        {/* Center framing reticle & abstract speaker silhouette */}
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "42%",
            transform: "translate(-50%, -50%)",
            width: 580,
            height: 760,
            borderRadius: 48,
            border: "3px dashed rgba(255, 122, 69, 0.35)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "flex-end",
            overflow: "hidden",
            background: "rgba(255,255,255,0.02)",
          }}
        >
          {/* Head silhouette */}
          <div
            style={{
              width: 220,
              height: 220,
              borderRadius: "9999px",
              marginBottom: 28,
              background:
                "linear-gradient(180deg, rgba(244,244,246,0.28) 0%, rgba(244,244,246,0.08) 100%)",
              boxShadow: "0 24px 80px rgba(0,0,0,0.45)",
            }}
          />
          {/* Shoulders silhouette */}
          <div
            style={{
              width: 440,
              height: 270,
              borderTopLeftRadius: 180,
              borderTopRightRadius: 180,
              marginBottom: -40,
              background:
                "linear-gradient(180deg, rgba(244,244,246,0.22) 0%, rgba(20,20,27,0.92) 100%)",
            }}
          />
        </div>

        {/* Live glow overlay effect */}
        {glowStrength > 0 && (
          <AbsoluteFill
            style={{
              background: `radial-gradient(circle at 50% 44%, rgba(255,122,69,${(glowStrength * 0.45).toFixed(2)}) 0%, rgba(255,61,119,${(glowStrength * 0.25).toFixed(2)}) 35%, transparent 72%)`,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />
        )}

        {/* Live vignette overlay effect */}
        {vignetteStrength > 0 && (
          <AbsoluteFill
            style={{
              background: `radial-gradient(circle at 50% 48%, transparent 40%, rgba(0,0,0,${Math.min(0.88, vignetteStrength).toFixed(2)}) 100%)`,
              pointerEvents: "none",
            }}
          />
        )}
      </AbsoluteFill>

      {/* Top HUD inside frame */}
      <div
        style={{
          position: "absolute",
          top: 64,
          left: 56,
          right: 56,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 28,
          color: "rgba(244,244,246,0.88)",
        }}
      >
        <div
          style={{
            padding: "12px 24px",
            borderRadius: 999,
            background: "rgba(11,11,15,0.68)",
            border: "2px solid rgba(255,255,255,0.12)",
            fontWeight: 600,
            maxWidth: 620,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {title}
        </div>
        <div
          style={{
            padding: "12px 24px",
            borderRadius: 999,
            background: "rgba(11,11,15,0.68)",
            border: "2px solid rgba(255,255,255,0.12)",
            fontFamily: "ui-monospace, monospace",
            fontSize: 26,
          }}
        >
          {`${String(Math.floor(frame / fps)).padStart(2, "0")}:${String(frame % fps).padStart(2, "0")}f`}
        </div>
      </div>

      {/* Live Word-by-Word Subtitles Layer — strictly inside 9:16 safe margins, max 4 words/line */}
      {activeLine.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: 72,
            right: 112,
            top: `${safePositionY}%`,
            transform: "translateY(-50%)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            overflow: "visible",
          }}
        >
          <SubtitleRenderer
            words={activeLine}
            frame={frame}
            style={subtitleStyle}
          />
        </div>
      )}

      {/* Subtle waveform footer */}
      <div
        style={{
          position: "absolute",
          bottom: 72,
          left: 80,
          right: 80,
          height: 52,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        {Array.from({ length: 28 }).map((_, i) => {
          const h = 14 + Math.abs(Math.sin(i * 0.7 + frame * 0.14)) * 36;
          const active = i / 28 <= frame / Math.max(1, trim.to);
          return (
            <div
              key={i}
              style={{
                flex: 1,
                height: h,
                borderRadius: 999,
                background: active
                  ? `linear-gradient(180deg, ${subtitleStyle.accentColor} 0%, #FF3D77 100%)`
                  : "rgba(255,255,255,0.18)",
              }}
            />
          );
        })}
      </div>

      {/* Dim overlay when playhead sits outside trim range */}
      {isOutsideTrim && (
        <AbsoluteFill
          style={{
            background: "rgba(11,11,15,0.62)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              padding: "18px 34px",
              borderRadius: 16,
              background: "#1C1C26",
              border: "2px solid rgba(255,122,69,0.5)",
              color: "#F4F4F6",
              fontSize: 32,
              fontWeight: 600,
            }}
          >
            Outside Trim Range
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
