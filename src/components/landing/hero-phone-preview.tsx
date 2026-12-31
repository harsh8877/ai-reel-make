"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Captions, Crop, Sparkles, Wand2 } from "lucide-react";
import { cn } from "@/lib/cn";

const PREVIEW_WORDS = ["Lead", "with", "the", "sharpest", "moment", "first."];
const PORTRAIT_SRC = "/images/hero-creator-portrait.jpg";

const WAVEFORM_BARS = [
  24, 48, 36, 72, 92, 64, 40, 84, 58, 96, 46, 78, 32, 68, 88, 52, 42, 74, 62, 34,
];

/**
 * Titanium-bezel 9:16 phone preview using real studio footage with live
 * subject-lock crop reticle, floating ambient glass badges, and word-synced captions.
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
    <div className="relative mx-auto flex w-full max-w-85 items-center justify-center sm:max-w-95">
      {/* Dual layered ambient halo behind the phone */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle_at_38%_30%,rgba(255,122,69,0.28),transparent_55%),radial-gradient(circle_at_68%_72%,rgba(255,61,119,0.28),transparent_52%)] blur-[72px]"
      />

      {/* Floating glass pill — top left */}
      <motion.div
        initial={prefersReducedMotion ? undefined : { opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="rc-float pointer-events-none absolute -left-8 top-24 z-20 hidden items-center gap-2 rounded-full border border-white/[0.14] bg-rc-raised/85 px-3.5 py-2 text-[11px] font-medium text-rc-text shadow-[0_14px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:flex lg:-left-16"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rc-accent-start/20 text-rc-accent-start">
          <Crop className="h-3 w-3" aria-hidden="true" />
        </span>
        <span>9:16 Subject Lock</span>
      </motion.div>

      {/* Floating glass pill — top right */}
      <motion.div
        initial={prefersReducedMotion ? undefined : { opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="rc-float-delayed pointer-events-none absolute -right-6 top-44 z-20 hidden items-center gap-2 rounded-full border border-white/[0.14] bg-rc-raised/85 px-3 py-1.5 text-[11px] font-medium text-rc-text shadow-[0_14px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:flex lg:-right-14"
      >
        <Wand2 className="h-3 w-3 text-[#FF9566]" aria-hidden="true" />
        <span className="font-mono text-[10px] tracking-wide text-rc-success">4K → 1080×1920</span>
      </motion.div>

      {/* Floating glass pill — bottom right */}
      <motion.div
        initial={prefersReducedMotion ? undefined : { opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="rc-float pointer-events-none absolute -right-8 bottom-10 z-20 hidden items-center gap-2 rounded-full border border-white/[0.14] bg-rc-raised/85 px-3.5 py-2 text-[11px] font-medium text-rc-text shadow-[0_14px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:flex lg:-right-14"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rc-accent-end/20 text-rc-accent-end">
          <Captions className="h-3 w-3" aria-hidden="true" />
        </span>
        <span>Word-Sync Captions</span>
      </motion.div>

      {/* Phone outer titanium chassis */}
      <motion.div
        initial={prefersReducedMotion ? undefined : { opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-[288px] rounded-[42px] border border-white/[0.18] bg-linear-to-b from-[#23232e] via-[#121218] to-[#0a0a0e] p-[9px] shadow-[0_40px_100px_rgba(0,0,0,0.78),0_0_0_1px_rgba(255,255,255,0.06),inset_0_1px_1px_rgba(255,255,255,0.24)] sm:max-w-[308px]"
      >
        {/* Subtle machined side hardware buttons */}
        <span aria-hidden="true" className="absolute -left-[3px] top-20 h-8 w-[2.5px] rounded-l bg-linear-to-b from-white/30 to-white/10" />
        <span aria-hidden="true" className="absolute -left-[3px] top-32 h-12 w-[2.5px] rounded-l bg-linear-to-b from-white/30 to-white/10" />
        <span aria-hidden="true" className="absolute -right-[3px] top-24 h-14 w-[2.5px] rounded-r bg-linear-to-b from-white/30 to-white/10" />

        {/* 9:16 inner display */}
        <div className="relative aspect-9/16 w-full overflow-hidden rounded-[34px] border border-white/[0.08] bg-rc-bg">
          {/* Real studio portrait frame with cinema grading */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={PORTRAIT_SRC}
            alt="Vertical 9:16 studio preview frame"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full scale-[1.03] object-cover object-[50%_20%] contrast-[1.08] saturate-[1.06] brightness-[0.94]"
          />

          {/* Subtle cinematic color wash & edge scrims for text legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_18%,rgba(255,122,69,0.16),transparent_48%),linear-gradient(180deg,rgba(8,8,12,0.62)_0%,rgba(8,8,12,0.06)_28%,rgba(8,8,12,0.08)_58%,rgba(8,8,12,0.88)_100%)]"
          />

          {/* Optical hairline rule-of-thirds overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,transparent_33.2%,rgba(255,255,255,0.07)_33.3%,transparent_33.5%,transparent_66.5%,rgba(255,255,255,0.07)_66.6%,transparent_66.8%),linear-gradient(to_bottom,transparent_33.2%,rgba(255,255,255,0.06)_33.3%,transparent_33.5%,transparent_66.5%,rgba(255,255,255,0.06)_66.6%,transparent_66.8%)]"
          />

          {/* Dynamic island notch */}
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-3 z-20 flex h-5 w-20 -translate-x-1/2 items-center justify-end rounded-full bg-black/92 px-2 ring-1 ring-white/12 shadow-md"
          >
            <span className="h-2 w-2 rounded-full bg-[#1a2232] ring-1 ring-white/15" />
          </div>

          {/* Top progress bar segments */}
          <div className="absolute inset-x-4 top-10 z-10 flex items-center gap-1.5">
            <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25 backdrop-blur-sm">
              <div
                className="h-full rounded-full bg-rc-gradient transition-all duration-300"
                style={{ width: prefersReducedMotion ? "68%" : `${progressPct}%` }}
              />
            </div>
            <div className="h-[3px] w-8 rounded-full bg-white/20" />
            <div className="h-[3px] w-8 rounded-full bg-white/20" />
          </div>

          {/* HUD chrome + reticle + caption stack */}
          <div className="relative z-10 flex h-full flex-col justify-between px-4 pb-5 pt-14">
            <div className="flex items-center justify-between text-[10px] font-medium text-white/90">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-black/45 px-2.5 py-0.5 backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-rc-accent-end animate-pulse" aria-hidden="true" />
                <Sparkles className="h-2.5 w-2.5 text-rc-accent-start" aria-hidden="true" />
                Hook 96
              </span>
              <span className="rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 font-mono tabular-nums backdrop-blur-md">
                00:34
              </span>
            </div>

            {/* Subtle optical tracking corner reticle around speaker face */}
            <div
              aria-hidden="true"
              className="pointer-events-none relative mx-auto mb-auto mt-10 h-44 w-36 rounded-[18px] border border-white/15"
            >
              <span className="absolute -left-px -top-px h-4 w-4 rounded-tl-md border-l-2 border-t-2 border-rc-accent-start drop-shadow-[0_0_8px_rgba(255,122,69,0.75)]" />
              <span className="absolute -right-px -top-px h-4 w-4 rounded-tr-md border-r-2 border-t-2 border-rc-accent-start drop-shadow-[0_0_8px_rgba(255,122,69,0.75)]" />
              <span className="absolute -bottom-px -left-px h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-rc-accent-end drop-shadow-[0_0_8px_rgba(255,61,119,0.75)]" />
              <span className="absolute -bottom-px -right-px h-4 w-4 rounded-br-md border-b-2 border-r-2 border-rc-accent-end drop-shadow-[0_0_8px_rgba(255,61,119,0.75)]" />
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-rc-gradient px-2.5 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-[0.08em] text-white shadow-rc-glow">
                Tracked
              </span>
            </div>

            {/* Bottom caption & waveform stack */}
            <div className="space-y-3">
              {/* Word-by-word animated caption overlay */}
              <div className="rounded-2xl border border-white/[0.14] bg-black/55 px-3 py-2.5 text-center shadow-lg backdrop-blur-xl">
                <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 font-heading text-[15px] font-bold leading-tight tracking-[-0.02em]">
                  {PREVIEW_WORDS.map((word, idx) => {
                    const isActive = prefersReducedMotion ? idx === 3 : idx === activeIndex;
                    const isPast = prefersReducedMotion ? true : idx < activeIndex;
                    return (
                      <span
                        key={word}
                        className={cn(
                          "inline-block rounded-[6px] px-1.5 py-0.5 transition-all duration-200",
                          isActive &&
                            "scale-105 bg-rc-gradient text-white shadow-[0_4px_16px_rgba(255,61,119,0.48)]",
                          !isActive && isPast && "text-white",
                          !isActive && !isPast && "text-white/45"
                        )}
                      >
                        {word}
                      </span>
                    );
                  })}
                </p>
              </div>

              {/* Studio audio waveform */}
              <div className="flex h-6 items-center justify-between gap-[3px] px-1" aria-hidden="true">
                {WAVEFORM_BARS.map((heightPct, idx) => {
                  const barFilled = prefersReducedMotion
                    ? idx < 11
                    : idx <= Math.round((progressPct / 100) * WAVEFORM_BARS.length);
                  return (
                    <span
                      key={idx}
                      style={{ height: `${heightPct}%` }}
                      className={cn(
                        "w-full max-w-1 rounded-full transition-colors duration-200",
                        barFilled ? "bg-rc-gradient shadow-[0_0_8px_rgba(255,61,119,0.4)]" : "bg-white/25"
                      )}
                    />
                  );
                })}
              </div>

              {/* Home indicator */}
              <div aria-hidden="true" className="mx-auto mt-1 h-1 w-20 rounded-full bg-white/35" />
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
