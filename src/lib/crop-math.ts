import type { CropConfig, CropKeyframe } from "@/types/edit-doc";

export interface ResolvedCrop {
  centerX: number; // 0..1
  centerY: number; // 0..1
  zoom: number;    // 1..2.5
}

export const DEFAULT_CROP_CONFIG: CropConfig = {
  mode: "auto-face",
  smoothing: 0.78,
  manualX: 0.5,
  manualY: 0.42,
  manualZoom: 1,
  keyframes: [],
};

function clamp01(val: number): number {
  return Math.min(1, Math.max(0, val));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Pure deterministic crop resolver shared identically between
 * browser `@remotion/player` preview and server `@remotion/renderer` export.
 */
export function resolveCropAtFrame(
  crop: CropConfig | undefined,
  frame: number
): ResolvedCrop {
  if (!crop) {
    return { centerX: 0.5, centerY: 0.5, zoom: 1 };
  }

  if (crop.mode === "manual" || crop.keyframes.length === 0) {
    return {
      centerX: clamp01(crop.manualX),
      centerY: clamp01(crop.manualY),
      zoom: Math.max(1, Math.min(2.5, crop.manualZoom)),
    };
  }

  const sorted = crop.keyframes;
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;

  if (frame <= first.frame) {
    return {
      centerX: clamp01(first.centerX),
      centerY: clamp01(first.centerY),
      zoom: first.zoom ?? 1,
    };
  }

  if (frame >= last.frame) {
    return {
      centerX: clamp01(last.centerX),
      centerY: clamp01(last.centerY),
      zoom: last.zoom ?? 1,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if (frame >= a.frame && frame <= b.frame) {
      const span = Math.max(1, b.frame - a.frame);
      const t = (frame - a.frame) / span;
      return {
        centerX: clamp01(lerp(a.centerX, b.centerX, t)),
        centerY: clamp01(lerp(a.centerY, b.centerY, t)),
        zoom: lerp(a.zoom ?? 1, b.zoom ?? 1, t),
      };
    }
  }

  return { centerX: 0.5, centerY: 0.5, zoom: 1 };
}

/**
 * Applies Exponential Moving Average + deadzone smoothing to raw face centers.
 */
export function smoothCropKeyframes(
  raw: CropKeyframe[],
  smoothing = 0.78,
  deadzone = 0.025
): CropKeyframe[] {
  if (raw.length <= 1) return raw;
  const alpha = Math.min(1, Math.max(0.05, 1 - smoothing));
  const out: CropKeyframe[] = [{ ...raw[0]! }];

  for (let i = 1; i < raw.length; i++) {
    const prev = out[out.length - 1]!;
    const curr = raw[i]!;

    const dx = curr.centerX - prev.centerX;
    const dy = curr.centerY - prev.centerY;

    const nextX = Math.abs(dx) < deadzone ? prev.centerX : prev.centerX + dx * alpha;
    const nextY = Math.abs(dy) < deadzone ? prev.centerY : prev.centerY + dy * alpha;

    out.push({
      frame: curr.frame,
      centerX: Number(clamp01(nextX).toFixed(4)),
      centerY: Number(clamp01(nextY).toFixed(4)),
      zoom: curr.zoom ?? prev.zoom ?? 1,
    });
  }

  return out;
}
