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
  default:
    "bg-rc-surface/95 border border-white/[0.08] shadow-rc-sm rc-card-sheen",
  raised:
    "bg-rc-raised/95 border border-white/[0.11] shadow-rc-md rc-card-sheen",
  interactive:
    "bg-rc-surface/95 border border-white/[0.08] shadow-rc-sm rc-card-sheen transition-all duration-250 hover:bg-rc-raised hover:border-white/[0.18] hover:shadow-rc-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] active:border-rc-accent-start/40 cursor-pointer",
  glass:
    "bg-rc-surface/68 backdrop-blur-2xl border border-white/[0.11] shadow-rc-md rc-card-sheen",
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
          "relative overflow-hidden rounded-rc-lg",
          variantStyles[variant],
          paddingStyles[padding],
          visualState === "hover" &&
            "bg-rc-raised border-white/15 shadow-rc-md -translate-y-0.5",
          visualState === "active" &&
            "bg-rc-raised border-rc-accent-start/55 shadow-rc-glow ring-1 ring-rc-accent-start/30",
          effectiveDisabled &&
            "opacity-45 pointer-events-none select-none grayscale-[30%] shadow-none",
          className
        )}
        {...props}
      >
        {children}
        {effectiveLoading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-rc-bg/65 backdrop-blur-[2px]">
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-rc-raised/95 px-4 py-2 text-xs font-medium text-rc-text shadow-rc-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-rc-accent-start" aria-hidden="true" />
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
