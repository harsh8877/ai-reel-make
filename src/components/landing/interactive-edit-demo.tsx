"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Captions,
  CornerDownLeft,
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

const PORTRAIT_SRC = "/images/colour-demo-portrait.jpg";

const INITIAL_STATE: DemoState = {
  subtitle: "kinetic-glow",
  colour: "natural",
  punchZoom: false,
  progressBar: true,
  vignette: false,
  keywordStack: false,
  lastCommand: "Ready — click any prompt, toggle a control, or type your own instruction.",
};

const SUBTITLE_OPTIONS: Array<{ id: DemoSubtitle; label: string }> = [
  { id: "kinetic-glow", label: "Kinetic Glow" },
  { id: "bold-pop", label: "Bold Pop" },
  { id: "mint-punch", label: "Mint Punch" },
  { id: "paper-label", label: "Paper Label" },
  { id: "minimal-serif", label: "Minimal Serif" },
];

const COLOUR_OPTIONS: Array<{ id: DemoColour; label: string; filter: string; swatch: string }> = [
  {
    id: "natural",
    label: "Natural",
    filter: "none",
    swatch: "linear-gradient(135deg,#9ca3af,#4b5563)",
  },
  {
    id: "warm",
    label: "Warm",
    filter: "sepia(0.28) saturate(1.25) brightness(1.04)",
    swatch: "linear-gradient(135deg,#fb923c,#d97706)",
  },
  {
    id: "cinematic",
    label: "Cinematic",
    filter: "contrast(1.22) saturate(1.12) brightness(0.94)",
    swatch: "linear-gradient(135deg,#0f766e,#f97316)",
  },
  {
    id: "cool",
    label: "Cool",
    filter: "hue-rotate(18deg) saturate(1.08) brightness(1.02) contrast(1.06)",
    swatch: "linear-gradient(135deg,#38bdf8,#6366f1)",
  },
  {
    id: "mono",
    label: "Mono",
    filter: "grayscale(1) contrast(1.28) brightness(0.96)",
    swatch: "linear-gradient(135deg,#f4f4f5,#27272a)",
  },
];

const QUICK_PROMPTS: Array<{ label: string; apply: (prev: DemoState) => DemoState }> = [
  {
    label: "Mint Punch + warm look",
    apply: (prev) => ({
      ...prev,
      subtitle: "mint-punch",
      colour: "warm",
      progressBar: true,
      lastCommand: 'set_subtitle_style("mint-punch") · set_colour("warm")',
    }),
  },
  {
    label: "Punch zoom & vignette",
    apply: (prev) => ({
      ...prev,
      punchZoom: true,
      vignette: true,
      keywordStack: true,
      lastCommand: 'add_effect("punch-zoom") · add_effect("vignette") · add_effect("keyword-stack")',
    }),
  },
  {
    label: "Cinematic B&W hook",
    apply: (prev) => ({
      ...prev,
      subtitle: "paper-label",
      colour: "mono",
      punchZoom: true,
      vignette: true,
      lastCommand: 'set_colour("mono") · set_subtitle_style("paper-label")',
    }),
  },
  {
    label: "ગુજરાતી: સિનેમેટિક કલર કરો",
    apply: (prev) => ({
      ...prev,
      colour: "cinematic",
      subtitle: "bold-pop",
      progressBar: true,
      lastCommand: '(Gujarati) set_colour("cinematic") · set_subtitle_style("bold-pop")',
    }),
  },
];

const DEMO_WORDS = ["Lead", "with", "your", "sharpest", "story", "first."];

function parseNaturalCommand(raw: string, prev: DemoState): DemoState {
  const q = raw.toLowerCase();
  const next = { ...prev };
  const applied: string[] = [];

  if (q.includes("warm") || q.includes("gold") || q.includes("ગરમ")) {
    next.colour = "warm";
    applied.push('set_colour("warm")');
  } else if (q.includes("cinematic") || q.includes("film") || q.includes("સિનેમેટિક")) {
    next.colour = "cinematic";
    applied.push('set_colour("cinematic")');
  } else if (q.includes("cool") || q.includes("blue") || q.includes("ઠંડો")) {
    next.colour = "cool";
    applied.push('set_colour("cool")');
  } else if (q.includes("mono") || q.includes("black") || q.includes("b&w") || q.includes("bw")) {
    next.colour = "mono";
    applied.push('set_colour("mono")');
  } else if (q.includes("natural") || q.includes("normal")) {
    next.colour = "natural";
    applied.push('set_colour("natural")');
  }

  if (q.includes("mint")) {
    next.subtitle = "mint-punch";
    applied.push('set_subtitle_style("mint-punch")');
  } else if (q.includes("bold")) {
    next.subtitle = "bold-pop";
    applied.push('set_subtitle_style("bold-pop")');
  } else if (q.includes("serif") || q.includes("minimal") || q.includes("editorial")) {
    next.subtitle = "minimal-serif";
    applied.push('set_subtitle_style("minimal-serif")');
  } else if (q.includes("paper") || q.includes("label")) {
    next.subtitle = "paper-label";
    applied.push('set_subtitle_style("paper-label")');
  } else if (q.includes("glow") || q.includes("kinetic")) {
    next.subtitle = "kinetic-glow";
    applied.push('set_subtitle_style("kinetic-glow")');
  }

  if (q.includes("zoom") || q.includes("punch")) {
    next.punchZoom = true;
    applied.push('add_effect("punch-zoom")');
  }
  if (q.includes("vignette") || q.includes("dark")) {
    next.vignette = true;
    applied.push('add_effect("vignette")');
  }
  if (q.includes("keyword") || q.includes("behind") || q.includes("hook")) {
    next.keywordStack = true;
    applied.push('add_effect("keyword-stack")');
  }
  if (q.includes("bar") || q.includes("progress")) {
    next.progressBar = true;
    applied.push('add_effect("progress-bar")');
  }

  if (applied.length === 0) {
    next.colour = "cinematic";
    next.punchZoom = !prev.punchZoom;
    applied.push(`interpreted("${raw.slice(0, 32)}") → set_colour("cinematic")`);
  }

  next.lastCommand = applied.join(" · ");
  return next;
}

export function InteractiveEditDemo() {
  const prefersReducedMotion = useReducedMotion();
  const [state, setState] = React.useState<DemoState>(INITIAL_STATE);
  const [wordIdx, setWordIdx] = React.useState(0);
  const [promptInput, setPromptInput] = React.useState("");

  React.useEffect(() => {
    if (prefersReducedMotion) return;
    const id = setInterval(() => {
      setWordIdx((prev) => (prev + 1) % DEMO_WORDS.length);
    }, 580);
    return () => clearInterval(id);
  }, [prefersReducedMotion]);

  const activeColour = COLOUR_OPTIONS.find((c) => c.id === state.colour) ?? COLOUR_OPTIONS[0]!;
  const progressPct = ((wordIdx + 1) / DEMO_WORDS.length) * 100;

  const handleRunPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed) return;
    setState((prev) => parseNaturalCommand(trimmed, prev));
    setPromptInput("");
  };

  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
      {/* Left: Interactive 9:16 Preview Stage using real studio footage */}
      <div className="flex justify-center lg:col-span-5">
        <div className="relative w-full max-w-[320px]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 rounded-[36px] bg-[radial-gradient(circle_at_50%_40%,rgba(255,122,69,0.2),rgba(255,61,119,0.14),transparent_70%)] blur-[48px]"
          />
          <Card
            padding="none"
            className="relative overflow-hidden rounded-4xl border border-white/[0.14] bg-[#0e0e14] p-2.5 shadow-[0_32px_80px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.16)]"
          >
            <div className="relative aspect-9/16 w-full overflow-hidden rounded-3xl border border-white/8 bg-rc-bg">
              {/* Real portrait footage layer with live colour grade & zoom */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={PORTRAIT_SRC}
                alt="Interactive ReelCraft live edit preview"
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_18%] transition-all duration-500 ease-out"
                style={{
                  filter: activeColour.filter,
                  transform: state.punchZoom ? "scale(1.14)" : "scale(1.02)",
                }}
              />

              {/* Subtle bottom scrim for subtitle readability */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/38 via-transparent to-black/82"
              />

              {/* Optional Vignette */}
              {state.vignette && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                  style={{
                    background:
                      "radial-gradient(circle at center, transparent 36%, rgba(0,0,0,0.82) 100%)",
                  }}
                />
              )}

              {/* Optional Progress Bar */}
              {state.progressBar && (
                <div className="absolute inset-x-4 top-4 z-20 h-0.75 overflow-hidden rounded-full bg-white/25 backdrop-blur-sm">
                  <div
                    className="h-full rounded-full bg-rc-gradient shadow-[0_0_10px_rgba(255,61,119,0.5)] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}

              {/* Top live look pill */}
              <div className="absolute left-3.5 top-7 z-20 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/50 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-md">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ background: activeColour.swatch }}
                />
                <span>{activeColour.label}</span>
              </div>

              {/* Optional Keyword Stack behind upper frame */}
              {state.keywordStack && (
                <motion.div
                  initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="pointer-events-none absolute inset-x-0 top-12 z-10 text-center"
                >
                  <span className="font-heading text-[62px] font-black leading-none tracking-tighter text-white/28 uppercase drop-shadow-[0_6px_24px_rgba(0,0,0,0.5)]">
                    HOOK
                  </span>
                </motion.div>
              )}

              {/* Live animated subtitle overlay */}
              <div className="absolute inset-x-4 bottom-8 z-20 text-center">
                <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1.5">
                  {DEMO_WORDS.map((word, idx) => {
                    const isActive = idx === wordIdx;
                    return (
                      <span
                        key={word}
                        className={cn(
                          "transition-all duration-150",
                          state.subtitle === "bold-pop" &&
                            "font-heading text-[19px] font-black uppercase tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]",
                          state.subtitle === "kinetic-glow" &&
                            "font-heading text-[19px] font-bold drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]",
                          state.subtitle === "mint-punch" &&
                            "rounded-md px-1.5 py-0.5 font-heading text-base font-extrabold uppercase",
                          state.subtitle === "paper-label" &&
                            "rounded-[5px] px-2 py-0.5 font-heading text-sm font-bold shadow-md",
                          state.subtitle === "minimal-serif" &&
                            "font-serif text-[26px] leading-tight italic tracking-wide drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]",
                          state.subtitle === "bold-pop" &&
                            (isActive
                              ? "scale-110 text-rc-accent-start drop-shadow-[0_0_16px_rgba(255,122,69,0.7)]"
                              : "text-white"),
                          state.subtitle === "kinetic-glow" &&
                            (isActive
                              ? "rounded-lg bg-rc-gradient px-2 py-0.5 text-white shadow-rc-glow"
                              : "text-white/90"),
                          state.subtitle === "mint-punch" &&
                            (isActive
                              ? "scale-105 bg-emerald-400 text-rc-bg shadow-[0_6px_18px_rgba(52,211,153,0.45)]"
                              : "bg-black/60 text-white backdrop-blur-sm"),
                          state.subtitle === "paper-label" &&
                            (isActive
                              ? "bg-amber-200 text-rc-bg scale-105"
                              : "bg-white/95 text-rc-bg"),
                          state.subtitle === "minimal-serif" &&
                            (isActive
                              ? "text-white underline decoration-rc-accent-start decoration-2 underline-offset-4"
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
      </div>

      {/* Right: Studio Director Panel */}
      <Card
        padding="lg"
        className="flex flex-col justify-between gap-6 border-white/10 bg-rc-surface/90 lg:col-span-7"
      >
        <div className="space-y-6">
          {/* Natural-language prompt input */}
          <form onSubmit={handleRunPrompt} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF9566]">
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                Live Edit Director (no login required)
              </span>
              <button
                type="button"
                onClick={() => setState(INITIAL_STATE)}
                className="inline-flex items-center gap-1 rounded-full border border-transparent px-2.5 py-1 text-[11px] font-medium text-rc-muted transition-colors hover:border-white/10 hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            </div>

            <div className="group relative flex items-center rounded-2xl border border-white/10 bg-rc-bg/85 p-1.5 transition-all focus-within:border-rc-accent-start/60 focus-within:shadow-[0_0_0_3px_rgba(255,122,69,0.14)]">
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder='Try "warm look with minimal serif and punch zoom"…'
                aria-label="Enter an editing command"
                className="h-10 flex-1 bg-transparent px-3 text-sm text-rc-text placeholder:text-rc-muted/60 outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rc-gradient px-3.5 text-xs font-semibold text-white shadow-rc-glow transition-all hover:brightness-110 active:scale-95 rc-focus-ring"
              >
                <span>Apply</span>
                <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-0.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => setState(qp.apply)}
                  className="rounded-full border border-white/10 bg-rc-raised/80 px-3 py-1.5 text-[11.5px] font-medium text-rc-text/90 transition-all hover:border-rc-accent-start/50 hover:bg-rc-accent-start/12 hover:text-white rc-focus-ring"
                >
                  {qp.label}
                </button>
              ))}
            </div>
          </form>

          {/* Divider */}
          <div className="h-px bg-linear-to-r from-transparent via-white/10 to-transparent" aria-hidden="true" />

          {/* Subtitle styles */}
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rc-muted">
              <Captions className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
              Subtitle style <span className="text-rc-muted/60">(20 inside editor)</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {SUBTITLE_OPTIONS.map((opt) => {
                const active = state.subtitle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        subtitle: opt.id,
                        lastCommand: `set_subtitle_style("${opt.id}")`,
                      }))
                    }
                    className={cn(
                      "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all rc-focus-ring",
                      active
                        ? "border-transparent bg-rc-gradient text-white shadow-rc-glow"
                        : "border-white/8 bg-rc-bg/65 text-rc-muted hover:border-white/20 hover:text-rc-text"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Colour grades */}
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rc-muted">
              <Palette className="h-3.5 w-3.5 text-rc-accent-end" aria-hidden="true" />
              Colour grade <span className="text-rc-muted/60">(16 inside editor)</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {COLOUR_OPTIONS.map((opt) => {
                const active = state.colour === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        colour: opt.id,
                        lastCommand: `set_colour("${opt.id}")`,
                      }))
                    }
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all rc-focus-ring",
                      active
                        ? "border-rc-accent-start/70 bg-rc-accent-start/18 text-white shadow-[0_0_16px_rgba(255,122,69,0.2)]"
                        : "border-white/8 bg-rc-bg/65 text-rc-muted hover:border-white/20 hover:text-rc-text"
                    )}
                  >
                    <span
                      aria-hidden="true"
                      style={{ background: opt.swatch }}
                      className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30"
                    />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Effects toggles */}
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rc-muted">
              <Sparkles className="h-3.5 w-3.5 text-[#FF9566]" aria-hidden="true" />
              Effects <span className="text-rc-muted/60">(30 inside editor)</span>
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
                      "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all rc-focus-ring",
                      active
                        ? "border-rc-accent-end/70 bg-rc-accent-end/18 text-white"
                        : "border-white/8 bg-rc-bg/65 text-rc-muted hover:border-white/20 hover:text-rc-text"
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

        {/* Live EditDoc command console readout */}
        <motion.div
          key={state.lastCommand}
          initial={prefersReducedMotion ? undefined : { opacity: 0.65, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-[#07070b] px-4 py-3 font-mono text-[11.5px] text-rc-success shadow-[inset_0_2px_6px_rgba(0,0,0,0.5)]"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-rc-success shadow-[0_0_8px_rgba(52,211,153,0.75)]" aria-hidden="true" />
          <span className="truncate">{state.lastCommand}</span>
        </motion.div>
      </Card>
    </div>
  );
}
