"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, Loader2, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  useToastStore,
  type ToastItem as ToastData,
  type ToastVariant,
} from "@/stores/toast-store";

const variantConfig: Record<
  ToastVariant,
  { icon: React.ReactNode; border: string; bar: string }
> = {
  default: {
    icon: <Info className="h-4 w-4 text-rc-info" aria-hidden="true" />,
    border: "border-white/[0.1]",
    bar: "bg-rc-gradient",
  },
  success: {
    icon: <CheckCircle2 className="h-4 w-4 text-rc-success" aria-hidden="true" />,
    border: "border-rc-success/30",
    bar: "bg-rc-success",
  },
  warning: {
    icon: <TriangleAlert className="h-4 w-4 text-rc-warning" aria-hidden="true" />,
    border: "border-rc-warning/30",
    bar: "bg-rc-warning",
  },
  error: {
    icon: <AlertCircle className="h-4 w-4 text-rc-danger" aria-hidden="true" />,
    border: "border-rc-danger/30",
    bar: "bg-rc-danger",
  },
  loading: {
    icon: <Loader2 className="h-4 w-4 animate-spin text-[#FF7A45]" aria-hidden="true" />,
    border: "border-[#FF7A45]/35",
    bar: "bg-rc-gradient",
  },
};

export interface ToastCardProps {
  toast: Pick<ToastData, "title" | "description" | "variant" | "dismissible" | "action" | "durationMs">;
  onDismiss?: () => void;
  disabled?: boolean;
  visualState?: "default" | "hover" | "active" | "disabled" | "loading";
  className?: string;
}

/**
 * Presentational Toast component (also reusable inside /styleguide without triggering global timers).
 */
export function ToastCard({
  toast,
  onDismiss,
  disabled = false,
  visualState,
  className,
}: ToastCardProps) {
  const effectiveVariant: ToastVariant = visualState === "loading" ? "loading" : toast.variant;
  const effectiveDisabled = disabled || visualState === "disabled";
  const cfg = variantConfig[effectiveVariant];

  return (
    <div
      role="status"
      aria-live={effectiveVariant === "error" ? "assertive" : "polite"}
      data-state={visualState ?? (effectiveVariant === "loading" ? "loading" : effectiveDisabled ? "disabled" : "default")}
      className={cn(
        "pointer-events-auto relative w-full overflow-hidden rounded-[12px] border bg-rc-raised/95 p-4 shadow-[var(--shadow-rc-lg)] backdrop-blur-xl transition-all duration-150",
        cfg.border,
        visualState === "hover" && "border-white/20 bg-[#222230] -translate-y-0.5",
        visualState === "active" && "border-[#FF7A45]/55 ring-2 ring-[#FF7A45]/25 scale-[0.99]",
        effectiveDisabled && "opacity-45 grayscale-[30%] pointer-events-none",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0">{cfg.icon}</span>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-medium leading-snug text-rc-text">{toast.title}</p>
          {toast.description && (
            <p className="text-xs leading-relaxed text-rc-muted">{toast.description}</p>
          )}
          {toast.action && (
            <button
              type="button"
              onClick={toast.action.onClick}
              disabled={effectiveDisabled}
              className="mt-2 inline-flex items-center text-xs font-semibold text-[#FF8866] hover:text-[#FF7A45] transition-colors rc-focus-ring rounded"
            >
              {toast.action.label}
            </button>
          )}
        </div>

        {toast.dismissible && onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            disabled={effectiveDisabled}
            aria-label="Dismiss notification"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-rc-muted transition-colors hover:bg-white/[0.08] hover:text-rc-text active:scale-95 rc-focus-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Bottom progress indicator */}
      {effectiveVariant === "loading" ? (
        <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/[0.06]">
          <div className={cn("h-full w-1/2 rc-indeterminate", cfg.bar)} />
        </div>
      ) : toast.durationMs > 0 && !effectiveDisabled ? (
        <motion.div
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: toast.durationMs / 1000, ease: "linear" }}
          className={cn("absolute inset-x-0 bottom-0 h-[2px] origin-left opacity-80", cfg.bar)}
        />
      ) : null}
    </div>
  );
}

function LiveToastItem({ item }: { item: ToastData }) {
  const dismissToast = useToastStore((state) => state.dismissToast);

  React.useEffect(() => {
    if (item.durationMs <= 0) return;
    const timer = setTimeout(() => {
      dismissToast(item.id);
    }, item.durationMs);
    return () => clearTimeout(timer);
  }, [item.id, item.durationMs, dismissToast]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.96 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="w-full"
    >
      <ToastCard toast={item} onDismiss={() => dismissToast(item.id)} />
    </motion.div>
  );
}

/**
 * Global toast viewport mounted once in root providers.
 */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-3 sm:bottom-6 sm:right-6"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((item) => (
          <LiveToastItem key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </div>
  );
}

export { toast, useToastStore } from "@/stores/toast-store";
