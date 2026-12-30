"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { clamp } from "@/lib/format";

export type SliderVisualState = "default" | "hover" | "active" | "disabled" | "loading";

export interface SliderProps {
  value: number;
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  unit?: string;
  formatValue?: (value: number) => string;
  disabled?: boolean;
  isLoading?: boolean;
  showTicks?: boolean;
  /** Optional prop to lock visual styling for /styleguide previews. */
  visualState?: SliderVisualState;
  className?: string;
  id?: string;
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  unit = "",
  formatValue,
  disabled = false,
  isLoading = false,
  showTicks = false,
  visualState,
  className,
  id,
}: SliderProps) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  const [isDragging, setIsDragging] = React.useState(false);

  const effectiveLoading = isLoading || visualState === "loading";
  const effectiveDisabled = disabled || effectiveLoading || visualState === "disabled";
  const safeMax = max <= min ? min + 1 : max;
  const clampedValue = clamp(value, min, safeMax);
  const percentage = ((clampedValue - min) / (safeMax - min)) * 100;

  const isHoverVisual = visualState === "hover";
  const isActiveVisual = isDragging || visualState === "active";

  const displayValue = formatValue ? formatValue(clampedValue) : `${clampedValue}${unit}`;

  return (
    <div
      className={cn(
        "w-full space-y-2.5",
        effectiveDisabled && !effectiveLoading && "opacity-45",
        className
      )}
      data-state={
        visualState ?? (effectiveLoading ? "loading" : effectiveDisabled ? "disabled" : isDragging ? "active" : "default")
      }
    >
      {(label || formatValue || unit || true) && (
        <div className="flex items-center justify-between gap-4">
          {label ? (
            <label htmlFor={inputId} className="text-[13px] font-medium text-rc-text">
              {label}
            </label>
          ) : (
            <span />
          )}
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border border-rc-border bg-rc-surface px-2 py-0.5 font-mono text-xs tabular-nums text-rc-text transition-colors",
              isActiveVisual && "border-rc-accent-start/50 bg-rc-accent-start/10 text-white"
            )}
          >
            {effectiveLoading ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-rc-accent-start" aria-hidden="true" />
                <span className="text-rc-muted">Syncing…</span>
              </>
            ) : (
              displayValue
            )}
          </span>
        </div>
      )}

      <div className="group relative flex h-6 w-full items-center">
        {/* Track background */}
        <div className="relative h-2 w-full overflow-hidden rounded-full border border-white/6 bg-white/8">
          {effectiveLoading ? (
            <div className="h-full w-1/2 rounded-full bg-rc-gradient rc-indeterminate opacity-80" />
          ) : (
            <div
              style={{ width: `${percentage}%` }}
              className={cn(
                "h-full rounded-full transition-[filter] duration-150",
                effectiveDisabled ? "bg-white/25" : "bg-rc-gradient",
                (isHoverVisual || isActiveVisual) && "brightness-110"
              )}
            />
          )}
        </div>

        {/* Custom thumb */}
        {!effectiveLoading && (
          <div
            aria-hidden="true"
            style={{ left: `calc(${percentage}% - 10px)` }}
            className={cn(
              "pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-2 border-rc-bg bg-rc-text shadow-[0_2px_10px_rgba(0,0,0,0.6)] transition-transform duration-150",
              !effectiveDisabled && "group-hover:scale-110 group-hover:shadow-[0_0_0_6px_rgba(255,122,69,0.18)]",
              isHoverVisual && "scale-110 shadow-[0_0_0_6px_rgba(255,122,69,0.18)]",
              isActiveVisual && "scale-120 border-rc-accent-end bg-white shadow-[0_0_0_8px_rgba(255,61,119,0.24)]"
            )}
          />
        )}

        {/* Native accessible range input overlay */}
        <input
          id={inputId}
          type="range"
          min={min}
          max={safeMax}
          step={step}
          value={clampedValue}
          disabled={effectiveDisabled}
          onChange={(event) => onChange?.(Number(event.target.value))}
          onPointerDown={() => setIsDragging(true)}
          onPointerUp={() => setIsDragging(false)}
          onPointerCancel={() => setIsDragging(false)}
          onBlur={() => setIsDragging(false)}
          className={cn(
            "absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0 rc-focus-ring rounded-full",
            effectiveDisabled && "cursor-not-allowed"
          )}
        />
      </div>

      {showTicks && (
        <div className="flex items-center justify-between px-0.5 text-[11px] font-mono tabular-nums text-rc-muted">
          <span>{formatValue ? formatValue(min) : `${min}${unit}`}</span>
          <span>
            {formatValue
              ? formatValue(Math.round((min + safeMax) / 2))
              : `${Math.round((min + safeMax) / 2)}${unit}`}
          </span>
          <span>{formatValue ? formatValue(safeMax) : `${safeMax}${unit}`}</span>
        </div>
      )}
    </div>
  );
}
