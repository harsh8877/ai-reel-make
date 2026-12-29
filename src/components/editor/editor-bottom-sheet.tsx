"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";

interface EditorBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

/**
 * Responsive slide-up bottom sheet used for side panels below 900px.
 */
export function EditorBottomSheet({
  open,
  onClose,
  title,
  children,
}: EditorBottomSheetProps) {
  const prefersReducedMotion = useReducedMotion();

  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const focusTimer = setTimeout(() => panelRef.current?.focus(), 10);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end min-[900px]:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#050508]/75 backdrop-blur-sm"
          />

          <motion.div
            ref={panelRef}
            tabIndex={-1}
            initial={prefersReducedMotion ? { opacity: 0 } : { y: "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: "100%" }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-h-[76dvh] w-full flex-col overflow-hidden rounded-t-[20px] border-t border-white/15 bg-rc-surface shadow-[var(--shadow-rc-lg)] outline-none"
          >
            {/* Drag handle bar */}
            <div className="flex justify-center pt-2.5 pb-1">
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-white/20" />
            </div>

            <div className="flex items-center justify-between border-b border-rc-border px-4 py-2.5">
              <h2 className="font-heading text-base font-semibold text-rc-text">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-rc-muted hover:bg-white/[0.08] hover:text-rc-text rc-focus-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
