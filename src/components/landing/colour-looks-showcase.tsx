"use client";

import * as React from "react";
import { MoveHorizontal } from "lucide-react";
import { Card, Slider } from "@/components/ui";
import {
  COLOUR_PRESET_REGISTRY,
  colourValuesToCssFilter,
  type ColourPresetMeta,
} from "@/lib/colour-registry";
import type { ColourGrading } from "@/types/edit-doc";
import { cn } from "@/lib/cn";

const BASELINE: Omit<ColourGrading, "preset" | "strength"> = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  temperature: 0,
  exposure: 0,
};

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function blendColourValues(
  target: Omit<ColourGrading, "preset" | "strength">,
  intensityPct: number
): Omit<ColourGrading, "preset" | "strength"> {
  const t = Math.max(0, Math.min(1, intensityPct / 100));
  return {
    brightness: lerp(BASELINE.brightness, target.brightness, t),
    contrast: lerp(BASELINE.contrast, target.contrast, t),
    saturation: lerp(BASELINE.saturation, target.saturation, t),
    temperature: lerp(BASELINE.temperature, target.temperature, t),
    exposure: lerp(BASELINE.exposure, target.exposure, t),
  };
}

const PORTRAIT_SRC = "/images/colour-demo-portrait.jpg";

export function ColourLooksShowcase() {
  const [selected, setSelected] = React.useState<ColourPresetMeta>(
    () =>
      COLOUR_PRESET_REGISTRY.find((p) => p.id === "teal-orange") ??
      COLOUR_PRESET_REGISTRY[0]!
  );
  const [intensity, setIntensity] = React.useState(80);
  const [splitPct, setSplitPct] = React.useState(50);
  const [isDraggingSplit, setIsDraggingSplit] = React.useState(false);
  const frameRef = React.useRef<HTMLDivElement>(null);

  const gradedFilter = React.useMemo(() => {
    const blended = blendColourValues(selected.values, intensity);
    return colourValuesToCssFilter(blended);
  }, [selected, intensity]);

  const updateSplitFromClientX = React.useCallback((clientX: number) => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(8, Math.min(92, Math.round(next))));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingSplit(true);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSplit) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    setIsDraggingSplit(false);
  };

  return (
    <Card padding="lg" className="overflow-hidden border-white/10 bg-rc-surface/90">
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Interactive Before / After Comparison Frame */}
        <div className="lg:col-span-5">
          <div
            ref={frameRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            role="slider"
            tabIndex={0}
            aria-label="Before and after colour grade split position"
            aria-valuemin={8}
            aria-valuemax={92}
            aria-valuenow={splitPct}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setSplitPct((p) => Math.max(8, p - 4));
              if (e.key === "ArrowRight") setSplitPct((p) => Math.min(92, p + 4));
            }}
            className="relative mx-auto aspect-4/5 w-full max-w-md cursor-ew-resize select-none overflow-hidden rounded-rc-lg border border-white/10 bg-rc-bg shadow-rc-lg rc-focus-ring touch-none"
          >
            {/* Base layer: Original ungraded frame */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={PORTRAIT_SRC}
              alt="Original ungraded studio shot"
              draggable={false}
              className="pointer-events-none h-full w-full object-cover object-[50%_20%]"
            />

            {/* Overlay layer: Graded frame clipped to right of splitPct */}
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 0 0 ${splitPct}%)` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={PORTRAIT_SRC}
                alt={`Graded studio shot with ${selected.label} preset`}
                draggable={false}
                style={{ filter: gradedFilter }}
                className="h-full w-full object-cover object-[50%_20%] transition-[filter] duration-150"
              />
            </div>

            {/* Subtle top/bottom vignette */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/25 via-transparent to-black/30"
            />

            {/* Top Labels */}
            <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              Original
            </span>
            <span className="pointer-events-none absolute right-3 top-3 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              Graded
            </span>

            {/* Vertical Divider & Glass Specular Handle */}
            <div
              aria-hidden="true"
              style={{ left: `${splitPct}%` }}
              className="pointer-events-none absolute inset-y-0 -translate-x-1/2"
            >
              <div className="h-full w-[1.5px] bg-white/95 shadow-[0_0_16px_rgba(255,255,255,0.45),0_0_10px_rgba(0,0,0,0.85)]" />
              <div className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/45 bg-rc-bg/80 text-white shadow-[0_10px_30px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.3)] backdrop-blur-xl">
                <MoveHorizontal className="h-4 w-4" />
              </div>
            </div>

            {/* Subtle bottom hint */}
            <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-[10px] font-medium text-white/80 backdrop-blur-md">
              Drag to compare · {selected.label} ({intensity}%)
            </span>
          </div>
        </div>

        {/* Right: Title + Description + 16 Look Pills + Intensity Slider */}
        <div className="flex flex-col justify-between gap-6 lg:col-span-7">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-2xl font-bold tracking-tight text-rc-text">
                {selected.label}
              </h3>
              <span className="rounded-full border border-rc-border bg-rc-raised px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rc-muted">
                {selected.category}
              </span>
            </div>
            <p className="text-sm text-rc-muted">{selected.description}</p>
          </div>

          {/* 2-column grid of all 16 real colour grades */}
          <div className="grid grid-cols-2 gap-2.5">
            {COLOUR_PRESET_REGISTRY.map((preset) => {
              const active = preset.id === selected.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelected(preset);
                    if (intensity === 0) setIntensity(80);
                  }}
                  aria-pressed={active}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs font-medium transition-all duration-150 sm:text-[13px] rc-focus-ring",
                    active
                      ? "border-transparent bg-rc-gradient text-white shadow-rc-glow"
                      : "border-rc-border bg-rc-bg/75 text-rc-text/90 hover:border-white/20 hover:bg-rc-raised hover:text-white"
                  )}
                >
                  <span
                    aria-hidden="true"
                    style={{ background: preset.swatch }}
                    className={cn(
                      "h-2.5 w-2.5 shrink-0 rounded-full",
                      active ? "ring-2 ring-white/50" : "ring-1 ring-white/20"
                    )}
                  />
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Live Intensity Slider */}
          <div className="pt-1">
            <Slider
              label="Intensity"
              min={0}
              max={100}
              step={1}
              unit="%"
              value={intensity}
              onChange={setIntensity}
            />
          </div>
        </div>
      </div>
    </Card>
  );
}
