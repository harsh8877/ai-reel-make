"use client";

import * as React from "react";
import { Img, OffthreadVideo } from "remotion";
import { buildGoogleFontsHref, getElementFontCss } from "./element-catalog";
import type { ElementOverlayItem, ElementTextAlign } from "@/types/edit-doc";

interface ElementVisualProps {
  presetId: string;
  color?: string;
  accentColor?: string;
  strokeWidth?: number;
  label?: string;
  url?: string;
  frame?: number;
  fps?: number;
  isPreview?: boolean;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  textAlign?: ElementTextAlign;
  letterSpacing?: number;
  lineHeight?: number;
  textShadow?: boolean;
  textBgColor?: string;
}

// Deterministic pseudo-random helper (safe for Remotion SSR/worker renders)
function pseudo(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Pure renderer for Shapes, Vector Graphics, Photo Backdrops, Uploaded Photos,
 * and Animated Motion Video Overlays. Works identically inside the Elements
 * picker thumbnails AND inside Remotion Player / `@remotion/renderer` MP4 export.
 */
export function ElementVisual({
  presetId,
  color = "#FF7A45",
  accentColor = "#FFFFFF",
  strokeWidth = 0,
  label,
  url,
  frame = 0,
  fps = 30,
  isPreview = false,
  fontFamily,
  fontSize,
  fontWeight,
  textAlign = "center",
  letterSpacing,
  lineHeight,
  textShadow = true,
  textBgColor,
}: ElementVisualProps) {
  const t = frame / Math.max(1, fps);
  const resolvedFont = fontFamily ? getElementFontCss(fontFamily) : undefined;

  /* ------------------------------- TEXT ----------------------------------- */
  if (presetId.startsWith("text-")) {
    const resolvedSize = isPreview
      ? Math.max(10, Math.min(18, Math.round((fontSize ?? 72) * 0.16)))
      : fontSize ?? 72;
    const resolvedSpacing = isPreview ? 0 : letterSpacing ?? 0;
    const hasBg = Boolean(textBgColor && textBgColor.trim());

    return (
      <div
        style={{
          width: "100%",
          fontFamily: resolvedFont ?? "var(--font-space-grotesk), 'Space Grotesk', sans-serif",
          fontSize: resolvedSize,
          fontWeight: fontWeight ?? 700,
          textAlign,
          letterSpacing: `${resolvedSpacing}px`,
          lineHeight: lineHeight ?? 1.15,
          color,
          whiteSpace: isPreview ? "nowrap" : "pre-wrap",
          overflow: isPreview ? "hidden" : "visible",
          textOverflow: isPreview ? "ellipsis" : "clip",
          wordBreak: "break-word",
          padding: hasBg ? (isPreview ? "3px 6px" : "16px 28px") : 0,
          borderRadius: hasBg ? (isPreview ? 6 : 20) : 0,
          backgroundColor: hasBg ? textBgColor : "transparent",
          textShadow: textShadow
            ? isPreview
              ? "0 1px 4px rgba(0,0,0,0.55)"
              : "0 10px 30px rgba(0,0,0,0.65), 0 2px 6px rgba(0,0,0,0.5)"
            : "none",
          WebkitTextStroke:
            !isPreview && strokeWidth > 0 ? `${strokeWidth}px ${accentColor}` : undefined,
        }}
      >
        {label || "Your Text"}
      </div>
    );
  }

  // Uploaded photo / shape / graphic image asset
  if (
    (presetId === "photo-upload" ||
      presetId === "shape-upload" ||
      presetId === "graphic-upload") &&
    url
  ) {
    const isGraphicOrShape = presetId !== "photo-upload";
    if (isPreview) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={label ?? "Uploaded asset"}
          className={
            isGraphicOrShape
              ? "h-full w-full object-contain"
              : "h-full w-full rounded-xl object-cover"
          }
        />
      );
    }
    return (
      <Img
        src={url}
        style={{
          width: "100%",
          height: "auto",
          display: "block",
          borderRadius: isGraphicOrShape ? 0 : 20,
          boxShadow: isGraphicOrShape ? undefined : "0 18px 48px rgba(0,0,0,0.4)",
        }}
      />
    );
  }

  // Uploaded video overlay / clip asset
  if (presetId === "video-upload" && url) {
    if (isPreview) {
      return (
        <video
          src={url}
          muted
          playsInline
          preload="metadata"
          className="h-full w-full rounded-lg object-cover"
        />
      );
    }
    return (
      <OffthreadVideo
        src={url}
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
        }}
      />
    );
  }

  /* ------------------------------ SHAPES ---------------------------------- */
  if (presetId.startsWith("shape-")) {
    const sw = Math.max(0, strokeWidth);
    const strokeProp = sw > 0 ? { stroke: accentColor, strokeWidth: sw } : {};

    switch (presetId) {
      case "shape-square":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <rect x="6" y="6" width="88" height="88" fill={color} {...strokeProp} />
          </svg>
        );
      case "shape-rounded-square":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <rect x="6" y="6" width="88" height="88" rx="18" fill={color} stroke={accentColor} strokeWidth={sw > 0 ? sw : 3} />
          </svg>
        );
      case "shape-circle":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <circle cx="50" cy="50" r="44" fill={color} {...strokeProp} />
          </svg>
        );
      case "shape-pill":
        return (
          <div
            style={{
              width: "100%",
              padding: isPreview ? "4px 10px" : "18px 34px",
              borderRadius: 999,
              background: color,
              color: accentColor,
              border: sw > 0 ? `${sw}px solid ${accentColor}` : undefined,
              fontFamily: resolvedFont,
              fontWeight: 800,
              fontSize: isPreview ? 10 : 38,
              letterSpacing: "0.06em",
              textAlign: "center",
              whiteSpace: "nowrap",
              boxShadow: "0 12px 30px rgba(0,0,0,0.35)",
            }}
          >
            {label || "WATCH NOW"}
          </div>
        );
      case "shape-triangle":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <polygon points="50,8 94,88 6,88" fill={color} strokeLinejoin="round" {...strokeProp} />
          </svg>
        );
      case "shape-diamond":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <polygon points="50,5 95,50 50,95 5,50" fill={color} strokeLinejoin="round" {...strokeProp} />
          </svg>
        );
      case "shape-pentagon":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <polygon points="50,6 94,38 77,92 23,92 6,38" fill={color} strokeLinejoin="round" {...strokeProp} />
          </svg>
        );
      case "shape-hexagon":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <polygon points="50,4 92,27 92,73 50,96 8,73 8,27" fill={color} strokeLinejoin="round" {...strokeProp} />
          </svg>
        );
      case "shape-star":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <polygon
              points="50,5 62,36 96,38 70,60 78,94 50,76 22,94 30,60 4,38 38,36"
              fill={color}
              strokeLinejoin="round"
              {...strokeProp}
            />
          </svg>
        );
      case "shape-heart":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <path
              d="M50 88 C20 68, 6 48, 6 30 C6 16, 17 6, 30 6 C39 6, 46 11, 50 18 C54 11, 61 6, 70 6 C83 6, 94 16, 94 30 C94 48, 80 68, 50 88 Z"
              fill={color}
              {...strokeProp}
            />
          </svg>
        );
      case "shape-arrow-right":
        return (
          <svg viewBox="0 0 120 70" className="h-full w-full" style={{ overflow: "visible" }}>
            <polygon points="4,22 68,22 68,4 116,35 68,66 68,48 4,48" fill={color} strokeLinejoin="round" {...strokeProp} />
          </svg>
        );
      case "shape-arrow-left":
        return (
          <svg viewBox="0 0 120 70" className="h-full w-full" style={{ overflow: "visible" }}>
            <polygon points="116,22 52,22 52,4 4,35 52,66 52,48 116,48" fill={color} strokeLinejoin="round" {...strokeProp} />
          </svg>
        );
      case "shape-speech-bubble":
        return (
          <div className="relative h-full w-full">
            <svg viewBox="0 0 140 100" className="h-full w-full" style={{ overflow: "visible" }}>
              <path
                d="M18 10 H122 A14 14 0 0 1 136 24 V66 A14 14 0 0 1 122 80 H48 L22 96 V80 H18 A14 14 0 0 1 4 66 V24 A14 14 0 0 1 18 10 Z"
                fill={color}
                {...strokeProp}
              />
            </svg>
            <span
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: "44%",
                transform: "translateY(-50%)",
                textAlign: "center",
                fontFamily: resolvedFont,
                color: accentColor,
                fontWeight: 800,
                fontSize: isPreview ? 10 : 42,
              }}
            >
              {label || "TIP!"}
            </span>
          </div>
        );
      case "shape-line":
        return (
          <svg viewBox="0 0 160 20" className="h-full w-full">
            <line
              x1="4"
              y1="10"
              x2="156"
              y2="10"
              stroke={color}
              strokeWidth={Math.max(4, sw || 6)}
              strokeLinecap="round"
            />
          </svg>
        );
      case "shape-frame":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ overflow: "visible" }}>
            <rect
              x="4"
              y="4"
              width="92"
              height="92"
              rx="10"
              fill="none"
              stroke={color}
              strokeWidth={Math.max(2, sw || 5)}
            />
          </svg>
        );
      case "shape-ribbon":
        return (
          <div className="relative h-full w-full">
            <svg viewBox="0 0 220 68" className="h-full w-full" style={{ overflow: "visible" }}>
              <polygon points="0,8 220,8 202,34 220,60 0,60 18,34" fill={color} {...strokeProp} />
            </svg>
            <span
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: resolvedFont,
                color: accentColor,
                fontWeight: 800,
                fontSize: isPreview ? 9 : 36,
                letterSpacing: "0.08em",
              }}
            >
              {label || "MUST TRY"}
            </span>
          </div>
        );
    }
  }

  /* ----------------------------- GRAPHICS --------------------------------- */
  if (presetId.startsWith("gfx-")) {
    switch (presetId) {
      case "gfx-verified":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <path d="M50 4 L61 16 L77 13 L82 29 L96 38 L91 54 L96 70 L82 79 L77 95 L61 92 L50 100 L39 92 L23 95 L18 79 L4 70 L9 54 L4 38 L18 29 L23 13 L39 16 Z" fill={color} />
            <path d="M32 52 L45 65 L70 38" fill="none" stroke={accentColor} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case "gfx-sparkles":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <path d="M46 10 Q50 42 82 46 Q50 50 46 82 Q42 50 10 46 Q42 42 46 10 Z" fill={color} />
            <path d="M78 10 Q80 22 92 24 Q80 26 78 38 Q76 26 64 24 Q76 22 78 10 Z" fill={accentColor} />
            <path d="M22 66 Q23 76 33 78 Q23 80 22 90 Q20 80 10 78 Q20 76 22 66 Z" fill={accentColor} />
          </svg>
        );
      case "gfx-fire":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <path d="M50 6 C68 24 84 40 84 62 C84 81 69 94 50 94 C31 94 16 81 16 62 C16 46 28 34 34 26 C34 35 40 38 42 38 C40 24 44 13 50 6 Z" fill={color} />
            <path d="M50 42 C58 52 66 60 66 71 C66 80 59 86 50 86 C41 86 34 80 34 71 C34 62 42 52 50 42 Z" fill={accentColor} />
          </svg>
        );
      case "gfx-crown":
        return (
          <svg viewBox="0 0 120 90" className="h-full w-full">
            <polygon points="10,74 10,24 40,48 60,12 80,48 110,24 110,74" fill={color} stroke={accentColor} strokeWidth="4" strokeLinejoin="round" />
            <rect x="10" y="72" width="100" height="10" rx="5" fill={accentColor} />
          </svg>
        );
      case "gfx-bolt":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <polygon points="58,4 16,56 48,56 40,96 84,42 52,42" fill={color} stroke={accentColor} strokeWidth="3" strokeLinejoin="round" />
          </svg>
        );
      case "gfx-starburst":
        return (
          <div className="relative h-full w-full">
            <svg viewBox="0 0 100 100" className="h-full w-full">
              <polygon
                points="50,2 60,18 78,10 78,28 96,32 86,48 96,64 78,68 78,86 60,78 50,94 40,78 22,86 22,68 4,64 14,48 4,32 22,28 22,10 40,18"
                fill={color}
              />
            </svg>
            <span
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: resolvedFont,
                color: accentColor,
                fontWeight: 900,
                fontSize: isPreview ? 10 : 48,
                transform: "rotate(-8deg)",
              }}
            >
              {label || "HOT"}
            </span>
          </div>
        );
      case "gfx-like":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <circle cx="50" cy="50" r="46" fill={accentColor} />
            <path d="M50 76 C28 61 20 47 20 35 C20 25 28 18 37 18 C43 18 48 22 50 27 C52 22 57 18 63 18 C72 18 80 25 80 35 C80 47 72 61 50 76 Z" fill={color} />
          </svg>
        );
      case "gfx-follow":
        return (
          <div
            style={{
              width: "100%",
              padding: isPreview ? "4px 8px" : "18px 34px",
              borderRadius: 999,
              background: color,
              color: accentColor,
              fontFamily: resolvedFont,
              fontWeight: 900,
              fontSize: isPreview ? 10 : 42,
              textAlign: "center",
              letterSpacing: "0.05em",
              boxShadow: "0 14px 36px rgba(0,0,0,0.4)",
              whiteSpace: "nowrap",
            }}
          >
            {label || "+ FOLLOW"}
          </div>
        );
      case "gfx-new-badge":
        return (
          <div
            style={{
              width: "100%",
              padding: isPreview ? "4px 8px" : "16px 28px",
              borderRadius: isPreview ? 6 : 18,
              background: color,
              color: accentColor,
              fontFamily: resolvedFont,
              fontWeight: 900,
              fontSize: isPreview ? 11 : 48,
              textAlign: "center",
              letterSpacing: "0.1em",
              transform: "rotate(-6deg)",
              boxShadow: "0 12px 32px rgba(0,0,0,0.35)",
            }}
          >
            {label || "NEW"}
          </div>
        );
      case "gfx-sale-tag":
        return (
          <div
            style={{
              width: "100%",
              padding: isPreview ? "4px 6px" : "16px 26px",
              borderRadius: isPreview ? 6 : 18,
              background: color,
              color: accentColor,
              fontFamily: resolvedFont,
              fontWeight: 900,
              fontSize: isPreview ? 9 : 42,
              textAlign: "center",
              border: `${isPreview ? 1.5 : 5}px dashed ${accentColor}`,
              boxShadow: "0 12px 32px rgba(0,0,0,0.35)",
              whiteSpace: "nowrap",
            }}
          >
            {label || "50% OFF"}
          </div>
        );
      case "gfx-check":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <circle cx="50" cy="50" r="45" fill={color} />
            <path d="M29 52 L44 67 L73 36" fill="none" stroke={accentColor} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case "gfx-warning":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <polygon points="50,8 95,88 5,88" fill={color} stroke={accentColor} strokeWidth="4" strokeLinejoin="round" />
            <rect x="45" y="34" width="10" height="30" rx="5" fill={accentColor} />
            <circle cx="50" cy="75" r="6" fill={accentColor} />
          </svg>
        );
      case "gfx-pin":
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <path d="M50 8 C29 8 14 23 14 42 C14 66 50 94 50 94 C50 94 86 66 86 42 C86 23 71 8 50 8 Z" fill={color} />
            <circle cx="50" cy="41" r="14" fill={accentColor} />
          </svg>
        );
      case "gfx-trend":
        return (
          <svg viewBox="0 0 120 80" className="h-full w-full">
            <rect x="2" y="2" width="116" height="76" rx="14" fill={accentColor} opacity="0.88" />
            <polyline points="16,58 44,36 66,46 100,18" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="78,18 100,18 100,40" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case "gfx-curved-arrow":
        return (
          <svg viewBox="0 0 120 90" className="h-full w-full">
            <path d="M12 72 Q42 10 102 36" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" />
            <polyline points="84,18 106,38 78,48" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case "gfx-quotes":
        return (
          <svg viewBox="0 0 100 80" className="h-full w-full">
            <path d="M12 50 C12 28 24 14 44 10 L46 22 C35 26 29 33 28 42 H44 V70 H12 Z" fill={color} />
            <path d="M56 50 C56 28 68 14 88 10 L90 22 C79 26 73 33 72 42 H88 V70 H56 Z" fill={color} />
          </svg>
        );
    }
  }

  /* --------------------------- PHOTO BACKDROPS ---------------------------- */
  if (presetId.startsWith("photo-")) {
    const bgMap: Record<string, string> = {
      "photo-sunset": `radial-gradient(circle at 20% 25%, ${color}, transparent 60%), linear-gradient(155deg, ${color}, ${accentColor})`,
      "photo-neon": `radial-gradient(circle at 80% 20%, ${accentColor}cc, transparent 52%), linear-gradient(140deg, #09090B 10%, ${color}bb 55%, ${accentColor}cc 100%)`,
      "photo-studio-dark": `radial-gradient(circle at 50% 35%, ${accentColor}, ${color} 72%)`,
      "photo-ocean": `radial-gradient(circle at 30% 18%, #7DD3FC88, transparent 55%), linear-gradient(180deg, ${color}, ${accentColor})`,
      "photo-editorial": `radial-gradient(circle at 75% 70%, ${accentColor}66, transparent 58%), linear-gradient(145deg, ${color}, #F5EFE6 60%, ${accentColor}aa)`,
      "photo-aurora": `radial-gradient(circle at 20% 80%, ${accentColor}cc, transparent 55%), radial-gradient(circle at 80% 20%, ${color}dd, transparent 55%), #1E1B4B`,
      "photo-golden": `radial-gradient(circle at 50% 22%, #FEF08A99, transparent 50%), linear-gradient(165deg, ${color}, ${accentColor})`,
      "photo-forest": `radial-gradient(circle at 25% 20%, #6EE7B755, transparent 55%), linear-gradient(170deg, ${color}, ${accentColor})`,
      "photo-midnight": `radial-gradient(circle at 75% 20%, #38BDF844, transparent 48%), linear-gradient(160deg, ${color}, ${accentColor})`,
      "photo-coral": `radial-gradient(circle at 22% 30%, ${accentColor}, transparent 58%), linear-gradient(140deg, ${color}, #F43F5E 65%, ${accentColor})`,
    };
    return (
      <div
        style={{
          width: "100%",
          aspectRatio: isPreview ? "1 / 1" : "9 / 16",
          borderRadius: isPreview ? 8 : 28,
          background: bgMap[presetId] ?? `linear-gradient(145deg, ${color}, ${accentColor})`,
          boxShadow: isPreview ? undefined : "0 20px 60px rgba(0,0,0,0.45)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)",
            backgroundSize: isPreview ? "8px 8px" : "24px 24px",
            opacity: 0.35,
          }}
        />
      </div>
    );
  }

  /* ---------------------- ANIMATED VIDEO OVERLAYS ------------------------- */
  if (presetId.startsWith("vid-")) {
    const phase = isPreview ? 0.35 : t;
    const w = isPreview ? 100 : 1080;
    const h = isPreview ? 100 : 1920;

    if (presetId === "vid-golden-dust" || presetId === "vid-embers" || presetId === "vid-snow") {
      const count = isPreview ? 14 : 36;
      const isSnow = presetId === "vid-snow";
      const isEmber = presetId === "vid-embers";
      return (
        <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
          {Array.from({ length: count }).map((_, i) => {
            const x0 = pseudo(i + 1) * 100;
            const speed = (isSnow ? 14 : isEmber ? 22 : 9) + pseudo(i + 11) * 16;
            const yRaw = isSnow
              ? (pseudo(i + 23) * 100 + phase * speed) % 110 - 5
              : (pseudo(i + 23) * 100 - phase * speed + 500) % 110 - 5;
            const drift = Math.sin(phase * 1.4 + i) * (isSnow ? 3.5 : 2);
            const size = (isPreview ? 2.5 : 10) + pseudo(i + 37) * (isPreview ? 4 : 22);
            const pColor = i % 3 === 0 ? accentColor : color;
            return (
              <span
                key={i}
                style={{
                  position: "absolute",
                  left: `${x0 + drift}%`,
                  top: `${yRaw}%`,
                  width: size,
                  height: size,
                  borderRadius: "50%",
                  background: pColor,
                  boxShadow: isSnow ? undefined : `0 0 ${size * 1.6}px ${pColor}`,
                  opacity: 0.45 + 0.45 * Math.abs(Math.sin(phase * 1.8 + i * 0.7)),
                }}
              />
            );
          })}
        </div>
      );
    }

    if (presetId === "vid-bokeh") {
      const count = isPreview ? 6 : 12;
      return (
        <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
          {Array.from({ length: count }).map((_, i) => {
            const x = pseudo(i + 5) * 90 + Math.sin(phase * 0.55 + i) * 5;
            const y = pseudo(i + 19) * 90 + Math.cos(phase * 0.45 + i * 1.3) * 5;
            const sz = (isPreview ? 18 : 160) + pseudo(i + 41) * (isPreview ? 22 : 240);
            const c = i % 2 === 0 ? color : accentColor;
            return (
              <span
                key={i}
                style={{
                  position: "absolute",
                  left: `${x}%`,
                  top: `${y}%`,
                  width: sz,
                  height: sz,
                  borderRadius: "50%",
                  background: `radial-gradient(circle, ${c}99 0%, ${c}00 72%)`,
                  transform: "translate(-50%, -50%)",
                }}
              />
            );
          })}
        </div>
      );
    }

    if (presetId === "vid-confetti") {
      const count = isPreview ? 16 : 42;
      const palette = [color, accentColor, "#38BDF8", "#34D399", "#FFFFFF"];
      return (
        <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
          {Array.from({ length: count }).map((_, i) => {
            const x = pseudo(i + 3) * 100 + Math.sin(phase * 2.2 + i) * 4;
            const y = (pseudo(i + 17) * 100 + phase * (24 + pseudo(i + 29) * 18)) % 115 - 8;
            const rot = (phase * (140 + pseudo(i + 7) * 160) + i * 33) % 360;
            const cw = isPreview ? 4 : 18;
            const ch = isPreview ? 7 : 34;
            return (
              <span
                key={i}
                style={{
                  position: "absolute",
                  left: `${x}%`,
                  top: `${y}%`,
                  width: cw,
                  height: ch,
                  borderRadius: 3,
                  background: palette[i % palette.length],
                  transform: `rotate(${rot}deg)`,
                  opacity: 0.9,
                }}
              />
            );
          })}
        </div>
      );
    }

    if (presetId === "vid-light-leak") {
      const sx = 20 + 60 * (0.5 + 0.5 * Math.sin(phase * 0.9));
      const sy = 25 + 50 * (0.5 + 0.5 * Math.cos(phase * 0.65));
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            background: `radial-gradient(circle at ${sx}% ${sy}%, ${color}cc 0%, ${accentColor}66 32%, transparent 68%)`,
          }}
        />
      );
    }

    if (presetId === "vid-lens-flare") {
      const sweep = ((phase * 0.45) % 1.6 - 0.3) * 100;
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            background: `linear-gradient(115deg, transparent ${sweep - 18}%, ${accentColor}44 ${sweep - 4}%, ${color}bb ${sweep}%, ${accentColor}44 ${sweep + 5}%, transparent ${sweep + 20}%)`,
          }}
        />
      );
    }

    if (presetId === "vid-aura-wave") {
      const p1 = 25 + Math.sin(phase * 0.7) * 20;
      const p2 = 75 + Math.cos(phase * 0.6) * 20;
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            background: `radial-gradient(circle at ${p1}% 25%, ${color}cc, transparent 58%), radial-gradient(circle at ${p2}% 78%, ${accentColor}cc, transparent 58%), #0B0B14`,
          }}
        />
      );
    }

    if (presetId === "vid-speed-lines") {
      const count = isPreview ? 14 : 28;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="h-full w-full" preserveAspectRatio="none">
          {Array.from({ length: count }).map((_, i) => {
            const ang = ((i / count) * 360 + phase * 18) * (Math.PI / 180);
            const r1 = Math.min(w, h) * (0.28 + pseudo(i + 8) * 0.16);
            const r2 = Math.max(w, h) * 0.85;
            return (
              <line
                key={i}
                x1={w / 2 + Math.cos(ang) * r1}
                y1={h / 2 + Math.sin(ang) * r1}
                x2={w / 2 + Math.cos(ang) * r2}
                y2={h / 2 + Math.sin(ang) * r2}
                stroke={i % 2 === 0 ? color : accentColor}
                strokeWidth={isPreview ? 1.5 : 5 + pseudo(i + 2) * 8}
                opacity={0.45 + 0.35 * pseudo(i + 15)}
              />
            );
          })}
        </svg>
      );
    }

    if (presetId === "vid-neon-grid") {
      const shift = (phase * 45) % 40;
      return (
        <div style={{ width: "100%", height: "100%", position: "relative", overflow: "hidden" }}>
          <div
            style={{
              position: "absolute",
              left: "-20%",
              right: "-20%",
              bottom: 0,
              height: "52%",
              backgroundImage: `linear-gradient(${color}88 1px, transparent 1px), linear-gradient(90deg, ${color}88 1px, transparent 1px)`,
              backgroundSize: isPreview ? "12px 12px" : "80px 80px",
              backgroundPosition: `0px ${shift}px`,
              transform: "perspective(220px) rotateX(60deg)",
              transformOrigin: "bottom center",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: "45%",
              height: isPreview ? 10 : 90,
              background: `linear-gradient(180deg, transparent, ${accentColor}77, transparent)`,
            }}
          />
        </div>
      );
    }

    if (presetId === "vid-film-grain") {
      const ox = (Math.floor(phase * 18) * 37) % 100;
      const oy = (Math.floor(phase * 18) * 53) % 100;
      return (
        <div
          style={{
            width: "100%",
            height: "100%",
            backgroundImage: `radial-gradient(${color}66 1px, transparent 1px), radial-gradient(${accentColor}66 1px, transparent 1px)`,
            backgroundSize: isPreview ? "6px 6px" : "10px 10px",
            backgroundPosition: `${ox}px ${oy}px, ${ox + 3}px ${oy + 4}px`,
          }}
        />
      );
    }

    // vid-scanlines
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundImage: `repeating-linear-gradient(0deg, ${accentColor}88 0px, ${accentColor}88 ${isPreview ? 2 : 4}px, transparent ${isPreview ? 2 : 4}px, transparent ${isPreview ? 5 : 10}px)`,
          backgroundPosition: `0px ${Math.floor(phase * 24) % 10}px`,
        }}
      />
    );
  }

  return null;
}

export function ElementCanvasLayer({
  elements,
  frame,
  fps,
  zIndexMap,
}: {
  elements: ElementOverlayItem[];
  frame: number;
  fps: number;
  zIndexMap?: Map<string, number>;
}) {
  // Unified global layer stack WITHOUT isolated wrapper divs so mix-blend-mode works
  // directly against the main video AND #1 > #2 > #3 > #4 holds across ALL overlays
  // (Subtitles, Brand Logo, Effects, Shapes, Graphics, Photos, Videos, Images, B-Roll, HUD, Skill).
  const googleFontsHref = buildGoogleFontsHref(elements.map((el) => el.fontFamily));

  return (
    <>
      {googleFontsHref && <link rel="stylesheet" href={googleFontsHref} />}
      {elements.map((el, index) => {
        if (frame < el.from || frame > el.to) return null;
        const local = frame - el.from;
        const dur = Math.max(1, el.to - el.from);
        const fadeIn = el.fadeInFrames > 0 ? Math.min(1, local / el.fadeInFrames) : 1;
        const fadeOut = el.fadeOutFrames > 0 ? Math.min(1, (dur - local) / el.fadeOutFrames) : 1;
        const opacity = Math.max(0, Math.min(1, el.opacity * fadeIn * fadeOut));

        const fallbackZ = el.layer === "behind"
          ? Math.max(1, 299 - index)
          : Math.max(351, 399 - index);
        const zIndex = zIndexMap?.get(`el:${el.id}`) ?? fallbackZ;

        if (el.kind === "video") {
          return (
            <div
              key={el.id}
              style={{
                position: "absolute",
                inset: 0,
                opacity,
                mixBlendMode: el.blendMode ?? "screen",
                zIndex,
                pointerEvents: "none",
              }}
            >
              <ElementVisual
                presetId={el.presetId}
                color={el.color}
                accentColor={el.accentColor}
                strokeWidth={el.strokeWidth}
                label={el.label}
                url={el.url}
                frame={frame}
                fps={fps}
              />
            </div>
          );
        }

        return (
          <div
            key={el.id}
            style={{
              position: "absolute",
              left: `${(el.x * 100).toFixed(2)}%`,
              top: `${(el.y * 100).toFixed(2)}%`,
              width: `${(el.scale * 100).toFixed(2)}%`,
              transform: `translate(-50%, -50%) rotate(${el.rotation}deg)`,
              opacity,
              mixBlendMode: el.blendMode ?? "normal",
              zIndex,
              pointerEvents: "none",
            }}
          >
            <ElementVisual
              presetId={el.presetId}
              color={el.color}
              accentColor={el.accentColor}
              strokeWidth={el.strokeWidth}
              label={el.label}
              url={el.url}
              frame={frame}
              fps={fps}
              fontFamily={el.fontFamily}
              fontSize={el.fontSize}
              fontWeight={el.fontWeight}
              textAlign={el.textAlign}
              letterSpacing={el.letterSpacing}
              lineHeight={el.lineHeight}
              textShadow={el.textShadow}
              textBgColor={el.textBgColor}
            />
          </div>
        );
      })}
    </>
  );
}
