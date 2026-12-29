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
 * 5. Minimal Serif — Editorial magazine typography with refined italic active emphasis.
 */
export const MinimalSerifSubtitle: React.FC<SubtitleStyleProps> = ({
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
        alignItems: "baseline",
        justifyContent: "center",
        gap: compact ? 6 : 20,
        padding: compact ? "6px 10px" : "18px 34px",
        borderRadius: compact ? 8 : 18,
        background: "linear-gradient(180deg, rgba(11,11,15,0.28) 0%, rgba(11,11,15,0.58) 100%)",
        borderBottom: compact
          ? "1px solid rgba(255,255,255,0.22)"
          : "2px solid rgba(255,255,255,0.24)",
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
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize,
              fontWeight: active ? 600 : 400,
              fontStyle: active ? "italic" : "normal",
              lineHeight: 1.18,
              letterSpacing: "0.01em",
              color: active
                ? style.accentColor
                : revealed
                  ? style.textColor
                  : "rgba(244,244,246,0.38)",
              textShadow: compact
                ? "0 1px 6px rgba(0,0,0,0.8)"
                : "0 4px 18px rgba(0,0,0,0.75)",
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
