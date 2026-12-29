"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export type TooltipPlacement = "top" | "bottom" | "left" | "right";

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  placement?: TooltipPlacement;
  delayMs?: number;
  disabled?: boolean;
  isLoading?: boolean;
  /** Forces visibility for static design-system previews (/styleguide). */
  forceOpen?: boolean;
  className?: string;
}

const placementClasses: Record<TooltipPlacement, string> = {
  top: "bottom-full left-1/2 -translate-x-1/2 mb-2.5",
  bottom: "top-full left-1/2 -translate-x-1/2 mt-2.5",
  left: "right-full top-1/2 -translate-y-1/2 mr-2.5",
  right: "left-full top-1/2 -translate-y-1/2 ml-2.5",
};

const initialOffset: Record<TooltipPlacement, { x: number; y: number }> = {
  top: { x: 0, y: 4 },
  bottom: { x: 0, y: -4 },
  left: { x: 4, y: 0 },
  right: { x: -4, y: 0 },
};

export function Tooltip({
  content,
  children,
  placement = "top",
  delayMs = 120,
  disabled = false,
  isLoading = false,
  forceOpen = false,
  className,
}: TooltipProps) {
  const [open, setOpen] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = React.useId();

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  React.useEffect(() => clearTimer, []);

  const show = () => {
    if (disabled) return;
    clearTimer();
    timerRef.current = setTimeout(() => setOpen(true), delayMs);
  };

  const hide = () => {
    clearTimer();
    setOpen(false);
  };

  const isVisible = !disabled && (forceOpen || open);

  return (
    <span
      className={cn("relative inline-flex items-center", className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      <span aria-describedby={isVisible ? tooltipId : undefined} className="inline-flex">
        {children}
      </span>

      <AnimatePresence>
        {isVisible && (
          <motion.span
            id={tooltipId}
            role="tooltip"
            initial={{ opacity: 0, scale: 0.94, ...initialOffset[placement] }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, ...initialOffset[placement] }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className={cn(
              "pointer-events-none absolute z-50 flex items-center gap-1.5 whitespace-nowrap rounded-[12px] border border-white/12 bg-[#1C1C26]/95 px-3 py-1.5 text-xs font-medium text-rc-text shadow-[var(--shadow-rc-md)] backdrop-blur-md",
              placementClasses[placement]
            )}
          >
            {isLoading && <Loader2 className="h-3 w-3 animate-spin text-[#FF7A45]" aria-hidden="true" />}
            {content}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
