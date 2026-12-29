"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export type CardVariant = "default" | "raised" | "interactive" | "glass";
export type CardVisualState = "default" | "hover" | "active" | "disabled" | "loading";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  isLoading?: boolean;
  disabled?: boolean;
  /** Optional prop to lock visual styling for design-system previews (/styleguide). */
  visualState?: CardVisualState;
  padding?: "none" | "sm" | "md" | "lg";
}

const variantStyles: Record<CardVariant, string> = {
  default: "bg-rc-surface border border-rc-border shadow-[var(--shadow-rc-sm)]",
  raised: "bg-rc-raised border border-white/[0.1] shadow-[var(--shadow-rc-md)]",
  interactive:
    "bg-rc-surface border border-rc-border shadow-[var(--shadow-rc-sm)] transition-all duration-200 hover:bg-rc-raised hover:border-white/15 hover:shadow-[var(--shadow-rc-md)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] active:border-[#FF7A45]/40 cursor-pointer",
  glass:
    "bg-[#14141B]/75 backdrop-blur-xl border border-white/[0.1] shadow-[var(--shadow-rc-md)]",
};

const paddingStyles: Record<NonNullable<CardProps["padding"]>, string> = {
  none: "p-0",
  sm: "p-4",
  md: "p-6",
  lg: "p-8",
};

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  (
    {
      className,
      variant = "default",
      isLoading = false,
      disabled = false,
      visualState,
      padding = "md",
      children,
      ...props
    },
    ref
  ) => {
    const effectiveLoading = isLoading || visualState === "loading";
    const effectiveDisabled = disabled || visualState === "disabled";

    return (
      <div
        ref={ref}
        aria-busy={effectiveLoading || undefined}
        aria-disabled={effectiveDisabled || undefined}
        data-state={visualState ?? (effectiveLoading ? "loading" : effectiveDisabled ? "disabled" : "default")}
        className={cn(
          "relative overflow-hidden rounded-[20px]",
          variantStyles[variant],
          paddingStyles[padding],
          visualState === "hover" &&
            "bg-rc-raised border-white/15 shadow-[var(--shadow-rc-md)] -translate-y-0.5",
          visualState === "active" &&
            "bg-rc-raised border-[#FF7A45]/55 shadow-[var(--shadow-rc-glow)] ring-1 ring-[#FF7A45]/30",
          effectiveDisabled &&
            "opacity-45 pointer-events-none select-none grayscale-[30%] shadow-none",
          className
        )}
        {...props}
      >
        {children}
        {effectiveLoading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0B0B0F]/65 backdrop-blur-[2px]">
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-rc-raised/95 px-4 py-2 text-xs font-medium text-rc-text shadow-[var(--shadow-rc-sm)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF7A45]" aria-hidden="true" />
              <span>Processing…</span>
            </div>
          </div>
        )}
      </div>
    );
  }
);

Card.displayName = "Card";

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5", className)} {...props} />;
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn(
        "font-heading text-lg font-semibold tracking-[-0.015em] text-rc-text",
        className
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("text-sm leading-relaxed text-rc-muted", className)} {...props} />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mt-4", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "mt-6 flex items-center justify-between gap-4 border-t border-rc-border pt-4",
        className
      )}
      {...props}
    />
  );
}
