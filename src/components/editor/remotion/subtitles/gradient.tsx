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
 * 4. Gradient — Signature warm-to-magenta gradient active word with animated underline bar.
 */
export const GradientSubtitle: React.FC<SubtitleStyleProps> = ({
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
        gap: compact ? 6 : 22,
        padding: compact ? "6px 10px" : "18px 34px",
        borderRadius: compact ? 10 : 24,
        background: "rgba(11,11,15,0.58)",
        border: compact
          ? "1px solid rgba(255,255,255,0.08)"
          : "2px solid rgba(255,255,255,0.1)",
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
              position: "relative",
              display: "inline-block",
              whiteSpace: "nowrap",
              fontFamily: "var(--font-space-grotesk), 'Space Grotesk', sans-serif",
              fontSize,
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.025em",
              paddingBottom: compact ? 2 : 8,
              transform: `scale(${scale.toFixed(3)})`,
            }}
          >
            <span
              style={
                active
                  ? {
                      backgroundImage: `linear-gradient(135deg, ${style.accentColor} 0%, #FF3D77 100%)`,
                      WebkitBackgroundClip: "text",
                      backgroundClip: "text",
                      color: "transparent",
                    }
                  : {
                      color: revealed ? style.textColor : "rgba(244,244,246,0.34)",
                    }
              }
            >
              {formatWordLabel(word.text, style.uppercase)}
            </span>

            {active && (
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: compact ? 2 : 6,
                  borderRadius: 999,
                  backgroundImage: `linear-gradient(90deg, ${style.accentColor} 0%, #FF3D77 100%)`,
                }}
              />
            )}
          </span>
        );
      })}
    </div>
  );
};
