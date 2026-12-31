"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";
export type ButtonVisualState = "default" | "hover" | "active" | "disabled" | "loading";

export interface ButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
  /** Optional prop to lock visual styling for design-system previews (/styleguide). */
  visualState?: ButtonVisualState;
  children?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "rc-btn-sheen bg-rc-gradient text-white shadow-rc-glow hover:brightness-[1.08] hover:shadow-rc-glow-strong active:brightness-95 active:scale-[0.98] border border-white/15",
  secondary:
    "bg-rc-raised/90 text-rc-text border border-white/10 shadow-rc-sm hover:bg-[#222230] hover:border-white/20 active:bg-[#161620] active:scale-[0.98]",
  outline:
    "bg-transparent text-rc-text border border-rc-border-strong hover:bg-white/[0.06] hover:border-white/28 active:bg-white/[0.1] active:scale-[0.98]",
  ghost:
    "bg-transparent text-rc-muted border border-transparent hover:text-rc-text hover:bg-white/[0.06] active:bg-white/[0.1] active:scale-[0.98]",
  danger:
    "bg-rc-danger/15 text-rc-danger border border-rc-danger/30 hover:bg-rc-danger/25 hover:border-rc-danger/50 active:bg-rc-danger/30 active:scale-[0.98]",
};

const forcedHoverClasses: Record<ButtonVariant, string> = {
  primary: "brightness-110 shadow-rc-glow-strong",
  secondary: "bg-[#242432] border-white/15",
  outline: "bg-white/5 border-white/25",
  ghost: "text-rc-text bg-white/6",
  danger: "bg-rc-danger/25 border-rc-danger/50",
};

const forcedActiveClasses: Record<ButtonVariant, string> = {
  primary: "brightness-95 scale-[0.97] ring-2 ring-rc-accent-start/45",
  secondary: "bg-[#191922] scale-[0.97] border-white/20 ring-2 ring-white/10",
  outline: "bg-white/9 scale-[0.97] border-white/30",
  ghost: "text-rc-text bg-white/10 scale-[0.97]",
  danger: "bg-rc-danger/30 scale-[0.97] border-rc-danger/60",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-[13px] gap-1.5 rounded-rc-md",
  md: "h-11 px-5 text-sm gap-2 rounded-rc-md",
  lg: "h-12 px-6 text-[15px] gap-2.5 rounded-rc-md",
  icon: "h-11 w-11 p-0 rounded-rc-md",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      loadingText,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled = false,
      visualState,
      type = "button",
      children,
      ...props
    },
    ref
  ) => {
    const effectiveLoading = isLoading || visualState === "loading";
    const effectiveDisabled = disabled || effectiveLoading || visualState === "disabled";
    const isInteractive = !effectiveDisabled && !visualState;

    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={effectiveDisabled}
        aria-busy={effectiveLoading || undefined}
        data-state={visualState ?? (effectiveLoading ? "loading" : effectiveDisabled ? "disabled" : "default")}
        whileTap={isInteractive ? { scale: 0.975 } : undefined}
        transition={{ duration: 0.14, ease: "easeOut" }}
        className={cn(
          "relative inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-all duration-150 rc-focus-ring",
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && "w-full",
          visualState === "hover" && forcedHoverClasses[variant],
          visualState === "active" && forcedActiveClasses[variant],
          effectiveLoading && "cursor-wait opacity-90",
          (disabled || visualState === "disabled") && !effectiveLoading && "cursor-not-allowed opacity-45 grayscale-[25%] shadow-none hover:brightness-100",
          className
        )}
        {...props}
      >
        {effectiveLoading ? (
          <>
            <Loader2 className={cn("animate-spin shrink-0", size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} aria-hidden="true" />
            {size !== "icon" && (loadingText ?? children)}
          </>
        ) : (
          <>
            {leftIcon && <span className="inline-flex shrink-0 items-center">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="inline-flex shrink-0 items-center">{rightIcon}</span>}
          </>
        )}
      </motion.button>
    );
  }
);

Button.displayName = "Button";
