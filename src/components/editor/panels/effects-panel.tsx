"use client";

import { Plus, Sparkles, Trash2 } from "lucide-react";
import { Button, Slider } from "@/components/ui";
import { useEditDocStore } from "@/stores/edit-doc-store";
import type { EffectType } from "@/types/edit-doc";

const EFFECT_LIBRARY: Array<{
  type: EffectType;
  label: string;
  desc: string;
  defaultParams: Record<string, number>;
  paramKey: string;
  paramLabel: string;
  min: number;
  max: number;
  step: number;
}> = [
  {
    type: "zoom-pulse",
    label: "Zoom Pulse",
    desc: "Subtle punch-in motion wave",
    defaultParams: { intensity: 1.1 },
    paramKey: "intensity",
    paramLabel: "Scale",
    min: 1.02,
    max: 1.25,
    step: 0.01,
  },
  {
    type: "shake",
    label: "Camera Shake",
    desc: "Energetic micro-jitter",
    defaultParams: { amplitude: 10 },
    paramKey: "amplitude",
    paramLabel: "Amount",
    min: 2,
    max: 24,
    step: 1,
  },
  {
    type: "vignette",
    label: "Vignette",
    desc: "Soft edge darkening focus",
    defaultParams: { strength: 0.5 },
    paramKey: "strength",
    paramLabel: "Strength",
    min: 0.1,
    max: 0.9,
    step: 0.05,
  },
  {
    type: "glow",
    label: "Warm Glow",
    desc: "Accent screen-blend aura",
    defaultParams: { strength: 0.45 },
    paramKey: "strength",
    paramLabel: "Intensity",
    min: 0.1,
    max: 1,
    step: 0.05,
  },
  {
    type: "blur-intro",
    label: "Blur Intro",
    desc: "Smooth focus pull reveal",
    defaultParams: { blur: 14 },
    paramKey: "blur",
    paramLabel: "Radius",
    min: 4,
    max: 28,
    step: 1,
  },
];

export function EffectsPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const totalFrames = useEditDocStore((s) => s.totalFrames);
  const addEffect = useEditDocStore((s) => s.addEffect);
  const updateEffect = useEditDocStore((s) => s.updateEffect);
  const removeEffect = useEditDocStore((s) => s.removeEffect);

  if (!doc) return null;

  return (
    <div className="space-y-6">
      {/* Add library */}
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
          Add Effect at Playhead ({currentFrame}f)
        </p>
        <div className="grid grid-cols-1 gap-2">
          {EFFECT_LIBRARY.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() =>
                addEffect({
                  id: `fx-${item.type}-${Date.now()}`,
                  type: item.type,
                  from: Math.min(currentFrame, Math.max(0, totalFrames - 60)),
                  to: Math.min(currentFrame + 90, totalFrames),
                  params: { ...item.defaultParams },
                })
              }
              className="flex items-center justify-between gap-3 rounded-[12px] border border-rc-border bg-rc-bg/60 px-3 py-2.5 text-left transition-colors hover:border-[#FF7A45]/45 hover:bg-rc-raised rc-focus-ring"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-rc-text">{item.label}</p>
                <p className="truncate text-[11px] text-rc-muted">{item.desc}</p>
              </div>
              <Plus className="h-4 w-4 shrink-0 text-[#FF8866]" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      {/* Active effects list */}
      <div className="space-y-3 border-t border-rc-border pt-5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Active Effects
          </p>
          <span className="font-mono text-[11px] tabular-nums text-rc-muted">
            {doc.effects.length}
          </span>
        </div>

        {doc.effects.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-rc-border p-5 text-center text-xs text-rc-muted">
            No effects added yet. Pick one above to apply at frame {currentFrame}.
          </div>
        ) : (
          <div className="space-y-3">
            {doc.effects.map((fx) => {
              const meta = EFFECT_LIBRARY.find((l) => l.type === fx.type);
              const paramValue = Number(fx.params[meta?.paramKey ?? "strength"] ?? 0.5);

              return (
                <div
                  key={fx.id}
                  className="space-y-3 rounded-[12px] border border-rc-border bg-rc-bg/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rc-text">
                      <Sparkles className="h-3.5 w-3.5 text-[#FF7A45]" aria-hidden="true" />
                      {meta?.label ?? fx.type}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${meta?.label ?? fx.type}`}
                      onClick={() => removeEffect(fx.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-rc-muted hover:bg-rc-danger/15 hover:text-rc-danger rc-focus-ring"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Frame range inputs */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wider text-rc-muted">
                        From (frame)
                      </span>
                      <input
                        type="number"
                        value={fx.from}
                        onChange={(e) => updateEffect(fx.id, { from: Number(e.target.value) })}
                        className="w-full rounded-[8px] border border-white/[0.08] bg-rc-surface px-2.5 py-1.5 font-mono text-xs tabular-nums text-rc-text outline-none focus:border-[#FF7A45]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wider text-rc-muted">
                        To (frame)
                      </span>
                      <input
                        type="number"
                        value={fx.to}
                        onChange={(e) => updateEffect(fx.id, { to: Number(e.target.value) })}
                        className="w-full rounded-[8px] border border-white/[0.08] bg-rc-surface px-2.5 py-1.5 font-mono text-xs tabular-nums text-rc-text outline-none focus:border-[#FF7A45]"
                      />
                    </label>
                  </div>

                  {meta && (
                    <Slider
                      label={meta.paramLabel}
                      value={paramValue}
                      min={meta.min}
                      max={meta.max}
                      step={meta.step}
                      onChange={(val) =>
                        updateEffect(fx.id, { params: { [meta.paramKey]: val } })
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {doc.effects.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            fullWidth
            onClick={() => doc.effects.forEach((fx) => removeEffect(fx.id))}
          >
            Clear all effects
          </Button>
        )}
      </div>
    </div>
  );
}
