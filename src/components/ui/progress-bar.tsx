"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { clamp } from "@/lib/format";

export type ProgressVariant = "accent" | "success" | "warning" | "danger" | "muted";
export type ProgressSize = "sm" | "md" | "lg";

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: number;
  max?: number;
  variant?: ProgressVariant;
  size?: ProgressSize;
  label?: string;
  description?: string;
  showValue?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
}

const barVariantClasses: Record<ProgressVariant, string> = {
  accent: "bg-rc-gradient shadow-[0_0_16px_rgba(255,61,119,0.35)]",
  success: "bg-rc-success shadow-[0_0_14px_rgba(52,211,153,0.3)]",
  warning: "bg-rc-warning shadow-[0_0_14px_rgba(251,191,36,0.28)]",
  danger: "bg-rc-danger shadow-[0_0_14px_rgba(248,113,113,0.28)]",
  muted: "bg-white/30",
};

const trackSizeClasses: Record<ProgressSize, string> = {
  sm: "h-1.5",
  md: "h-2.5",
  lg: "h-4",
};

export function ProgressBar({
  value = 0,
  max = 100,
  variant = "accent",
  size = "md",
  label,
  description,
  showValue = false,
  isLoading = false,
  disabled = false,
  className,
  ...props
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 100 : max;
  const pct = clamp(Math.round((value / safeMax) * 100), 0, 100);

  return (
    <div
      className={cn("w-full space-y-2", disabled && "opacity-45", className)}
      data-state={isLoading ? "loading" : disabled ? "disabled" : "default"}
      {...props}
    >
      {(label || showValue) && (
        <div className="flex items-center justify-between gap-4 text-[13px]">
          <span className="font-medium text-rc-text">{label}</span>
          {showValue && (
            <span className="font-mono text-xs tabular-nums text-rc-muted">
              {isLoading ? "Analyzing…" : `${pct}%`}
            </span>
          )}
        </div>
      )}

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={isLoading ? undefined : value}
        aria-label={label ?? "Progress"}
        aria-busy={isLoading || undefined}
        className={cn(
          "relative w-full overflow-hidden rounded-full border border-white/[0.06] bg-white/[0.06]",
          trackSizeClasses[size]
        )}
      >
        {isLoading ? (
          <div
            className={cn(
              "h-full w-1/2 rounded-full rc-indeterminate",
              barVariantClasses[disabled ? "muted" : variant]
            )}
          />
        ) : (
          <motion.div
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "h-full rounded-full",
              barVariantClasses[disabled ? "muted" : variant]
            )}
          />
        )}
      </div>

      {description && (
        <p className="text-xs text-rc-muted">{description}</p>
      )}
    </div>
  );
}
