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

/* ---------------------- Subtitle Batch S1 (7–11) ---------------------- */

/** 7. Karaoke Sweep — Smooth progressive fill tracking each spoken word. */
export const KaraokeBarSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 14 : style.fontSize;
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 5 : 18, padding: compact ? "5px 8px" : "14px 28px", borderRadius: compact ? 8 : 18, background: "rgba(11,11,15,0.72)", border: "1px solid rgba(255,255,255,0.1)" }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        const revealed = isWordRevealed(word, frame);
        const progress = active ? Math.min(1, Math.max(0, (frame - word.from) / Math.max(1, word.to - word.from))) : revealed ? 1 : 0;
        return (
          <span key={`${idx}-${word.from}`} style={{ position: "relative", whiteSpace: "nowrap", fontFamily: "var(--font-space-grotesk), sans-serif", fontSize, fontWeight: 700, color: "rgba(244,244,246,0.34)" }}>
            <span>{formatWordLabel(word.text, style.uppercase)}</span>
            <span style={{ position: "absolute", left: 0, top: 0, overflow: "hidden", whiteSpace: "nowrap", width: `${Math.round(progress * 100)}%`, color: active ? style.accentColor : "#FFFFFF" }}>
              {formatWordLabel(word.text, style.uppercase)}
            </span>
          </span>
        );
      })}
    </div>
  );
};

/** 8. Underline Snap — Crisp thick underline snapping beneath the spoken word. */
export const UnderlineSnapSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 14 : style.fontSize;
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 6 : 22, padding: compact ? "4px 6px" : "10px 18px" }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        const revealed = isWordRevealed(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-inter), sans-serif", fontSize, fontWeight: active ? 800 : 600, color: revealed ? style.textColor : "rgba(244,244,246,0.38)", borderBottom: active ? `${compact ? 3 : 8}px solid ${style.accentColor}` : `${compact ? 2 : 4}px solid transparent`, paddingBottom: compact ? 1 : 6, textShadow: "0 4px 16px rgba(0,0,0,0.85)" }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 9. Hollow Stroke — Bold outlined display words filling solid on active timestamp. */
export const OutlineStrokeSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 15 : Math.round(style.fontSize * 1.04);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 5 : 20, transform: "translateZ(0)" }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        const scale = getWordPopScale(word, frame, compact);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-space-grotesk), sans-serif", fontSize, fontWeight: 800, letterSpacing: "0.01em", color: active ? style.accentColor : "transparent", WebkitTextStroke: active ? "none" : `${compact ? 1 : 3}px rgba(244,244,246,0.92)`, transform: `scale(${scale.toFixed(3)})`, filter: "drop-shadow(0 6px 14px rgba(0,0,0,0.75))" }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 10. Neon Pill — Rounded dark capsule with luminous border lighting up the active word. */
export const NeonPillSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 13 : Math.round(style.fontSize * 0.9);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 4 : 14 }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-space-grotesk), sans-serif", fontSize, fontWeight: 700, padding: compact ? "2px 6px" : "10px 22px", borderRadius: 999, background: active ? "rgba(11,11,15,0.92)" : "rgba(11,11,15,0.58)", color: active ? "#FFFFFF" : "rgba(244,244,246,0.68)", border: `${compact ? 1.5 : 3}px solid ${active ? style.accentColor : "rgba(255,255,255,0.14)"}`, boxShadow: active ? `0 0 ${compact ? 10 : 28}px ${style.accentColor}AA` : "none" }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 11. Typewriter Mono — Crisp monospace terminal captions with blinking block cursor. */
export const TypewriterMonoSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 12 : Math.round(style.fontSize * 0.82);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: compact ? 4 : 14, padding: compact ? "5px 8px" : "14px 26px", borderRadius: compact ? 6 : 12, background: "rgba(9,9,13,0.88)", border: `${compact ? 1 : 2}px solid rgba(255,255,255,0.14)` }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        const revealed = isWordRevealed(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "ui-monospace, monospace", fontSize, fontWeight: 600, color: active ? style.accentColor : revealed ? "#E5E7EB" : "rgba(229,231,235,0.22)" }}>
            {formatWordLabel(word.text, style.uppercase)}
            {active && <span style={{ display: "inline-block", width: compact ? 4 : 12, height: "0.9em", marginLeft: 3, verticalAlign: "-0.12em", background: style.accentColor }} />}
          </span>
        );
      })}
    </div>
  );
};

/* ---------------------- Subtitle Batch S2 (12–16) ---------------------- */

/** 12. Hard Offset — Punchy poster lettering with solid coloured offset drop shadow. */
export const SplitShadowSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 15 : style.fontSize;
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 6 : 20 }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        const scale = getWordPopScale(word, frame, compact);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-space-grotesk), sans-serif", fontSize, fontWeight: 800, color: "#FFFFFF", textShadow: active ? `${compact ? 2 : 7}px ${compact ? 2 : 7}px 0 ${style.accentColor}` : `${compact ? 1 : 4}px ${compact ? 1 : 4}px 0 rgba(11,11,15,0.92)`, transform: `scale(${scale.toFixed(3)})` }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 13. Frosted Glass — Translucent dark glass capsule with subtle top highlight rim. */
export const GlassCardSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 14 : Math.round(style.fontSize * 0.92);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 5 : 16, padding: compact ? "6px 10px" : "18px 32px", borderRadius: compact ? 12 : 28, background: "rgba(255,255,255,0.12)", border: "1.5px solid rgba(255,255,255,0.28)", backdropFilter: "blur(18px)", boxShadow: "0 14px 36px rgba(0,0,0,0.45)" }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-inter), sans-serif", fontSize, fontWeight: active ? 700 : 500, color: active ? style.accentColor : "#FFFFFF" }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 14. Magazine Italic — Expressive slanted editorial serif mixed with bold uppercase rhythm. */
export const MagazineItalicSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 15 : style.fontSize;
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "baseline", gap: compact ? 5 : 18, padding: compact ? "4px 8px" : "12px 24px", background: "rgba(11,11,15,0.52)", borderLeft: `${compact ? 2 : 6}px solid ${style.accentColor}` }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "Georgia, serif", fontStyle: "italic", fontSize, fontWeight: active ? 700 : 400, color: active ? style.accentColor : "#F4F4F6" }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 15. Comic Stamp — High-energy framed sticker badge with thick ink outline. */
export const ComicBurstSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 13 : Math.round(style.fontSize * 0.94);
  const ink = getContrastText(style.accentColor);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 4 : 14 }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        const tilt = active ? (idx % 2 === 0 ? -3 : 3) : 0;
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-space-grotesk), sans-serif", fontSize, fontWeight: 900, padding: compact ? "2px 6px" : "10px 20px", borderRadius: compact ? 5 : 12, background: active ? style.accentColor : "#FFFFFF", color: active ? ink : "#0B0B0F", border: `${compact ? 1.5 : 4}px solid #0B0B0F`, boxShadow: `${compact ? 2 : 6}px ${compact ? 2 : 6}px 0 #0B0B0F`, transform: `rotate(${tilt}deg)` }}>
            {formatWordLabel(word.text, true)}
          </span>
        );
      })}
    </div>
  );
};

/** 16. Broadcast Bar — Clean TV news lower-third ribbon with colour accent lead tab. */
export const NewsTickerSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 13 : Math.round(style.fontSize * 0.85);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: 0, overflow: "hidden", borderRadius: compact ? 4 : 10, boxShadow: "0 10px 28px rgba(0,0,0,0.55)" }}>
      <span style={{ alignSelf: "stretch", width: compact ? 4 : 14, background: style.accentColor }} />
      <div style={{ display: "flex", gap: compact ? 5 : 18, padding: compact ? "4px 8px" : "14px 28px", background: "rgba(11,11,15,0.92)" }}>
        {words.map((word, idx) => {
          const active = isWordActive(word, frame);
          return (
            <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-inter), sans-serif", fontSize, fontWeight: active ? 800 : 600, color: active ? style.accentColor : "#FFFFFF" }}>
              {formatWordLabel(word.text, style.uppercase)}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------------- Subtitle Batch S3 (17–20) ---------------------- */

/** 17. Dual Frame — Top and bottom hairline rules framing clean centered text. */
export const DoubleLineSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 14 : Math.round(style.fontSize * 0.92);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 6 : 20, padding: compact ? "4px 10px" : "14px 30px", borderTop: `${compact ? 1 : 3}px solid ${style.accentColor}`, borderBottom: `${compact ? 1 : 3}px solid ${style.accentColor}`, background: "rgba(11,11,15,0.55)" }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-space-grotesk), sans-serif", fontSize, fontWeight: active ? 700 : 500, color: active ? "#FFFFFF" : "rgba(244,244,246,0.72)", letterSpacing: "0.03em" }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 18. Cinema Amber — Classic European film subtitle styling in warm amber-yellow. */
export const CinemaYellowSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 14 : Math.round(style.fontSize * 0.88);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 5 : 18 }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "var(--font-inter), sans-serif", fontSize, fontWeight: active ? 700 : 600, color: active ? "#FACC15" : "#FEF08A", opacity: isWordRevealed(word, frame) ? 1 : 0.45, textShadow: "0 2px 4px rgba(0,0,0,0.95), 0 0 12px rgba(0,0,0,0.85)" }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 19. VHS Track — Subtle chromatic red/cyan aberration echoing retro analog tape. */
export const RetroVhsSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 14 : style.fontSize;
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", gap: compact ? 5 : 18, padding: compact ? "3px 6px" : "10px 20px", background: "rgba(11,11,15,0.45)" }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ whiteSpace: "nowrap", fontFamily: "ui-monospace, monospace", fontSize, fontWeight: 700, color: "#FFFFFF", textShadow: active ? `${compact ? -1.5 : -4}px 0 #FF3D77, ${compact ? 1.5 : 4}px 0 #22D3EE` : `${compact ? -1 : -2}px 0 rgba(255,61,119,0.5), ${compact ? 1 : 2}px 0 rgba(34,211,238,0.5)` }}>
            {formatWordLabel(word.text, style.uppercase)}
          </span>
        );
      })}
    </div>
  );
};

/** 20. Beat Dot — Clean captions with a pulsing accent indicator dot above the spoken word. */
export const PulseDotSubtitle: React.FC<SubtitleStyleProps> = ({
  words, frame, style, compact = false,
}) => {
  const fontSize = compact ? 14 : Math.round(style.fontSize * 0.94);
  return (
    <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "flex-end", gap: compact ? 6 : 20, padding: compact ? "6px 8px" : "16px 26px", borderRadius: compact ? 8 : 18, background: "rgba(11,11,15,0.62)" }}>
      {words.map((word, idx) => {
        const active = isWordActive(word, frame);
        return (
          <span key={`${idx}-${word.from}`} style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: compact ? 2 : 6, whiteSpace: "nowrap" }}>
            <span style={{ width: compact ? 5 : 14, height: compact ? 5 : 14, borderRadius: 999, background: active ? style.accentColor : "transparent", boxShadow: active ? `0 0 12px ${style.accentColor}` : "none" }} />
            <span style={{ fontFamily: "var(--font-space-grotesk), sans-serif", fontSize, fontWeight: active ? 800 : 600, color: active ? "#FFFFFF" : "rgba(244,244,246,0.68)" }}>
              {formatWordLabel(word.text, style.uppercase)}
            </span>
          </span>
        );
      })}
    </div>
  );
};
