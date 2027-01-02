"use client";

import * as React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { EditDoc } from "@/types/edit-doc";
import { getActiveWordLine, MAX_WORDS_PER_LINE, SubtitleRenderer } from "./subtitles";
import { getEffectDefinition } from "./effects/registry";
import { resolveCropAtFrame } from "@/lib/crop-math";
import { SkillArtwork } from "@/components/skills/skill-artwork";
import { ElementCanvasLayer } from "./element-renderer";
import { buildLayerZIndexMap, getLayerZIndex } from "@/lib/layer-order";

export interface ReelCompositionProps {
  doc: EditDoc;
  title: string;
  hookQuote: string;
  videoUrl?: string;
  /** Subtle watermark shown only on Free plan exports. */
  showWatermark?: boolean;
  /** Optional multi-aspect export dimensions (used by root.tsx calculateMetadata). */
  exportWidth?: number;
  exportHeight?: number;
  exportFps?: 30 | 60;
}

/**
 * Multi-aspect Remotion composition driven strictly by EditDoc JSON.
 */
export const ReelComposition: React.FC<ReelCompositionProps> = ({
  doc,
  title,
  videoUrl,
  showWatermark = false,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { trim, words, subtitleStyle, effects, colour, fps } = doc;

  const isOutsideTrim = frame < trim.from || frame >= trim.to;
  const activeSegments = doc.segments && doc.segments.length > 0 ? doc.segments : [trim];
  const isInCutGap =
    !isOutsideTrim && !activeSegments.some((seg) => frame >= seg.from && frame <= seg.to);

  // Evaluate every registered effect strictly from EditDoc JSON
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let fxGrayscale = 0;
  let fxContrast = 1;
  let fxBrightness = 1;

  for (const fx of effects) {
    const def = getEffectDefinition(fx.type);
    const out = def?.evaluate?.(fx, frame, durationInFrames);
    if (!out) continue;

    if (out.transform?.scale !== undefined) scale *= out.transform.scale;
    if (out.transform?.translateX !== undefined) offsetX += out.transform.translateX;
    if (out.transform?.translateY !== undefined) offsetY += out.transform.translateY;

    if (out.filter?.grayscale !== undefined) {
      fxGrayscale = Math.max(fxGrayscale, out.filter.grayscale);
    }
    if (out.filter?.contrast !== undefined) fxContrast *= out.filter.contrast;
    if (out.filter?.brightness !== undefined) fxBrightness *= out.filter.brightness;
  }

  // Blend colour grading toward neutral (Natural) using doc.colour.strength (0–100%)
  const blend = Math.min(1, Math.max(0, colour.strength / 100));
  const lerpNeutral = (val: number, neutral: number) => neutral + (val - neutral) * blend;

  const blendedBrightness = lerpNeutral(colour.brightness, 100);
  const blendedExposure = lerpNeutral(colour.exposure, 0);
  const blendedContrast = lerpNeutral(colour.contrast, 100);
  const blendedSaturation = lerpNeutral(colour.saturation, 100);
  const blendedTemp = lerpNeutral(colour.temperature, 0);

  const brightness = Math.max(0.2, ((blendedBrightness + blendedExposure * 0.7) / 100) * fxBrightness);
  const contrast = Math.max(0.2, (blendedContrast / 100) * fxContrast);
  const saturate = Math.max(0, blendedSaturation / 100);
  const sepia = blendedTemp > 0 ? blendedTemp / 140 : 0;
  const hueRotate = blendedTemp < 0 ? blendedTemp * 0.8 : 0;

  const filterString = [
    `brightness(${brightness.toFixed(2)})`,
    `contrast(${contrast.toFixed(2)})`,
    `saturate(${saturate.toFixed(2)})`,
    fxGrayscale > 0.01 ? `grayscale(${Math.min(1, fxGrayscale).toFixed(2)})` : "",
    sepia > 0.01 ? `sepia(${sepia.toFixed(2)})` : "",
    Math.abs(hueRotate) > 0.1 ? `hue-rotate(${hueRotate.toFixed(1)}deg)` : "",
  ]
    .filter(Boolean)
    .join(" ");

  // Strict max 4 words per line based on current word timestamps
  const activeLine = getActiveWordLine(words, frame, MAX_WORDS_PER_LINE);
  const bilingualLine =
    subtitleStyle.bilingualEnabled && doc.bilingualWords?.length
      ? getActiveWordLine(doc.bilingualWords, frame, 6)
      : [];
  const emphasisSet = new Set(
    (subtitleStyle.emphasisWords ?? []).map((w) => w.trim().toLowerCase()).filter(Boolean)
  );
  const safePositionY = Math.min(78, Math.max(20, subtitleStyle.positionY));

  const orbX = 50 + Math.sin(frame / 36) * 14;
  const orbY = 30 + Math.cos(frame / 48) * 10;

  // Resolve smoothed face-tracking or manual crop identically in preview & export
  const activeCrop = resolveCropAtFrame(doc.crop, frame);
  const combinedScale = scale * activeCrop.zoom;
  const objectPosition = `${(activeCrop.centerX * 100).toFixed(2)}% ${(activeCrop.centerY * 100).toFixed(2)}%`;

  const speechVolume = doc.audioMix?.speechVolume ?? 1;
  const audioTracks = doc.audioTracks ?? [];
  const imageOverlays = doc.imageOverlays ?? [];
  const layerZMap = React.useMemo(() => buildLayerZIndexMap(doc), [doc]);

  // Split effects: background-layer (text-behind-speaker) vs top overlays (flash, progress, keywords)
  const behindSubtitleEffects = effects.filter((fx) => fx.type === "text-behind-speaker");
  const foregroundEffects = effects.filter((fx) => fx.type !== "text-behind-speaker");
  const effectiveVideoUrl =
    doc.bgRemoval?.enabled && doc.bgRemoval.compositedVideoUrl
      ? doc.bgRemoval.compositedVideoUrl
      : videoUrl;
  const transparentSubjectUrl = doc.bgRemoval?.transparentVideoUrl;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0B0B0F",
        fontFamily: "var(--font-space-grotesk), 'Space Grotesk', system-ui, sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Colour-graded & face-tracked / cropped main visual layer */}
      <AbsoluteFill
        style={{
          filter: filterString,
          transform: `translate(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px) scale(${combinedScale.toFixed(4)})`,
          transformOrigin: objectPosition,
        }}
      >
        {effectiveVideoUrl ? (
          <OffthreadVideo
            src={effectiveVideoUrl}
            volume={speechVolume}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition,
            }}
          />
        ) : (
          <>
            <AbsoluteFill
              style={{
                background: `radial-gradient(circle at ${orbX}% ${orbY}%, rgba(255,122,69,0.42) 0%, transparent 48%), radial-gradient(circle at ${100 - orbX}% 72%, rgba(255,61,119,0.34) 0%, transparent 50%), linear-gradient(180deg, #1A1A28 0%, #101018 55%, #0B0B0F 100%)`,
              }}
            />

            <AbsoluteFill
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(255,255,255,0.04) 2px, transparent 2px), linear-gradient(to bottom, rgba(255,255,255,0.04) 2px, transparent 2px)",
                backgroundSize: "96px 96px",
                opacity: 0.65,
              }}
            />
          </>
        )}
      </AbsoluteFill>

      {/* Transparent Foreground Subject Cutout (Bottle / Person) — lets shapes & overlays sit BEHIND the subject */}
      {transparentSubjectUrl && (
        <AbsoluteFill
          style={{
            filter: filterString,
            transform: `translate(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px) scale(${combinedScale.toFixed(4)})`,
            transformOrigin: objectPosition,
            zIndex: getLayerZIndex(layerZMap, "sys:subject", 420),
            pointerEvents: "none",
          }}
        >
          <OffthreadVideo
            src={transparentSubjectUrl}
            muted
            transparent
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition,
            }}
          />
        </AbsoluteFill>
      )}

      {/* Text-behind-speaker effect layer (giant text + MediaPipe person cutout above it) */}
      {behindSubtitleEffects.map((fx) => {
        const def = getEffectDefinition(fx.type);
        const Overlay = def?.Overlay;
        if (!Overlay) return null;
        return (
          <Overlay
            key={fx.id}
            effect={fx}
            frame={frame}
            totalFrames={durationInFrames}
            fps={fps}
          />
        );
      })}

      {/* Top HUD */}
      <div
        style={{
          position: "absolute",
          top: 64,
          left: 56,
          right: 56,
          zIndex: getLayerZIndex(layerZMap, "sys:hud", 300),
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

      {/* Live Subtitle Style Component inside 9:16 safe margins, max 4 words/line */}
      {activeLine.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: 72,
            right: 112,
            top: `${safePositionY}%`,
            transform: "translateY(-50%)",
            zIndex: getLayerZIndex(layerZMap, "sys:subtitles", 400),
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            gap: 14,
          }}
        >
          <SubtitleRenderer words={activeLine} frame={frame} style={subtitleStyle} />
          {emphasisSet.size > 0 &&
            activeLine.some((w) =>
              emphasisSet.has(w.text.toLowerCase().replace(/[^a-z0-9]/gi, ""))
            ) && (
              <div
                style={{
                  padding: "6px 18px",
                  borderRadius: 999,
                  background: subtitleStyle.accentColor,
                  color: "#0B0B0F",
                  fontSize: 24,
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  boxShadow: "0 8px 26px rgba(0,0,0,0.4)",
                }}
              >
                {activeLine
                  .filter((w) =>
                    emphasisSet.has(w.text.toLowerCase().replace(/[^a-z0-9]/gi, ""))
                  )
                  .map((w) => w.text)
                  .join(" • ")}
              </div>
            )}
          {bilingualLine.length > 0 && (
            <div
              style={{
                padding: "10px 24px",
                borderRadius: 16,
                background: "rgba(11,11,15,0.78)",
                border: "2px solid rgba(255,255,255,0.16)",
                color: "#F4F4F6",
                fontSize: Math.max(26, Math.round(subtitleStyle.fontSize * 0.48)),
                fontWeight: 600,
                textAlign: "center",
                lineHeight: 1.25,
                maxWidth: "92%",
                backdropFilter: "blur(8px)",
              }}
            >
              {bilingualLine.map((w) => w.text).join(" ")}
            </div>
          )}
        </div>
      )}

      {/* Registry-driven Effect Overlays (flash-transition, keyword-stack, progress-bar, etc.) */}
      {foregroundEffects.map((fx) => {
        const def = getEffectDefinition(fx.type);
        const Overlay = def?.Overlay;
        if (!Overlay) return null;
        return (
          <div
            key={fx.id}
            style={{
              position: "absolute",
              inset: 0,
              zIndex: getLayerZIndex(layerZMap, `fx:${fx.id}`, 340),
              pointerEvents: "none",
            }}
          >
            <Overlay
              effect={fx}
              frame={frame}
              totalFrames={durationInFrames}
              fps={fps}
            />
          </div>
        );
      })}

      {/* Uploaded Image Overlays & AI B-Roll with optional Ken Burns motion */}
      {imageOverlays.map((img) => {
        if (!img.url || frame < img.from || frame > img.to) return null;
        const local = frame - img.from;
        const dur = Math.max(1, img.to - img.from);
        const progress = Math.max(0, Math.min(1, local / dur));
        const fadeIn = img.fadeInFrames > 0 ? Math.min(1, local / img.fadeInFrames) : 1;
        const fadeOut = img.fadeOutFrames > 0 ? Math.min(1, (dur - local) / img.fadeOutFrames) : 1;
        const computedOpacity = Math.max(0, Math.min(1, img.opacity * fadeIn * fadeOut));

        let kbScale = 1;
        let kbX = 0;
        if (img.kenBurns === "zoom-in") kbScale = 1 + progress * 0.14;
        else if (img.kenBurns === "zoom-out") kbScale = 1.14 - progress * 0.14;
        else if (img.kenBurns === "pan-left") {
          kbScale = 1.12;
          kbX = (0.5 - progress) * 28;
        } else if (img.kenBurns === "pan-right") {
          kbScale = 1.12;
          kbX = (progress - 0.5) * 28;
        }

        return (
          <div
            key={img.id}
            style={{
              position: "absolute",
              left: `${(img.x * 100).toFixed(2)}%`,
              top: `${(img.y * 100).toFixed(2)}%`,
              width: `${(img.scale * 100).toFixed(2)}%`,
              transform: "translate(-50%, -50%)",
              opacity: computedOpacity,
              zIndex: getLayerZIndex(layerZMap, `img:${img.id}`, 350),
              pointerEvents: "none",
              borderRadius: 20,
              overflow: "hidden",
              boxShadow: img.brollLabel ? "0 20px 56px rgba(0,0,0,0.45)" : undefined,
              border: img.brollLabel ? "2px solid rgba(255,255,255,0.18)" : undefined,
            }}
          >
            <Img
              src={img.url}
              style={{
                width: "100%",
                height: "auto",
                display: "block",
                transform: `translateX(${kbX.toFixed(1)}px) scale(${kbScale.toFixed(3)})`,
                transformOrigin: "center center",
              }}
            />
          </div>
        );
      })}

      {/* Canva-style Elements (Shapes, Graphics, Photo Backdrops & Motion Video Overlays) */}
      {(doc.elements ?? []).length > 0 && (
        <ElementCanvasLayer
          elements={doc.elements ?? []}
          frame={frame}
          fps={fps}
          zIndexMap={layerZMap}
        />
      )}

      {/* Brand Kit Watermark Logo & Intro / Outro Card */}
      {doc.brandOverlay?.logoUrl && (
        <Img
          src={doc.brandOverlay.logoUrl}
          style={{
            position: "absolute",
            left: `${(doc.brandOverlay.x * 100).toFixed(2)}%`,
            top: `${(doc.brandOverlay.y * 100).toFixed(2)}%`,
            width: `${(doc.brandOverlay.scale * 100).toFixed(2)}%`,
            height: "auto",
            transform: "translate(-50%, -50%)",
            opacity: Math.max(0.1, Math.min(1, doc.brandOverlay.opacity)),
            zIndex: getLayerZIndex(layerZMap, "sys:brand-logo", 450),
            pointerEvents: "none",
            borderRadius: 12,
          }}
        />
      )}
      {doc.brandOverlay?.introText && frame <= trim.from + fps * 2 && (
        <div
          style={{
            position: "absolute",
            top: 150,
            left: "50%",
            transform: "translateX(-50%)",
            padding: "12px 28px",
            borderRadius: 999,
            background: doc.brandOverlay.primaryColor || "#FF7A45",
            color: "#FFFFFF",
            fontSize: 30,
            fontWeight: 700,
            zIndex: 460,
            boxShadow: "0 14px 36px rgba(0,0,0,0.45)",
            whiteSpace: "nowrap",
          }}
        >
          {doc.brandOverlay.introText}
        </div>
      )}
      {doc.brandOverlay?.outroText && frame >= Math.max(trim.from, trim.to - fps * 2.5) && (
        <div
          style={{
            position: "absolute",
            bottom: 140,
            left: "50%",
            transform: "translateX(-50%)",
            padding: "14px 32px",
            borderRadius: 999,
            background: doc.brandOverlay.accentColor || "#FF3D77",
            color: "#FFFFFF",
            fontSize: 32,
            fontWeight: 700,
            zIndex: 460,
            boxShadow: "0 14px 36px rgba(0,0,0,0.45)",
            whiteSpace: "nowrap",
          }}
        >
          {doc.brandOverlay.outroText}
        </div>
      )}

      {/* Uploaded Music & SFX Audio Tracks with Fade & Auto-Ducking under speech */}
      {audioTracks.map((track) => {
        if (!track.url || track.to <= track.from) return null;
        const trackDuration = Math.max(1, track.to - track.from);

        return (
          <Sequence key={track.id} from={track.from} durationInFrames={trackDuration}>
            <Audio
              src={track.url}
              loop={track.assetId.startsWith("builtin-music:")}
              volume={(localFrame) => {
                const absFrame = track.from + localFrame;
                const fadeIn =
                  track.fadeInFrames > 0
                    ? Math.min(1, localFrame / track.fadeInFrames)
                    : 1;
                const fadeOut =
                  track.fadeOutFrames > 0
                    ? Math.min(1, (trackDuration - localFrame) / track.fadeOutFrames)
                    : 1;

                // Auto-duck slightly around active speech word timestamps (3-frame buffer)
                const isSpeaking =
                  track.autoDuck &&
                  words.some((w) => absFrame >= w.from - 3 && absFrame <= w.to + 3);
                const duckGain = isSpeaking ? track.duckLevel : 1;

                return Math.max(0, track.volume * fadeIn * fadeOut * duckGain);
              }}
            />
          </Sequence>
        );
      })}

      {/* Premium Skill Artwork Overlay (matches /skills gallery & MP4 export identically) */}
      {doc.skillOverlay && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: getLayerZIndex(layerZMap, "sys:skill", 18),
            pointerEvents: "none",
          }}
        >
          <SkillArtwork skillId={doc.skillOverlay} frame={frame} />
        </div>
      )}

      {/* Free-tier subtle watermark (removed automatically for Pro exports) */}
      {showWatermark && (
        <div
          style={{
            position: "absolute",
            left: 44,
            bottom: 48,
            zIndex: 550,
            padding: "8px 18px",
            borderRadius: 999,
            background: "rgba(11,11,15,0.72)",
            border: "1px solid rgba(255,255,255,0.22)",
            color: "rgba(244,244,246,0.92)",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "0.02em",
            backdropFilter: "blur(6px)",
            pointerEvents: "none",
          }}
        >
          Made with ReelCraft
        </div>
      )}

      {/* Outside Trim / Removed Segment overlay */}
      {(isOutsideTrim || isInCutGap) && (
        <AbsoluteFill
          style={{
            background: "rgba(11,11,15,0.68)",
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
            {isInCutGap ? "Removed Segment" : "Outside Trim Range"}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
