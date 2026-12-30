"use client";

import * as React from "react";

interface SkillArtworkProps {
  skillId?: string | null;
  /** Optional Remotion frame number for deterministic frame-accurate motion & export. */
  frame?: number;
}

/**
 * Shared visual artwork overlay for all 12 ReelCraft Skills.
 * Used identically in `/skills` previews, `/#skills`, live `@remotion/player`,
 * and server-side `1080×1920` MP4 export.
 */
export function SkillArtwork({ skillId, frame = 0 }: SkillArtworkProps) {
  if (!skillId) return null;

  const t = frame / 30;
  const driftY = Math.sin(t * 1.4) * 8;
  const driftX = Math.cos(t * 1.1) * 5;
  const pulse = 0.94 + Math.sin(t * 2.2) * 0.06;

  switch (skillId) {
    case "dusk-garden":
      return (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "radial-gradient(ellipse at top, rgba(251,146,60,0.28), transparent 64%)",
            }}
          />
          <svg
            viewBox="0 0 300 420"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              transform: `translate(${driftX.toFixed(1)}px, ${driftY.toFixed(1)}px) scale(${(1.01 + Math.sin(t * 0.9) * 0.025).toFixed(3)})`,
            }}
          >
            {[
              { cx: 52, cy: 78, r: 28, c: "#F4A2B8", s: 1 },
              { cx: 148, cy: 52, r: 34, c: "#FBBF24", s: -1 },
              { cx: 245, cy: 96, r: 30, c: "#FB7185", s: 1 },
              { cx: 26, cy: 175, r: 24, c: "#E879F9", s: -1 },
              { cx: 268, cy: 196, r: 26, c: "#F97316", s: 1 },
              { cx: 92, cy: 128, r: 20, c: "#FDE68A", s: 1 },
              { cx: 206, cy: 138, r: 22, c: "#FCA5A5", s: -1 },
              { cx: 48, cy: 268, r: 18, c: "#FBCFE8", s: 1 },
              { cx: 256, cy: 274, r: 20, c: "#FDBA74", s: -1 },
            ].map((b, i) => (
              <g
                key={i}
                transform={`translate(${b.cx} ${b.cy + Math.sin(t * 1.2 + i) * 4}) rotate(${(t * 8 * b.s + i * 18).toFixed(1)})`}
                opacity={0.88}
              >
                {Array.from({ length: 8 }).map((_, p) => (
                  <ellipse
                    key={p}
                    cx="0"
                    cy={-b.r * 0.45}
                    rx={b.r * 0.3}
                    ry={b.r * 0.56}
                    fill={b.c}
                    opacity={0.78}
                    transform={`rotate(${p * 45})`}
                  />
                ))}
                <circle r={b.r * 0.24} fill="#FEF3C7" opacity={0.92} />
              </g>
            ))}
          </svg>
        </div>
      );

    case "film-slip": {
      const flicker = 0.35 + ((Math.sin(frame * 1.7) + 1) / 2) * 0.32;
      const shift = Math.sin(frame * 0.65) * 2.5;
      return (
        <div
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}
        >
          <span
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${(14 + shift).toFixed(1)}%`,
              width: 1,
              background: `rgba(255,255,255,${flicker.toFixed(2)})`,
            }}
          />
          <span
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${(29 - shift * 0.6).toFixed(1)}%`,
              width: 1.5,
              background: `rgba(255,255,255,${(flicker * 0.72).toFixed(2)})`,
            }}
          />
          <span
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: "63%",
              width: 1,
              background: `rgba(255,255,255,${(flicker * 0.55).toFixed(2)})`,
            }}
          />
          <span
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${(84 + shift * 0.8).toFixed(1)}%`,
              width: 1.5,
              background: `rgba(255,255,255,${(flicker * 0.85).toFixed(2)})`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "radial-gradient(circle at center, transparent 40%, rgba(0,0,0,0.6) 100%)",
            }}
          />
        </div>
      );
    }

    case "liquid-melt":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 300 420"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
            transform: `scale(${(1 + Math.sin(t * 1.5) * 0.03).toFixed(3)})`,
          }}
        >
          <path
            d={`M-20,-10 C40,${20 + driftY} 75,15 100,60 C120,95 60,150 20,125 C-25,95 -40,40 -20,-10 Z`}
            fill="#FF2E63"
            opacity={0.9}
          />
          <path
            d={`M150,-20 C220,-10 310,${15 - driftY} 320,95 C305,145 245,135 220,90 C190,45 120,25 150,-20 Z`}
            fill="#FF3D77"
            opacity={0.86}
          />
          <ellipse
            cx={132 + driftX}
            cy={112 - driftY * 0.5}
            rx="22"
            ry="11"
            fill="#FB7185"
            transform={`rotate(${(-24 + driftX * 1.5).toFixed(1)} 132 112)`}
            opacity={0.92}
          />
          <path
            d={`M235,${190 + driftY * 0.6} C285,175 330,225 325,310 C320,385 270,435 220,425 C215,355 200,255 235,190 Z`}
            fill="#F43F5E"
            opacity={0.88}
          />
          <path
            d={`M-15,${240 - driftY * 0.5} C30,260 40,340 20,430 L-25,430 Z`}
            fill="#FF3D77"
            opacity={0.78}
          />
        </svg>
      );

    case "gold-portrait":
      return (
        <div
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}
        >
          <svg
            viewBox="0 0 300 420"
            preserveAspectRatio="none"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
          >
            <path
              d="M0,0 L300,0 L300,420 L0,420 Z M34,352 L266,352 L266,158 C266,102 206,92 150,46 C94,92 34,102 34,158 Z"
              fill="#0E4A36"
              fillRule="evenodd"
            />
            {[-75, -50, -25, 0, 25, 50, 75].map((deg, idx) => (
              <ellipse
                key={idx}
                cx="150"
                cy="42"
                rx="13"
                ry="32"
                fill="#D4A43C"
                stroke="#7A5610"
                strokeWidth="1.5"
                opacity={0.9 + Math.sin(t * 2 + idx) * 0.08}
                transform={`rotate(${deg} 150 112)`}
              />
            ))}
            <path
              d="M34,352 L266,352 L266,158 C266,102 206,92 150,46 C94,92 34,102 34,158 Z"
              fill="none"
              stroke="#EAB308"
              strokeWidth="6"
            />
            <path
              d="M40,346 L260,346 L260,161 C260,108 203,98 150,54 C97,98 40,108 40,161 Z"
              fill="none"
              stroke="#FEF08A"
              strokeWidth="1.5"
            />
            {[
              [48, 388], [98, 388], [150, 388], [202, 388], [252, 388],
              [34, 34], [266, 34], [26, 78], [274, 78],
            ].map(([x, y], i) => (
              <text key={i} x={x} y={y} fill="#D4A43C" fontSize="14" textAnchor="middle" opacity="0.82">
                +
              </text>
            ))}
          </svg>
        </div>
      );

    case "royal-mandala":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 300 420"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        >
          <rect width="300" height="420" fill="#0B3E31" opacity="0.34" />
          <g
            transform={`translate(150 142) rotate(${(t * 10).toFixed(1)})`}
            fill="none"
            stroke="#EAB308"
            opacity="0.74"
          >
            <circle r="118" strokeWidth="1.2" strokeDasharray="4 4" />
            <circle r="92" strokeWidth="1.5" />
            <circle r="64" strokeWidth="1" />
            {Array.from({ length: 16 }).map((_, i) => (
              <ellipse
                key={i}
                cx="0"
                cy="-96"
                rx="11"
                ry="26"
                strokeWidth="1.3"
                transform={`rotate(${i * 22.5})`}
              />
            ))}
          </g>
        </svg>
      );

    case "warm-studio":
      return (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: `radial-gradient(ellipse at ${(82 + driftX * 1.4).toFixed(1)}% ${(12 + driftY * 0.6).toFixed(1)}%, rgba(251,146,60,0.38), transparent 62%)`,
          }}
        />
      );

    case "marker-note":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 300 420"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
            transform: `translateY(${(driftY * 0.3).toFixed(1)}px)`,
          }}
        >
          <text
            x="24"
            y="78"
            fill="#FFFFFF"
            fontSize="26"
            fontWeight="700"
            fontFamily="Georgia, serif"
            transform="rotate(-5 24 78)"
          >
            wait for
          </text>
          <text
            x="26"
            y="110"
            fill="#FFFFFF"
            fontSize="26"
            fontWeight="700"
            fontFamily="Georgia, serif"
            transform="rotate(-5 26 110)"
          >
            the hook
          </text>
          <path
            d="M28,124 C78,118 128,112 178,108"
            stroke="#FACC15"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M95,134 C82,160 88,186 114,200 M114,200 L100,198 M114,200 L108,185"
            stroke="#FACC15"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      );

    case "solar-invert":
      return (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background:
              "radial-gradient(circle at center, rgba(56,189,248,0.26), transparent 72%)",
            mixBlendMode: "screen",
          }}
        />
      );

    case "punch-breathe":
      return (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background:
              "radial-gradient(circle at center, transparent 42%, rgba(0,0,0,0.65) 100%)",
            opacity: pulse,
          }}
        />
      );

    case "billboard-word":
      return (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: "10%",
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
            overflow: "hidden",
          }}
        >
          <span
            style={{
              fontWeight: 900,
              fontSize: 84,
              letterSpacing: "-0.06em",
              color: "rgba(255,255,255,0.26)",
              textTransform: "uppercase",
              transform: `scale(${(1 + Math.sin(t * 1.4) * 0.03).toFixed(3)})`,
            }}
          >
            HOOK
          </span>
        </div>
      );

    case "retro-scan":
      return (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            opacity: 0.42,
            backgroundImage:
              "repeating-linear-gradient(to bottom, rgba(0,0,0,0.48) 0px, rgba(0,0,0,0.48) 2px, transparent 2px, transparent 5px)",
            backgroundPositionY: `${(frame * 0.6) % 5}px`,
          }}
        />
      );

    case "cinema-bars":
      return (
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "13%", background: "#000" }} />
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "13%", background: "#000" }} />
        </div>
      );

    default:
      return null;
  }
}

export function getSkillImageFilter(skillId?: string | null): string {
  switch (skillId) {
    case "film-slip":
      return "grayscale(1) contrast(1.42) brightness(0.92)";
    case "solar-invert":
      return "invert(0.95) hue-rotate(175deg) contrast(1.22)";
    case "warm-studio":
      return "brightness(1.06) contrast(1.08) saturate(1.2) sepia(0.18)";
    case "dusk-garden":
      return "brightness(1.02) contrast(1.08) saturate(1.16) sepia(0.14)";
    case "gold-portrait":
    case "royal-mandala":
      return "contrast(1.1) saturate(1.08)";
    case "retro-scan":
      return "contrast(1.15) saturate(0.82) sepia(0.16)";
    case "cinema-bars":
      return "contrast(1.2) saturate(1.15) brightness(0.95)";
    case "punch-breathe":
      return "contrast(1.18) saturate(1.3)";
    default:
      return "none";
  }
}
