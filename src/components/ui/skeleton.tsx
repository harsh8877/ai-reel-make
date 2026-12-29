import * as React from "react";
import { cn } from "@/lib/cn";

export type SkeletonVariant = "text" | "rect" | "circle" | "card" | "reel";

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: SkeletonVariant;
  animate?: boolean;
  /** Optional state for /styleguide previews */
  state?: "loading" | "idle" | "disabled";
}

const variantClasses: Record<SkeletonVariant, string> = {
  text: "h-4 w-full rounded-[8px]",
  rect: "h-24 w-full rounded-[12px]",
  circle: "h-12 w-12 rounded-full",
  card: "h-44 w-full rounded-[20px]",
  reel: "aspect-[9/16] w-full rounded-[20px]",
};

export function Skeleton({
  variant = "rect",
  animate = true,
  state = "loading",
  className,
  ...props
}: SkeletonProps) {
  const shouldShimmer = animate && state === "loading";

  return (
    <div
      role="status"
      aria-label="Loading"
      aria-busy={state === "loading"}
      data-state={state}
      className={cn(
        "border border-white/[0.04] bg-rc-raised/90",
        variantClasses[variant],
        shouldShimmer && "rc-shimmer",
        state === "disabled" && "opacity-35",
        className
      )}
      {...props}
    />
  );
}
