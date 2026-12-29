"use client";

import { RotateCcw } from "lucide-react";
import { Button, Slider } from "@/components/ui";
import { COLOUR_PRESETS, useEditDocStore } from "@/stores/edit-doc-store";
import type { ColourPresetId } from "@/types/edit-doc";
import { cn } from "@/lib/cn";

const PRESET_LIST = Object.entries(COLOUR_PRESETS) as Array<
  [ColourPresetId, (typeof COLOUR_PRESETS)[ColourPresetId]]
>;

export function ColourPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const updateColour = useEditDocStore((s) => s.updateColour);
  const applyColourPreset = useEditDocStore((s) => s.applyColourPreset);

  if (!doc) return null;
  const { colour } = doc;

  return (
    <div className="space-y-6">
      {/* Presets */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Colour Looks
          </p>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw className="h-3 w-3" aria-hidden="true" />}
            onClick={() => applyColourPreset("none")}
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
                onClick={() => applyColourPreset(id)}
                className={cn(
                  "rounded-[10px] border px-3 py-2 text-left text-xs font-medium transition-all rc-focus-ring",
                  active
                    ? "border-[#FF7A45]/70 bg-[#FF7A45]/12 text-white"
                    : "border-rc-border bg-rc-bg/60 text-rc-muted hover:border-white/20 hover:text-rc-text"
                )}
              >
                {spec.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grading sliders */}
      <div className="space-y-5 border-t border-rc-border pt-5">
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
