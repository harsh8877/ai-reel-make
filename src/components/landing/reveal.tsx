"use client";

import * as React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/cn";

interface RevealProps extends HTMLMotionProps<"div"> {
  delay?: number;
  yOffset?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * Scroll-triggered subtle fade & slide wrapper that respects prefers-reduced-motion.
 */
export function Reveal({
  delay = 0,
  yOffset = 20,
  className,
  children,
  ...props
}: RevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <div className={className} {...(props as React.HTMLAttributes<HTMLDivElement>)}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{
        duration: 0.52,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

interface HoverLiftProps {
  className?: string;
  children: React.ReactNode;
}

/**
 * Subtle card hover elevation wrapper respecting prefers-reduced-motion.
 */
export function HoverLift({ className, children }: HoverLiftProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={cn("h-full", className)}
    >
      {children}
    </motion.div>
  );
}
