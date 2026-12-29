"use client";

import * as React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import type { EffectDefinition, EffectOverlayProps } from "./types";

function localEnv(frame: number, from: number, to: number) {
  const local = frame - from;
  const dur = Math.max(1, to - from);
  const progress = Math.min(1, Math.max(0, local / dur));
  return { local, dur, progress };
}

/* ========================= BATCH E1 (8–12) ========================= */

export const shakeImpactEffect: EffectDefinition = {
  type: "shake-impact",
  label: "Impact Shake",
  category: "Motion",
  description: "Punchy decaying camera rattle on heavy beats",
  color: "#F97316",
  defaultDurationFrames: 24,
  defaultParams: { amplitude: 18 },
  paramsSchema: [{ kind: "number", key: "amplitude", label: "Amount", min: 4, max: 36, step: 2, unit: "px" }],
  evaluate: (fx, frame) => {
    if (frame < fx.from || frame > fx.to) return {};
    const { progress } = localEnv(frame, fx.from, fx.to);
    const decay = 1 - progress;
    const amp = Number(fx.params.amplitude ?? 18) * decay;
    return { transform: { translateX: Math.sin(frame * 2.4) * amp, translateY: Math.cos(frame * 3.1) * amp * 0.7 } };
  },
};

export const zoomOutRevealEffect: EffectDefinition = {
  type: "zoom-out-reveal",
  label: "Zoom Out Reveal",
  category: "Zoom",
  description: "Starts tight and smoothly pulls back to full frame",
  color: "#FB923C",
  defaultDurationFrames: 60,
  defaultParams: { startScale: 1.28 },
  paramsSchema: [{ kind: "number", key: "startScale", label: "Start Scale", min: 1.08, max: 1.6, step: 0.02, unit: "×" }],
  evaluate: (fx, frame) => {
    if (frame < fx.from || frame > fx.to) return {};
    const { progress } = localEnv(frame, fx.from, fx.to);
    const startScale = Number(fx.params.startScale ?? 1.28);
    return { transform: { scale: interpolate(progress, [0, 1], [startScale, 1]) } };
  },
};

export const handheldDriftEffect: EffectDefinition = {
  type: "handheld-drift",
  label: "Handheld Drift",
  category: "Motion",
  description: "Subtle organic breathing camera motion",
  color: "#FDBA74",
  defaultDurationFrames: 180,
  defaultParams: { amount: 10 },
  paramsSchema: [{ kind: "number", key: "amount", label: "Drift", min: 2, max: 24, step: 1, unit: "px" }],
  evaluate: (fx, frame) => {
    if (frame < fx.from || frame > fx.to) return {};
    const amt = Number(fx.params.amount ?? 10);
    return {
      transform: {
        scale: 1.04,
        translateX: Math.sin(frame / 22) * amt,
        translateY: Math.cos(frame / 29) * amt * 0.7,
      },
    };
  },
};

export const whipPanLeftEffect: EffectDefinition = {
  type: "whip-pan-left",
  label: "Whip Pan Left",
  category: "Transition",
  description: "Fast directional swipe entry from the right",
  color: "#38BDF8",
  defaultDurationFrames: 18,
  defaultParams: { distance: 180 },
  paramsSchema: [{ kind: "number", key: "distance", label: "Distance", min: 60, max: 360, step: 10, unit: "px" }],
  evaluate: (fx, frame) => {
    if (frame < fx.from || frame > fx.to) return {};
    const { progress } = localEnv(frame, fx.from, fx.to);
    const dist = Number(fx.params.distance ?? 180);
    const tx = interpolate(progress, [0, 0.5, 1], [dist, 0, 0]);
    return { transform: { translateX: tx, scale: 1.08 } };
  },
};

export const whipPanRightEffect: EffectDefinition = {
  type: "whip-pan-right",
  label: "Whip Pan Right",
  category: "Transition",
  description: "Fast directional swipe entry from the left",
  color: "#0EA5E9",
  defaultDurationFrames: 18,
  defaultParams: { distance: 180 },
  paramsSchema: [{ kind: "number", key: "distance", label: "Distance", min: 60, max: 360, step: 10, unit: "px" }],
  evaluate: (fx, frame) => {
    if (frame < fx.from || frame > fx.to) return {};
    const { progress } = localEnv(frame, fx.from, fx.to);
    const dist = Number(fx.params.distance ?? 180);
    const tx = interpolate(progress, [0, 0.5, 1], [-dist, 0, 0]);
    return { transform: { translateX: tx, scale: 1.08 } };
  },
};

/* ========================= BATCH E2 (13–17) ========================= */

const DipBlackOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const { progress } = localEnv(frame, effect.from, effect.to);
  const opacity = interpolate(progress, [0, 0.5, 1], [0, Number(effect.params.opacity ?? 1), 0]);
  return <AbsoluteFill style={{ backgroundColor: "#000000", opacity, pointerEvents: "none" }} />;
};

export const dipToBlackEffect: EffectDefinition = {
  type: "dip-to-black",
  label: "Dip to Black",
  category: "Transition",
  description: "Smooth cinematic fade through black",
  color: "#64748B",
  defaultDurationFrames: 24,
  defaultParams: { opacity: 1 },
  paramsSchema: [{ kind: "number", key: "opacity", label: "Depth", min: 0.3, max: 1, step: 0.05 }],
  Overlay: DipBlackOverlay,
};

const DipWhiteOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const { progress } = localEnv(frame, effect.from, effect.to);
  const opacity = interpolate(progress, [0, 0.5, 1], [0, Number(effect.params.opacity ?? 0.92), 0]);
  return <AbsoluteFill style={{ backgroundColor: "#FFFFFF", opacity, pointerEvents: "none" }} />;
};

export const dipToWhiteEffect: EffectDefinition = {
  type: "dip-to-white",
  label: "Dip to White",
  category: "Transition",
  description: "Clean bright fade between scenes",
  color: "#E2E8F0",
  defaultDurationFrames: 24,
  defaultParams: { opacity: 0.92 },
  paramsSchema: [{ kind: "number", key: "opacity", label: "Peak", min: 0.3, max: 1, step: 0.05 }],
  Overlay: DipWhiteOverlay,
};

const IrisRevealOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const { progress } = localEnv(frame, effect.from, effect.to);
  const r = interpolate(progress, [0, 1], [12, 120]);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 50%, transparent ${r}%, #0B0B0F ${r + 12}%)`,
        pointerEvents: "none",
      }}
    />
  );
};

export const irisRevealEffect: EffectDefinition = {
  type: "iris-reveal",
  label: "Iris Reveal",
  category: "Transition",
  description: "Circular spotlight opening reveal",
  color: "#60A5FA",
  defaultDurationFrames: 28,
  defaultParams: {},
  paramsSchema: [],
  Overlay: IrisRevealOverlay,
};

const SlideUpOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const { progress } = localEnv(frame, effect.from, effect.to);
  const translateY = interpolate(progress, [0, 1], [0, -105]);
  return (
    <AbsoluteFill
      style={{
        background: String(effect.params.color ?? "#0B0B0F"),
        transform: `translateY(${translateY}%)`,
        pointerEvents: "none",
      }}
    />
  );
};

export const slideUpRevealEffect: EffectDefinition = {
  type: "slide-up-reveal",
  label: "Slide Up Wipe",
  category: "Transition",
  description: "Vertical curtain wipe revealing the clip",
  color: "#818CF8",
  defaultDurationFrames: 20,
  defaultParams: { color: "#0B0B0F" },
  paramsSchema: [{ kind: "color", key: "color", label: "Wipe Colour" }],
  Overlay: SlideUpOverlay,
};

const BlurFocusOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const { progress } = localEnv(frame, effect.from, effect.to);
  const px = interpolate(progress, [0, 1], [Number(effect.params.blur ?? 18), 0]);
  return (
    <AbsoluteFill
      style={{
        backdropFilter: `blur(${px.toFixed(1)}px)`,
        WebkitBackdropFilter: `blur(${px.toFixed(1)}px)`,
        pointerEvents: "none",
      }}
    />
  );
};

export const blurFocusPullEffect: EffectDefinition = {
  type: "blur-focus-pull",
  label: "Focus Pull Blur",
  category: "Light & Glow",
  description: "Smooth cinematic lens rack-focus into sharp",
  color: "#C084FC",
  defaultDurationFrames: 28,
  defaultParams: { blur: 18 },
  paramsSchema: [{ kind: "number", key: "blur", label: "Blur Radius", min: 4, max: 32, step: 2, unit: "px" }],
  Overlay: BlurFocusOverlay,
};

/* ========================= BATCH E3 (18–22) ========================= */

const VignettePulseOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const strength = Number(effect.params.strength ?? 0.6);
  const pulse = 0.8 + Math.sin(frame / 12) * 0.2;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 48%, transparent 38%, rgba(0,0,0,${(strength * pulse).toFixed(2)}) 100%)`,
        pointerEvents: "none",
      }}
    />
  );
};

export const vignettePulseEffect: EffectDefinition = {
  type: "vignette-pulse",
  label: "Vignette Pulse",
  category: "Light & Glow",
  description: "Breathing dark edge vignette focus",
  color: "#A855F7",
  defaultDurationFrames: 150,
  defaultParams: { strength: 0.6 },
  paramsSchema: [{ kind: "number", key: "strength", label: "Strength", min: 0.2, max: 0.95, step: 0.05 }],
  Overlay: VignettePulseOverlay,
};

const WarmFlareOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const { progress } = localEnv(frame, effect.from, effect.to);
  const opacity = interpolate(progress, [0, 0.5, 1], [0, Number(effect.params.strength ?? 0.55), 0]);
  const x = interpolate(progress, [0, 1], [15, 85]);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${x}% 28%, rgba(255,122,69,0.9), rgba(255,61,119,0.4) 38%, transparent 70%)`,
        opacity,
        mixBlendMode: "screen",
        pointerEvents: "none",
      }}
    />
  );
};

export const warmFlareEffect: EffectDefinition = {
  type: "warm-flare",
  label: "Warm Light Leak",
  category: "Light & Glow",
  description: "Sweeping sunset film burn leak across frame",
  color: "#FF7A45",
  defaultDurationFrames: 42,
  defaultParams: { strength: 0.55 },
  paramsSchema: [{ kind: "number", key: "strength", label: "Intensity", min: 0.15, max: 0.95, step: 0.05 }],
  Overlay: WarmFlareOverlay,
};

const RgbSplitOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const shift = Math.sin(frame * 1.7) * Number(effect.params.amount ?? 12);
  return (
    <AbsoluteFill
      style={{
        boxShadow: `inset ${shift.toFixed(1)}px 0 0 rgba(255,61,119,0.35), inset ${(-shift).toFixed(1)}px 0 0 rgba(34,211,238,0.35)`,
        mixBlendMode: "screen",
        pointerEvents: "none",
      }}
    />
  );
};

export const rgbSplitEffect: EffectDefinition = {
  type: "rgb-split",
  label: "RGB Split Glitch",
  category: "Retro",
  description: "Chromatic red/cyan analog edge glitch",
  color: "#22D3EE",
  defaultDurationFrames: 28,
  defaultParams: { amount: 16 },
  paramsSchema: [{ kind: "number", key: "amount", label: "Shift", min: 4, max: 32, step: 2, unit: "px" }],
  Overlay: RgbSplitOverlay,
};

const ScanlinesOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const opacity = Number(effect.params.opacity ?? 0.28);
  return (
    <AbsoluteFill
      style={{
        backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,0.6) 0px, rgba(0,0,0,0.6) 3px, transparent 3px, transparent 8px)",
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};

export const scanlinesEffect: EffectDefinition = {
  type: "scanlines",
  label: "CRT Scanlines",
  category: "Retro",
  description: "Classic horizontal broadcast monitor lines",
  color: "#06B6D4",
  defaultDurationFrames: 180,
  defaultParams: { opacity: 0.28 },
  paramsSchema: [{ kind: "number", key: "opacity", label: "Opacity", min: 0.08, max: 0.65, step: 0.04 }],
  Overlay: ScanlinesOverlay,
};

const FilmGrainOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const opacity = Number(effect.params.opacity ?? 0.2);
  const offset = (frame * 17) % 100;
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `radial-gradient(rgba(255,255,255,0.22) 1px, transparent 0), radial-gradient(rgba(255,255,255,0.12) 1px, transparent 0)`,
        backgroundSize: "18px 18px",
        backgroundPosition: `${offset}px ${offset * 0.7}px, ${offset * 0.4}px ${offset}px`,
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};

export const filmGrainEffect: EffectDefinition = {
  type: "film-grain",
  label: "Cinema Grain",
  category: "Retro",
  description: "Subtle animated 35mm organic film texture",
  color: "#A8A29E",
  defaultDurationFrames: 240,
  defaultParams: { opacity: 0.2 },
  paramsSchema: [{ kind: "number", key: "opacity", label: "Grain", min: 0.05, max: 0.55, step: 0.05 }],
  Overlay: FilmGrainOverlay,
};

/* ========================= BATCH E4 (23–27) ========================= */

const LetterboxOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const size = Number(effect.params.height ?? 140);
  return (
    <>
      <div style={{ position: "absolute", inset: "0 0 auto 0", height: size, background: "#000", pointerEvents: "none" }} />
      <div style={{ position: "absolute", inset: "auto 0 0 0", height: size, background: "#000", pointerEvents: "none" }} />
    </>
  );
};

export const letterboxBarsEffect: EffectDefinition = {
  type: "letterbox-bars",
  label: "Cinema Bars",
  category: "Graphics",
  description: "Anamorphic top & bottom film bars",
  color: "#71717A",
  defaultDurationFrames: 180,
  defaultParams: { height: 140 },
  paramsSchema: [{ kind: "number", key: "height", label: "Bar Height", min: 60, max: 280, step: 10, unit: "px" }],
  Overlay: LetterboxOverlay,
};

const FrameBorderOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const color = String(effect.params.color ?? "#FF7A45");
  const thickness = Number(effect.params.thickness ?? 14);
  return (
    <div
      style={{
        position: "absolute",
        inset: 28,
        borderRadius: 42,
        border: `${thickness}px solid ${color}`,
        boxShadow: `0 0 36px ${color}66`,
        pointerEvents: "none",
      }}
    />
  );
};

export const frameBorderEffect: EffectDefinition = {
  type: "frame-border",
  label: "Accent Frame",
  category: "Graphics",
  description: "Clean glowing inner rounded frame border",
  color: "#FF3D77",
  defaultDurationFrames: 240,
  defaultParams: { color: "#FF7A45", thickness: 14 },
  paramsSchema: [
    { kind: "number", key: "thickness", label: "Thickness", min: 4, max: 28, step: 2, unit: "px" },
    { kind: "color", key: "color", label: "Border Colour" },
  ],
  Overlay: FrameBorderOverlay,
};

const LowerThirdOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const label = String(effect.params.label ?? "Speaker Name");
  const color = String(effect.params.color ?? "#FF7A45");
  const { local } = localEnv(frame, effect.from, effect.to);
  const tx = interpolate(local, [0, 10], [-40, 0], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 68, bottom: 260, transform: `translateX(${tx}px)`, display: "inline-flex", alignItems: "center", borderRadius: 16, overflow: "hidden", boxShadow: "0 12px 32px rgba(0,0,0,0.5)", pointerEvents: "none" }}>
      <span style={{ alignSelf: "stretch", width: 14, background: color }} />
      <span style={{ padding: "18px 30px", background: "rgba(11,11,15,0.88)", color: "#FFF", fontSize: 38, fontWeight: 700 }}>{label}</span>
    </div>
  );
};

export const lowerThirdTagEffect: EffectDefinition = {
  type: "lower-third-tag",
  label: "Lower Third Tag",
  category: "Graphics",
  description: "Clean speaker name tag overlay",
  color: "#34D399",
  defaultDurationFrames: 120,
  defaultParams: { label: "Speaker Name", color: "#FF7A45" },
  paramsSchema: [
    { kind: "text", key: "label", label: "Tag Label", placeholder: "Speaker Name" },
    { kind: "color", key: "color", label: "Accent" },
  ],
  Overlay: LowerThirdOverlay,
};

const RecBadgeOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const blink = Math.floor(frame / 15) % 2 === 0;
  return (
    <div style={{ position: "absolute", top: 150, left: 68, display: "inline-flex", alignItems: "center", gap: 14, padding: "12px 24px", borderRadius: 999, background: "rgba(11,11,15,0.72)", border: "2px solid rgba(255,255,255,0.16)", pointerEvents: "none" }}>
      <span style={{ width: 20, height: 20, borderRadius: 999, background: "#EF4444", opacity: blink ? 1 : 0.25, boxShadow: blink ? "0 0 18px #EF4444" : "none" }} />
      <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 30, fontWeight: 700, color: "#FFF" }}>REC</span>
    </div>
  );
};

export const recBadgeEffect: EffectDefinition = {
  type: "rec-badge",
  label: "REC Indicator",
  category: "Graphics",
  description: "Blinking studio recording indicator badge",
  color: "#EF4444",
  defaultDurationFrames: 240,
  defaultParams: {},
  paramsSchema: [],
  Overlay: RecBadgeOverlay,
};

const ChapterBannerOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const title = String(effect.params.title ?? "KEY TAKEAWAY");
  const color = String(effect.params.color ?? "#FF7A45");
  const { local, dur } = localEnv(frame, effect.from, effect.to);
  const opacity = interpolate(local, [0, 8, Math.max(8, dur - 8), dur], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", top: 180, left: "50%", transform: "translateX(-50%)", opacity, padding: "16px 38px", borderRadius: 999, background: color, color: "#0B0B0F", fontSize: 34, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", boxShadow: "0 14px 32px rgba(0,0,0,0.45)", pointerEvents: "none" }}>
      {title}
    </div>
  );
};

export const chapterBannerEffect: EffectDefinition = {
  type: "chapter-banner",
  label: "Chapter Banner",
  category: "Graphics",
  description: "Centered top pill introducing a section",
  color: "#FBBF24",
  defaultDurationFrames: 90,
  defaultParams: { title: "KEY TAKEAWAY", color: "#FF7A45" },
  paramsSchema: [
    { kind: "text", key: "title", label: "Banner Title", placeholder: "KEY TAKEAWAY" },
    { kind: "color", key: "color", label: "Badge Colour" },
  ],
  Overlay: ChapterBannerOverlay,
};

/* ========================= BATCH E5 (28–30) ========================= */

const DuotoneOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const c1 = String(effect.params.colorA ?? "#FF3D77");
  const c2 = String(effect.params.colorB ?? "#3B82F6");
  const opacity = Number(effect.params.opacity ?? 0.35);
  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
        opacity,
        mixBlendMode: "color",
        pointerEvents: "none",
      }}
    />
  );
};

export const duotoneWashEffect: EffectDefinition = {
  type: "duotone-wash",
  label: "Duotone Wash",
  category: "Colour FX",
  description: "Stylized two-tone gradient colour wash",
  color: "#EC4899",
  defaultDurationFrames: 120,
  defaultParams: { colorA: "#FF3D77", colorB: "#3B82F6", opacity: 0.38 },
  paramsSchema: [
    { kind: "color", key: "colorA", label: "Colour A" },
    { kind: "color", key: "colorB", label: "Colour B" },
    { kind: "number", key: "opacity", label: "Mix", min: 0.1, max: 0.85, step: 0.05 },
  ],
  Overlay: DuotoneOverlay,
};

export const freezeTintEffect: EffectDefinition = {
  type: "freeze-tint",
  label: "Contrast Spike",
  category: "Colour FX",
  description: "Temporary dramatic punch in contrast",
  color: "#F43F5E",
  defaultDurationFrames: 45,
  defaultParams: { contrast: 1.4, brightness: 1.08 },
  paramsSchema: [
    { kind: "number", key: "contrast", label: "Contrast", min: 1.1, max: 1.8, step: 0.05, unit: "×" },
    { kind: "number", key: "brightness", label: "Brightness", min: 0.8, max: 1.4, step: 0.04, unit: "×" },
  ],
  evaluate: (fx, frame) => {
    if (frame < fx.from || frame > fx.to) return {};
    return {
      filter: {
        contrast: Number(fx.params.contrast ?? 1.4),
        brightness: Number(fx.params.brightness ?? 1.08),
      },
    };
  },
};

const SpotlightOverlay: React.FC<EffectOverlayProps> = ({ effect, frame }) => {
  if (frame < effect.from || frame > effect.to) return null;
  const dim = Number(effect.params.dim ?? 0.65);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 44%, transparent 28%, rgba(5,5,8,${dim}) 76%)`,
        pointerEvents: "none",
      }}
    />
  );
};

export const spotlightFocusEffect: EffectDefinition = {
  type: "spotlight-focus",
  label: "Spotlight Dim",
  category: "Light & Glow",
  description: "Dramatically dims periphery around the speaker",
  color: "#8B5CF6",
  defaultDurationFrames: 120,
  defaultParams: { dim: 0.68 },
  paramsSchema: [{ kind: "number", key: "dim", label: "Dim Strength", min: 0.25, max: 0.92, step: 0.05 }],
  Overlay: SpotlightOverlay,
};
