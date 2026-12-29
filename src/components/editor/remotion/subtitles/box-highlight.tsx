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
 * 6. Box Highlight — Crisp rectangular marker box snapping cleanly onto the active word.
 */
export const BoxHighlightSubtitle: React.FC<SubtitleStyleProps> = ({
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
        gap: compact ? 4 : 14,
        padding: compact ? "5px 8px" : "14px 26px",
        borderRadius: compact ? 8 : 18,
        backgroundColor: "rgba(11,11,15,0.68)",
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
              fontFamily: "var(--font-inter), 'Inter', sans-serif",
              fontSize,
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              padding: compact ? "2px 5px" : "6px 16px",
              borderRadius: compact ? 4 : 10,
              backgroundColor: active ? style.accentColor : "transparent",
              color: active
                ? activeInk
                : revealed
                  ? style.textColor
                  : "rgba(244,244,246,0.34)",
              boxShadow: active
                ? compact
                  ? `0 0 0 1px rgba(255,255,255,0.2)`
                  : `0 8px 28px rgba(0,0,0,0.45), 0 0 0 2px rgba(255,255,255,0.16)`
                : "none",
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
