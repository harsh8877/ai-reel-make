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

const ROTATIONS = [-2.2, 1.4, -1.6, 2.0] as const;

/**
 * 3. Paper Label — Tactile tilted cut-paper sticker tape cards with crisp ink contrast.
 */
export const PaperLabelSubtitle: React.FC<SubtitleStyleProps> = ({
  words,
  frame,
  style,
  compact = false,
}) => {
  const fontSize = compact ? 13 : Math.round(style.fontSize * 0.92);
  const activeInk = getContrastText(style.accentColor);

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "nowrap",
        alignItems: "center",
        justifyContent: "center",
        gap: compact ? 4 : 16,
      }}
    >
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        const revealed = isWordRevealed(word, frame);
        const scale = getWordPopScale(word, frame, compact);
        const deg = ROTATIONS[idx % ROTATIONS.length] ?? 0;

        return (
          <span
            key={`${idx}-${word.from}`}
            style={{
              display: "inline-block",
              whiteSpace: "nowrap",
              fontFamily: "var(--font-inter), 'Inter', sans-serif",
              fontSize,
              fontWeight: 700,
              lineHeight: 1.15,
              letterSpacing: "-0.015em",
              padding: compact ? "3px 6px" : "12px 24px",
              borderRadius: compact ? 4 : 10,
              backgroundColor: active
                ? style.accentColor
                : revealed
                  ? "#F6F1E7"
                  : "rgba(246,241,231,0.42)",
              color: active ? activeInk : "#14141B",
              border: compact
                ? "1px solid rgba(11,11,15,0.22)"
                : "2px solid rgba(11,11,15,0.18)",
              boxShadow: active
                ? compact
                  ? "0 4px 10px rgba(0,0,0,0.45)"
                  : "0 14px 32px rgba(0,0,0,0.5)"
                : compact
                  ? "0 2px 6px rgba(0,0,0,0.32)"
                  : "0 8px 20px rgba(0,0,0,0.38)",
              transform: `rotate(${deg}deg) scale(${scale.toFixed(3)})`,
            }}
          >
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};
