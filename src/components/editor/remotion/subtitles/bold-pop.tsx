"use client";

import * as React from "react";
import type { SubtitleStyleProps } from "./types";
import {
  formatWordLabel,
  getContrastText,
  getWordPopScale,
  isWordActive,
  isWordRevealed,
} from "./utils";

/**
 * 1. Bold Pop — Punchy high-contrast pill burst with hard editorial drop shadow.
 */
export const BoldPopSubtitle: React.FC<SubtitleStyleProps> = ({
  words,
  frame,
  style,
  compact = false,
}) => {
  const fontSize = compact ? 15 : style.fontSize;
  const activeInk = getContrastText(style.accentColor);

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "nowrap",
        alignItems: "center",
        justifyContent: "center",
        gap: compact ? 5 : 16,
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
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "0.02em",
              padding: compact ? "3px 6px" : "10px 22px",
              borderRadius: compact ? 6 : 16,
              color: active ? activeInk : revealed ? style.textColor : "rgba(244,244,246,0.34)",
              backgroundColor: active ? style.accentColor : "rgba(11,11,15,0.72)",
              boxShadow: active
                ? compact
                  ? "0 3px 0 rgba(0,0,0,0.65)"
                  : "0 10px 0 rgba(0,0,0,0.65), 0 18px 36px rgba(0,0,0,0.5)"
                : compact
                  ? "0 2px 0 rgba(0,0,0,0.45)"
                  : "0 6px 16px rgba(0,0,0,0.38)",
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
