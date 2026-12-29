"use client";

import { RotateCcw } from "lucide-react";
import { Button, Slider } from "@/components/ui";
import { COLOUR_PRESETS, useEditDocStore } from "@/stores/edit-doc-store";
import type { ColourPresetId } from "@/types/edit-doc";
import { cn } from "@/lib/cn";

const PRESET_LIST = Object.entries(COLOUR_PRESETS) as Array<
  [ColourPresetId, (typeof COLOUR_PRESETS)[ColourPresetId]]
>;

const PRESET_SWATCH: Record<ColourPresetId, string> = {
  natural: "linear-gradient(135deg, #9CA3AF 0%, #6B7280 100%)",
  warm: "linear-gradient(135deg, #FF9A56 0%, #FF5E62 100%)",
  cool: "linear-gradient(135deg, #60A5FA 0%, #22D3EE 100%)",
  mono: "linear-gradient(135deg, #F4F4F6 0%, #27272A 100%)",
  cinematic: "linear-gradient(135deg, #F59E0B 0%, #1E3A5F 100%)",
};

export function ColourPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const updateColour = useEditDocStore((s) => s.updateColour);
  const applyColourPreset = useEditDocStore((s) => s.applyColourPreset);

  if (!doc) return null;
  const { colour } = doc;

  return (
    <div className="space-y-6">
      {/* 5 Requested Presets */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Colour Presets
          </p>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw className="h-3 w-3" aria-hidden="true" />}
            onClick={() => applyColourPreset("natural")}
            className="h-7 px-2 text-xs"
          >
            Reset
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {PRESET_LIST.map(([id, spec]) => {
            const active = colour.preset === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => applyColourPreset(id)}
                className={cn(
                  "flex items-center gap-2.5 rounded-[10px] border px-3 py-2 text-left text-xs font-medium transition-all rc-focus-ring",
                  active
                    ? "border-[#FF7A45]/75 bg-[#FF7A45]/12 text-white shadow-[var(--shadow-rc-sm)]"
                    : "border-rc-border bg-rc-bg/60 text-rc-muted hover:border-white/20 hover:text-rc-text"
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-full border border-white/20"
                  style={{ backgroundImage: PRESET_SWATCH[id] }}
                />
                <span>{spec.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Preset Strength Slider */}
      <div className="rounded-[12px] border border-rc-border bg-rc-bg/65 p-3.5">
        <Slider
          label="Preset Strength"
          value={colour.strength}
          min={0}
          max={100}
          unit="%"
          onChange={(strength) => updateColour({ strength })}
        />
      </div>

      {/* Fine-tune sliders */}
      <div className="space-y-4 border-t border-rc-border pt-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
          Fine-Tune Adjustments
        </p>
        <Slider
          label="Brightness"
          value={colour.brightness}
          min={50}
          max={150}
          unit="%"
          onChange={(brightness) => updateColour({ brightness })}
        />
        <Slider
          label="Contrast"
          value={colour.contrast}
          min={50}
          max={150}
          unit="%"
          onChange={(contrast) => updateColour({ contrast })}
        />
        <Slider
          label="Saturation"
          value={colour.saturation}
          min={0}
          max={200}
          unit="%"
          onChange={(saturation) => updateColour({ saturation })}
        />
        <Slider
          label="Temperature"
          value={colour.temperature}
          min={-50}
          max={50}
          formatValue={(v) => (v > 0 ? `+${v}` : `${v}`)}
          onChange={(temperature) => updateColour({ temperature })}
        />
        <Slider
          label="Exposure"
          value={colour.exposure}
          min={-50}
          max={50}
          formatValue={(v) => (v > 0 ? `+${v}` : `${v}`)}
          onChange={(exposure) => updateColour({ exposure })}
        />
      </div>
    </div>
  );
}
