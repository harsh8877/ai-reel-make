"use client";

import * as React from "react";
import type { SubtitleStyleProps } from "./types";
import {
  formatWordLabel,
  getWordPopScale,
  isWordActive,
  isWordRevealed,
} from "./utils";

/**
 * 2. Glow — Luminous neon text bloom anchored around the active word timestamp.
 */
export const GlowSubtitle: React.FC<SubtitleStyleProps> = ({
  words,
  frame,
  style,
  compact = false,
}) => {
  const fontSize = compact ? 15 : style.fontSize;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "nowrap",
        alignItems: "center",
        justifyContent: "center",
        gap: compact ? 6 : 20,
        padding: compact ? "6px 8px" : "18px 30px",
        borderRadius: compact ? 10 : 24,
        background: "rgba(11,11,15,0.48)",
        border: compact
          ? "1px solid rgba(255,255,255,0.08)"
          : "2px solid rgba(255,255,255,0.09)",
      }}
    >
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        const revealed = isWordRevealed(word, frame);
        const scale = getWordPopScale(word, frame, compact);

        return (
          <span
            key={`${idx}-${word.from}`}
            style={{
              display: "inline-block",
              whiteSpace: "nowrap",
              fontFamily: "var(--font-space-grotesk), 'Space Grotesk', sans-serif",
              fontSize,
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              color: active ? "#FFFFFF" : revealed ? style.textColor : "rgba(244,244,246,0.35)",
              textShadow: active
                ? compact
                  ? `0 0 10px ${style.accentColor}, 0 0 18px ${style.accentColor}`
                  : `0 0 22px ${style.accentColor}, 0 0 48px ${style.accentColor}, 0 4px 18px rgba(0,0,0,0.65)`
                : compact
                  ? "0 1px 4px rgba(0,0,0,0.75)"
                  : "0 4px 16px rgba(0,0,0,0.75)",
              transform: `scale(${scale.toFixed(3)})`,
            }}
          >
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};
