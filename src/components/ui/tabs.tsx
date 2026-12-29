"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export interface TabOption {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  disabled?: boolean;
  isLoading?: boolean;
}

export type TabsVariant = "pill" | "underline";

export interface TabsProps {
  items: TabOption[];
  value: string;
  onValueChange: (value: string) => void;
  variant?: TabsVariant;
  size?: "sm" | "md";
  disabled?: boolean;
  isLoading?: boolean;
  layoutId?: string;
  className?: string;
  /** Optional preview state for /styleguide matrices. */
  previewHoverId?: string;
}

export function Tabs({
  items,
  value,
  onValueChange,
  variant = "pill",
  size = "md",
  disabled = false,
  isLoading = false,
  layoutId,
  className,
  previewHoverId,
}: TabsProps) {
  const generatedId = React.useId();
  const indicatorId = layoutId ?? `rc-tabs-${generatedId}`;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || isLoading) return;
    const enabledItems = items.filter((item) => !item.disabled && !item.isLoading);
    if (enabledItems.length === 0) return;
    const currentIndex = enabledItems.findIndex((item) => item.id === value);

    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = enabledItems[(currentIndex + 1) % enabledItems.length];
      if (next) onValueChange(next.id);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prev = enabledItems[(currentIndex - 1 + enabledItems.length) % enabledItems.length];
      if (prev) onValueChange(prev.id);
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = enabledItems[0];
      if (first) onValueChange(first.id);
    } else if (event.key === "End") {
      event.preventDefault();
      const last = enabledItems[enabledItems.length - 1];
      if (last) onValueChange(last.id);
    }
  };

  return (
    <div
      role="tablist"
      aria-orientation="horizontal"
      aria-disabled={disabled || undefined}
      onKeyDown={handleKeyDown}
      className={cn(
        "inline-flex flex-wrap items-center gap-1",
        variant === "pill" &&
          "rounded-[12px] border border-rc-border bg-rc-surface p-1 shadow-[var(--shadow-rc-sm)]",
        variant === "underline" && "border-b border-rc-border gap-2",
        disabled && "opacity-45 pointer-events-none",
        className
      )}
    >
      {items.map((item) => {
        const isActive = item.id === value;
        const itemLoading = isLoading || Boolean(item.isLoading);
        const itemDisabled = disabled || Boolean(item.disabled) || itemLoading;
        const isForcedHover = previewHoverId === item.id;

        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            aria-busy={itemLoading || undefined}
            disabled={itemDisabled}
            tabIndex={isActive ? 0 : -1}
            data-state={
              itemLoading
                ? "loading"
                : item.disabled
                  ? "disabled"
                  : isActive
                    ? "active"
                    : isForcedHover
                      ? "hover"
                      : "default"
            }
            onClick={() => {
              if (!itemDisabled) onValueChange(item.id);
            }}
            className={cn(
              "relative inline-flex items-center justify-center whitespace-nowrap font-medium transition-colors duration-150 rc-focus-ring",
              size === "sm" ? "gap-1.5 text-xs" : "gap-2 text-sm",
              variant === "pill" &&
                (size === "sm" ? "h-8 rounded-[9px] px-2" : "h-9 rounded-[10px] px-3.5"),
              variant === "underline" && "h-10 px-3 pb-2.5",
              isActive
                ? "text-rc-text"
                : "text-rc-muted hover:text-rc-text",
              isForcedHover && !isActive && (
                variant === "pill"
                  ? "bg-white/[0.06] text-rc-text"
                  : "text-rc-text bg-white/[0.03] rounded-t-[10px]"
              ),
              !isActive && !itemDisabled && variant === "pill" && "hover:bg-white/[0.05]",
              itemDisabled && "cursor-not-allowed opacity-45",
              itemLoading && "cursor-wait opacity-80"
            )}
          >
            {isActive && variant === "pill" && (
              <motion.span
                layoutId={indicatorId}
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-[10px] border border-white/12 bg-rc-raised shadow-[var(--shadow-rc-sm)]"
              />
            )}
            {isActive && variant === "underline" && (
              <motion.span
                layoutId={indicatorId}
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className="absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full bg-rc-gradient"
              />
            )}

            <span className="relative z-10 inline-flex items-center gap-2">
              {itemLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF7A45]" aria-hidden="true" />
              ) : (
                item.icon && <span className="inline-flex shrink-0 items-center">{item.icon}</span>
              )}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums",
                    isActive
                      ? "bg-[#FF3D77]/20 text-[#FF8866]"
                      : "bg-white/[0.06] text-rc-muted"
                  )}
                >
                  {item.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
