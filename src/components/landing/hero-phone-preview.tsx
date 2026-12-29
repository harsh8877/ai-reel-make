"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Captions, Crop, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

const PREVIEW_WORDS = ["Lead", "with", "the", "sharpest", "moment", "first."];

const WAVEFORM_BARS = [
  24, 48, 36, 72, 92, 64, 40, 84, 58, 96, 46, 78, 32, 68, 88, 52, 42, 74, 62, 34,
];

/**
 * Pure CSS phone-shaped 9:16 reel preview frame with subtle word-by-word captions.
 */
export function HeroPhonePreview() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = React.useState(0);

  React.useEffect(() => {
    if (prefersReducedMotion) return;
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PREVIEW_WORDS.length);
    }, 520);
    return () => clearInterval(interval);
  }, [prefersReducedMotion]);

  const progressPct = ((activeIndex + 1) / PREVIEW_WORDS.length) * 100;

  return (
    <div className="relative mx-auto flex w-full max-w-[340px] items-center justify-center sm:max-w-[380px]">
      {/* Soft ambient gradient glow behind the device */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-rc-gradient opacity-25 blur-[72px]"
      />

      {/* Floating pill — top left (hidden on narrowest screens to avoid crowding) */}
      <motion.div
        initial={prefersReducedMotion ? undefined : { opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute -left-3 top-14 z-20 hidden items-center gap-2 rounded-full border border-white/12 bg-rc-raised/90 px-3 py-1.5 text-[11px] font-medium text-rc-text shadow-[var(--shadow-rc-md)] backdrop-blur-md sm:flex"
      >
        <Crop className="h-3.5 w-3.5 text-[#FF7A45]" aria-hidden="true" />
        <span>9:16 Auto-Crop</span>
      </motion.div>

      {/* Floating pill — bottom right */}
      <motion.div
        initial={prefersReducedMotion ? undefined : { opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute -right-3 bottom-20 z-20 hidden items-center gap-2 rounded-full border border-white/12 bg-rc-raised/90 px-3 py-1.5 text-[11px] font-medium text-rc-text shadow-[var(--shadow-rc-md)] backdrop-blur-md sm:flex"
      >
        <Captions className="h-3.5 w-3.5 text-[#FF3D77]" aria-hidden="true" />
        <span>Word-Sync Captions</span>
      </motion.div>

      {/* Phone outer chassis */}
      <motion.div
        initial={prefersReducedMotion ? undefined : { opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-[280px] rounded-[38px] border border-white/15 bg-[#121218] p-2.5 shadow-[0_32px_80px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.16)] sm:max-w-[300px]"
      >
        {/* Subtle side buttons (decorative CSS) */}
        <span aria-hidden="true" className="absolute -left-[3px] top-20 h-8 w-[2px] rounded-l bg-white/15" />
        <span aria-hidden="true" className="absolute -left-[3px] top-32 h-12 w-[2px] rounded-l bg-white/15" />
        <span aria-hidden="true" className="absolute -right-[3px] top-24 h-14 w-[2px] rounded-r bg-white/15" />

        {/* 9:16 inner display */}
        <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[30px] border border-white/[0.08] bg-[#0B0B0F]">
          {/* Abstract CSS studio backdrop */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(255,122,69,0.28),transparent_52%),radial-gradient(circle_at_78%_68%,rgba(255,61,119,0.26),transparent_48%),linear-gradient(180deg,#161622_0%,#0B0B0F_100%)]"
          />
          <div aria-hidden="true" className="absolute inset-0 rc-grid-backdrop opacity-50" />

          {/* Dynamic island notch */}
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-3 z-20 flex h-5 w-20 -translate-x-1/2 items-center justify-end rounded-full bg-black/90 px-2 ring-1 ring-white/10"
          >
            <span className="h-2 w-2 rounded-full bg-[#1F2937] ring-1 ring-white/15" />
          </div>

          {/* Top progress bar segments */}
          <div className="absolute inset-x-4 top-10 z-10 flex items-center gap-1.5">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-rc-gradient transition-all duration-300"
                style={{ width: prefersReducedMotion ? "68%" : `${progressPct}%` }}
              />
            </div>
            <div className="h-1 w-8 rounded-full bg-white/15" />
            <div className="h-1 w-8 rounded-full bg-white/15" />
          </div>

          {/* Active speaker CSS framing box & silhouette */}
          <div className="relative z-10 flex h-full flex-col justify-between px-4 pb-5 pt-14">
            <div className="flex items-center justify-between text-[10px] font-medium text-white/80">
              <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-black/50 px-2 py-0.5 backdrop-blur-md">
                <Sparkles className="h-2.5 w-2.5 text-[#FF7A45]" aria-hidden="true" />
                Draft 01
              </span>
              <span className="rounded-full border border-white/10 bg-black/50 px-2 py-0.5 font-mono tabular-nums backdrop-blur-md">
                00:34
              </span>
            </div>

            {/* CSS speaker silhouette framed inside crop reticle */}
            <div className="relative mx-auto my-auto flex h-44 w-36 items-center justify-center rounded-[18px] border border-dashed border-[#FF7A45]/55 bg-white/[0.02]">
              {/* Corner brackets */}
              <span aria-hidden="true" className="absolute -left-px -top-px h-3.5 w-3.5 rounded-tl-[6px] border-l-2 border-t-2 border-[#FF7A45]" />
              <span aria-hidden="true" className="absolute -right-px -top-px h-3.5 w-3.5 rounded-tr-[6px] border-r-2 border-t-2 border-[#FF7A45]" />
              <span aria-hidden="true" className="absolute -bottom-px -left-px h-3.5 w-3.5 rounded-bl-[6px] border-b-2 border-l-2 border-[#FF3D77]" />
              <span aria-hidden="true" className="absolute -bottom-px -right-px h-3.5 w-3.5 rounded-br-[6px] border-b-2 border-r-2 border-[#FF3D77]" />

              {/* Abstract CSS portrait placeholder */}
              <div className="relative flex h-full w-full flex-col items-center justify-end overflow-hidden rounded-[17px]">
                <div className="mb-2 h-14 w-14 rounded-full bg-gradient-to-b from-white/25 to-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.4)]" />
                <div className="-mb-4 h-16 w-28 rounded-t-[44px] bg-gradient-to-b from-white/20 to-[#14141B]" />
              </div>

              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#FF7A45] px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#0B0B0F]">
                Subject Lock
              </span>
            </div>

            {/* Bottom caption & waveform stack */}
            <div className="space-y-3">
              {/* Word-by-word animated caption card */}
              <div className="rounded-[14px] border border-white/12 bg-black/60 px-3 py-2.5 text-center backdrop-blur-md">
                <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 font-heading text-[15px] font-bold leading-tight tracking-[-0.02em]">
                  {PREVIEW_WORDS.map((word, idx) => {
                    const isActive = prefersReducedMotion ? idx === 3 : idx === activeIndex;
                    const isPast = prefersReducedMotion ? true : idx < activeIndex;
                    return (
                      <span
                        key={word}
                        className={cn(
                          "inline-block rounded-[5px] px-1 py-0.5 transition-all duration-200",
                          isActive &&
                            "scale-105 bg-rc-gradient text-white shadow-[0_4px_14px_rgba(255,61,119,0.4)]",
                          !isActive && isPast && "text-white",
                          !isActive && !isPast && "text-white/40"
                        )}
                      >
                        {word}
                      </span>
                    );
                  })}
                </p>
              </div>

              {/* CSS audio waveform */}
              <div className="flex h-7 items-center justify-between gap-[3px] px-1" aria-hidden="true">
                {WAVEFORM_BARS.map((heightPct, idx) => {
                  const barFilled = prefersReducedMotion
                    ? idx < 11
                    : idx <= Math.round((progressPct / 100) * WAVEFORM_BARS.length);
                  return (
                    <span
                      key={idx}
                      style={{ height: `${heightPct}%` }}
                      className={cn(
                        "w-full max-w-[4px] rounded-full transition-colors duration-200",
                        barFilled ? "bg-rc-gradient" : "bg-white/15"
                      )}
                    />
                  );
                })}
              </div>

              {/* Home indicator */}
              <div aria-hidden="true" className="mx-auto mt-1 h-1 w-20 rounded-full bg-white/25" />
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
