"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Captions,
  Palette,
  RotateCcw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";

type DemoSubtitle = "bold-pop" | "mint-punch" | "kinetic-glow" | "paper-label" | "minimal-serif";
type DemoColour = "natural" | "warm" | "cinematic" | "cool" | "mono";

interface DemoState {
  subtitle: DemoSubtitle;
  colour: DemoColour;
  punchZoom: boolean;
  progressBar: boolean;
  vignette: boolean;
  keywordStack: boolean;
  lastCommand: string;
}

const INITIAL_STATE: DemoState = {
  subtitle: "kinetic-glow",
  colour: "natural",
  punchZoom: false,
  progressBar: true,
  vignette: false,
  keywordStack: false,
  lastCommand: "Ready — click any prompt or control below to direct the edit live.",
};

const SUBTITLE_OPTIONS: Array<{ id: DemoSubtitle; label: string }> = [
  { id: "kinetic-glow", label: "Kinetic Glow" },
  { id: "bold-pop", label: "Bold Pop" },
  { id: "mint-punch", label: "Mint Punch" },
  { id: "paper-label", label: "Paper Label" },
  { id: "minimal-serif", label: "Minimal Serif" },
];

const COLOUR_OPTIONS: Array<{ id: DemoColour; label: string; filter: string; tint: string }> = [
  { id: "natural", label: "Natural", filter: "none", tint: "rgba(255,122,69,0.16)" },
  { id: "warm", label: "Warm", filter: "sepia(0.28) saturate(1.22) brightness(1.04)", tint: "rgba(245,158,11,0.28)" },
  { id: "cinematic", label: "Cinematic", filter: "contrast(1.18) saturate(1.1) brightness(0.95)", tint: "rgba(15,118,110,0.28)" },
  { id: "cool", label: "Cool", filter: "hue-rotate(18deg) saturate(1.08) brightness(1.02)", tint: "rgba(56,189,248,0.28)" },
  { id: "mono", label: "Mono", filter: "grayscale(1) contrast(1.2)", tint: "rgba(255,255,255,0.12)" },
];

const QUICK_PROMPTS: Array<{ label: string; apply: (prev: DemoState) => DemoState }> = [
  {
    label: "Use Mint Punch + warm look",
    apply: (prev) => ({
      ...prev,
      subtitle: "mint-punch",
      colour: "warm",
      progressBar: true,
      lastCommand: 'Applied: set_subtitle_style("mint-punch"), set_colour("warm")',
    }),
  },
  {
    label: "Add punch zoom & vignette",
    apply: (prev) => ({
      ...prev,
      punchZoom: true,
      vignette: true,
      keywordStack: true,
      lastCommand: 'Applied: add_effect("punch-zoom"), add_effect("vignette"), add_effect("keyword-stack")',
    }),
  },
  {
    label: "Cinematic B&W hook",
    apply: (prev) => ({
      ...prev,
      subtitle: "paper-label",
      colour: "mono",
      punchZoom: true,
      lastCommand: 'Applied: set_colour("mono"), set_subtitle_style("paper-label")',
    }),
  },
  {
    label: "ગુજરાતી: સિનેમેટિક કલર કરો",
    apply: (prev) => ({
      ...prev,
      colour: "cinematic",
      subtitle: "bold-pop",
      progressBar: true,
      lastCommand: 'Applied (Gujarati): set_colour("cinematic"), set_subtitle_style("bold-pop")',
    }),
  },
];

const DEMO_WORDS = ["Lead", "with", "your", "sharpest", "story", "first."];

export function InteractiveEditDemo() {
  const prefersReducedMotion = useReducedMotion();
  const [state, setState] = React.useState<DemoState>(INITIAL_STATE);
  const [wordIdx, setWordIdx] = React.useState(0);

  React.useEffect(() => {
    if (prefersReducedMotion) return;
    const id = setInterval(() => {
      setWordIdx((prev) => (prev + 1) % DEMO_WORDS.length);
    }, 580);
    return () => clearInterval(id);
  }, [prefersReducedMotion]);

  const activeColour = COLOUR_OPTIONS.find((c) => c.id === state.colour) ?? COLOUR_OPTIONS[0]!;
  const progressPct = ((wordIdx + 1) / DEMO_WORDS.length) * 100;

  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
      {/* Left: Interactive 9:16 Preview Stage */}
      <div className="flex justify-center lg:col-span-5">
        <Card
          padding="none"
          className="relative w-full max-w-80 overflow-hidden rounded-3xl border border-white/15 bg-rc-bg p-2.5 shadow-rc-lg"
        >
          <div
            className="relative aspect-9/16 w-full overflow-hidden rounded-2xl border border-white/8 transition-all duration-300"
            style={{ filter: activeColour.filter }}
          >
            {/* Dynamic background scene */}
            <div
              className="absolute inset-0 transition-transform duration-500"
              style={{
                transform: state.punchZoom ? "scale(1.1)" : "scale(1)",
                background: `radial-gradient(circle at 50% 28%, ${activeColour.tint}, transparent 54%), linear-gradient(180deg, #1a1a28 0%, #0b0b0f 100%)`,
              }}
            />
            <div aria-hidden="true" className="absolute inset-0 rc-grid-backdrop opacity-45" />

            {/* Optional Vignette */}
            {state.vignette && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(circle at center, transparent 40%, rgba(0,0,0,0.78) 100%)",
                }}
              />
            )}

            {/* Progress bar effect */}
            {state.progressBar && (
              <div className="absolute inset-x-4 top-4 z-20 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-rc-gradient transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            {/* Optional Keyword Stack behind subject */}
            {state.keywordStack && (
              <div className="pointer-events-none absolute inset-x-0 top-14 z-10 text-center">
                <span className="font-heading text-4xl font-black tracking-tight text-white/20 uppercase">
                  HOOK
                </span>
              </div>
            )}

            {/* Simulated speaker silhouette */}
            <div
              className="relative z-10 flex h-full flex-col items-center justify-center px-5 pb-16 pt-12 transition-transform duration-500"
              style={{ transform: state.punchZoom ? "scale(1.09)" : "scale(1)" }}
            >
              <div className="h-16 w-16 rounded-full border border-white/20 bg-linear-to-b from-white/30 to-white/8 shadow-rc-md" />
              <div className="mt-2 h-24 w-32 rounded-t-[48px] border-x border-t border-white/15 bg-linear-to-b from-white/20 to-rc-surface" />
            </div>

            {/* Live animated subtitle overlay */}
            <div className="absolute inset-x-4 bottom-8 z-20 text-center">
              <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
                {DEMO_WORDS.map((word, idx) => {
                  const isActive = idx === wordIdx;
                  return (
                    <span
                      key={word}
                      className={cn(
                        "transition-all duration-150",
                        state.subtitle === "bold-pop" &&
                          "font-heading text-lg font-black uppercase tracking-tight",
                        state.subtitle === "kinetic-glow" &&
                          "font-heading text-lg font-bold",
                        state.subtitle === "mint-punch" &&
                          "rounded-md px-1.5 py-0.5 font-heading text-base font-extrabold uppercase",
                        state.subtitle === "paper-label" &&
                          "rounded-sm px-1.5 py-0.5 font-heading text-sm font-bold",
                        state.subtitle === "minimal-serif" &&
                          "font-serif text-lg italic tracking-wide",
                        state.subtitle === "bold-pop" &&
                          (isActive
                            ? "scale-110 text-rc-accent-start drop-shadow-[0_0_12px_rgba(255,122,69,0.65)]"
                            : "text-white"),
                        state.subtitle === "kinetic-glow" &&
                          (isActive
                            ? "rounded-md bg-rc-gradient px-1.5 py-0.5 text-white shadow-rc-glow"
                            : "text-white/80"),
                        state.subtitle === "mint-punch" &&
                          (isActive
                            ? "scale-105 bg-emerald-400 text-rc-bg"
                            : "bg-black/45 text-white"),
                        state.subtitle === "paper-label" &&
                          (isActive
                            ? "bg-amber-200 text-rc-bg"
                            : "bg-white/90 text-rc-bg"),
                        state.subtitle === "minimal-serif" &&
                          (isActive
                            ? "underline decoration-rc-accent-start decoration-2 underline-offset-4 text-white"
                            : "text-white/75")
                      )}
                    >
                      {word}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Right: Controls & Prompt Director */}
      <Card padding="lg" className="flex flex-col justify-between gap-6 lg:col-span-7">
        <div className="space-y-5">
          {/* Quick director prompts */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rc-accent-start">
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                Try an edit (no login required)
              </span>
              <button
                type="button"
                onClick={() => setState(INITIAL_STATE)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => setState(qp.apply)}
                  className="rounded-full border border-white/12 bg-rc-raised px-3 py-1.5 text-xs font-medium text-rc-text transition-colors hover:border-rc-accent-start/60 hover:bg-rc-accent-start/15 rc-focus-ring"
                >
                  {qp.label}
                </button>
              ))}
            </div>
          </div>

          {/* Subtitle styles */}
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rc-muted">
              <Captions className="h-3.5 w-3.5" aria-hidden="true" />
              Subtitle style (20 inside editor)
            </span>
            <div className="flex flex-wrap gap-2">
              {SUBTITLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      subtitle: opt.id,
                      lastCommand: `Applied: set_subtitle_style("${opt.id}")`,
                    }))
                  }
                  className={cn(
                    "rounded-rc-md border px-3 py-1.5 text-xs font-medium transition-colors rc-focus-ring",
                    state.subtitle === opt.id
                      ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                      : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Colour grades */}
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rc-muted">
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              Colour grade (16 inside editor)
            </span>
            <div className="flex flex-wrap gap-2">
              {COLOUR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      colour: opt.id,
                      lastCommand: `Applied: set_colour("${opt.id}")`,
                    }))
                  }
                  className={cn(
                    "rounded-rc-md border px-3 py-1.5 text-xs font-medium transition-colors rc-focus-ring",
                    state.colour === opt.id
                      ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                      : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Effects toggles */}
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rc-muted">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Effects (30 inside editor)
            </span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: "punchZoom", label: "Punch Zoom" },
                  { key: "progressBar", label: "Progress Bar" },
                  { key: "vignette", label: "Vignette" },
                  { key: "keywordStack", label: "Keyword Behind" },
                ] as const
              ).map(({ key, label }) => {
                const active = state[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        [key]: !prev[key],
                        lastCommand: `${!prev[key] ? "add_effect" : "remove_effect"}("${key}")`,
                      }))
                    }
                    className={cn(
                      "rounded-rc-md border px-3 py-1.5 text-xs font-medium transition-colors rc-focus-ring",
                      active
                        ? "border-rc-accent-end/70 bg-rc-accent-end/15 text-white"
                        : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
                    )}
                  >
                    {active ? "✓ " : "+ "}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live EditDoc action readout */}
        <motion.div
          key={state.lastCommand}
          initial={prefersReducedMotion ? undefined : { opacity: 0.6, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-rc-md border border-rc-border bg-rc-bg/90 p-3.5 font-mono text-xs text-rc-success"
        >
          {state.lastCommand}
        </motion.div>
      </Card>
    </div>
  );
}
