"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button, Slider } from "@/components/ui";
import {
  EFFECT_LIST,
  getEffectDefinition,
} from "@/components/editor/remotion/effects/registry";
import { useEditDocStore } from "@/stores/edit-doc-store";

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
      {/* Add Effect Library (driven straight from single registry) */}
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
          Add Effect at Playhead ({currentFrame}f)
        </p>
        <div className="grid grid-cols-1 gap-2">
          {EFFECT_LIST.map((def) => (
            <button
              key={def.type}
              type="button"
              onClick={() => {
                const start =
                  def.type === "progress-bar"
                    ? 0
                    : Math.min(currentFrame, Math.max(0, totalFrames - 20));
                const end =
                  def.type === "progress-bar"
                    ? totalFrames
                    : Math.min(start + def.defaultDurationFrames, totalFrames);

                addEffect({
                  id: `fx-${def.type}-${Date.now()}`,
                  type: def.type,
                  from: start,
                  to: end,
                  params: { ...def.defaultParams },
                });
              }}
              className="flex items-center justify-between gap-3 rounded-[12px] border border-rc-border bg-rc-bg/60 px-3 py-2.5 text-left transition-colors hover:border-white/20 hover:bg-rc-raised rc-focus-ring"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: def.color }}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-rc-text">{def.label}</p>
                  <p className="truncate text-[11px] text-rc-muted">{def.description}</p>
                </div>
              </div>
              <Plus className="h-4 w-4 shrink-0 text-[#FF8866]" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      {/* Active Effects */}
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
            No effects added yet. Choose one above or drag blocks on the timeline.
          </div>
        ) : (
          <div className="space-y-3">
            {doc.effects.map((fx) => {
              const def = getEffectDefinition(fx.type);

              return (
                <div
                  key={fx.id}
                  className="space-y-3 rounded-[12px] border border-rc-border bg-rc-bg/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-rc-text">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: def.color }}
                      />
                      {def.label}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${def.label}`}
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

                  {/* Dynamic params driven by schema */}
                  {def.paramsSchema.map((param) => {
                    if (param.kind === "number") {
                      const val = Number(fx.params[param.key] ?? def.defaultParams[param.key] ?? param.min);
                      return (
                        <Slider
                          key={param.key}
                          label={param.label}
                          value={val}
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          unit={param.unit}
                          onChange={(nextVal) =>
                            updateEffect(fx.id, { params: { [param.key]: nextVal } })
                          }
                        />
                      );
                    }

                    if (param.kind === "text") {
                      const val = String(fx.params[param.key] ?? def.defaultParams[param.key] ?? "");
                      return (
                        <label key={param.key} className="block space-y-1">
                          <span className="text-[11px] font-medium text-rc-muted">
                            {param.label}
                          </span>
                          <input
                            type="text"
                            value={val}
                            placeholder={param.placeholder}
                            onChange={(e) =>
                              updateEffect(fx.id, { params: { [param.key]: e.target.value } })
                            }
                            className="h-9 w-full rounded-[8px] border border-white/[0.08] bg-rc-surface px-2.5 text-xs text-rc-text outline-none focus:border-[#FF7A45]"
                          />
                        </label>
                      );
                    }

                    const colorVal = String(fx.params[param.key] ?? def.defaultParams[param.key] ?? "#FF7A45");
                    return (
                      <div key={param.key} className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-rc-muted">{param.label}</span>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-[8px] border border-white/[0.08] bg-rc-surface px-2 py-1 font-mono text-[11px] text-rc-text">
                          <input
                            type="color"
                            value={colorVal}
                            onChange={(e) =>
                              updateEffect(fx.id, { params: { [param.key]: e.target.value } })
                            }
                            className="h-4 w-4 cursor-pointer appearance-none rounded border-0 bg-transparent p-0"
                          />
                          <span>{colorVal.toUpperCase()}</span>
                        </label>
                      </div>
                    );
                  })}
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
