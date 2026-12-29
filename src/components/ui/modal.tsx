"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/cn";

export type ModalSize = "sm" | "md" | "lg" | "xl";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  size?: ModalSize;
  isLoading?: boolean;
  loadingLabel?: string;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  hideCloseButton?: boolean;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

const sizeClasses: Record<ModalSize, string> = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "md",
  isLoading = false,
  loadingLabel = "Rendering reel preview…",
  closeOnBackdrop = true,
  closeOnEscape = true,
  hideCloseButton = false,
  footer,
  children,
  className,
}: ModalProps) {
  const [mounted, setMounted] = React.useState(false);
  const titleId = React.useId();
  const descriptionId = React.useId();
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && closeOnEscape && !isLoading) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    const focusTimer = setTimeout(() => {
      panelRef.current?.focus();
    }, 10);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(focusTimer);
    };
  }, [open, closeOnEscape, isLoading, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-describedby={description ? descriptionId : undefined}
          aria-busy={isLoading || undefined}
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (closeOnBackdrop && !isLoading) onClose();
            }}
            className="absolute inset-0 bg-[#050508]/75 backdrop-blur-md"
          />

          {/* Dialog surface */}
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "relative z-10 w-full overflow-hidden rounded-[20px] border border-white/[0.1] bg-rc-surface shadow-[var(--shadow-rc-lg)] outline-none",
              sizeClasses[size],
              className
            )}
          >
            {/* Header */}
            {(title || description || !hideCloseButton) && (
              <div className="flex items-start justify-between gap-4 border-b border-rc-border px-6 py-5">
                <div className="space-y-1">
                  {title && (
                    <h2
                      id={titleId}
                      className="font-heading text-xl font-semibold tracking-[-0.02em] text-rc-text"
                    >
                      {title}
                    </h2>
                  )}
                  {description && (
                    <p id={descriptionId} className="text-sm text-rc-muted">
                      {description}
                    </p>
                  )}
                </div>

                {!hideCloseButton && (
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isLoading}
                    aria-label="Close modal"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-transparent text-rc-muted transition-colors hover:border-rc-border hover:bg-white/[0.06] hover:text-rc-text active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 rc-focus-ring"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {/* Body */}
            <div className="max-h-[70vh] overflow-y-auto px-6 py-6">{children}</div>

            {/* Footer */}
            {footer && (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-rc-border bg-[#111118] px-6 py-4">
                {footer}
              </div>
            )}

            {/* Loading overlay */}
            {isLoading && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#0B0B0F]/78 backdrop-blur-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-rc-raised shadow-[var(--shadow-rc-glow)]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#FF7A45]" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-rc-text">{loadingLabel}</p>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
