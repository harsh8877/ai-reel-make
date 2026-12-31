"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw } from "lucide-react";
import { Button, Card, Tabs, type TabOption } from "@/components/ui";
import { cn } from "@/lib/cn";

type StyleId = "kinetic" | "bold-pop" | "editorial" | "highlighter" | "outline";

interface SubtitlePreset {
  id: StyleId;
  name: string;
  tagline: string;
  fontMeta: string;
  pacingMeta: string;
  contrastMeta: string;
  backdrop: string;
  words: string[];
  accentWords: number[];
}

const PRESETS: SubtitlePreset[] = [
  {
    id: "kinetic",
    name: "Kinetic Glow",
    tagline: "Smooth word pop with the signature warm-to-pink accent pill.",
    fontMeta: "Space Grotesk · 700",
    pacingMeta: "420 ms / word",
    contrastMeta: "High (dark scrim)",
    backdrop: "from-rc-accent-start/25 via-rc-raised to-rc-bg",
    words: ["Great", "hooks", "create", "curiosity", "in", "one", "beat."],
    accentWords: [1, 3],
  },
  {
    id: "bold-pop",
    name: "Bold Pop",
    tagline: "Punchy uppercase bursts tailored for fast-paced tutorials.",
    fontMeta: "Space Grotesk · 800",
    pacingMeta: "360 ms / word",
    contrastMeta: "Maximum (solid pill)",
    backdrop: "from-rc-accent-end/25 via-[#161622] to-rc-bg",
    words: ["Cut", "every", "pause", "that", "slows", "the", "story."],
    accentWords: [2, 6],
  },
  {
    id: "editorial",
    name: "Editorial Clean",
    tagline: "Calm, refined lower-third captions that let the speaker breathe.",
    fontMeta: "Inter · 500",
    pacingMeta: "520 ms / word",
    contrastMeta: "Balanced (glass bar)",
    backdrop: "from-[#60A5FA]/20 via-rc-surface to-rc-bg",
    words: ["Clarity", "always", "outlasts", "noisy", "visual", "tricks."],
    accentWords: [0, 2],
  },
  {
    id: "highlighter",
    name: "Highlighter",
    tagline: "Soft sweeping marker underline emphasizing key takeaway terms.",
    fontMeta: "Space Grotesk · 600",
    pacingMeta: "460 ms / word",
    contrastMeta: "High (crisp white)",
    backdrop: "from-[#FBBF24]/18 via-[#181824] to-rc-bg",
    words: ["Frame", "the", "face", "high,", "keep", "text", "clear."],
    accentWords: [2, 6],
  },
  {
    id: "outline",
    name: "Minimal Stroke",
    tagline: "Airy transparent typography for high-resolution talking heads.",
    fontMeta: "Space Grotesk · 700",
    pacingMeta: "440 ms / word",
    contrastMeta: "Adaptive shadow",
    backdrop: "from-[#A78BFA]/20 via-[#151520] to-rc-bg",
    words: ["Record", "once,", "publish", "across", "every", "screen."],
    accentWords: [2, 5],
  },
];

const TAB_ITEMS: TabOption[] = PRESETS.map((p) => ({
  id: p.id,
  label: p.name,
}));

export function SubtitleShowcase() {
  const prefersReducedMotion = useReducedMotion();
  const [selectedId, setSelectedId] = React.useState<StyleId>("kinetic");
  const [isPlaying, setIsPlaying] = React.useState(true);
  const [wordIndex, setWordIndex] = React.useState(0);

  const preset = PRESETS.find((p) => p.id === selectedId) ?? PRESETS[0]!;
  const paceMs = selectedId === "bold-pop" ? 380 : selectedId === "editorial" ? 560 : 460;

  React.useEffect(() => {
    setWordIndex(0);
  }, [selectedId]);

  React.useEffect(() => {
    if (prefersReducedMotion || !isPlaying) return;
    const timer = setInterval(() => {
      setWordIndex((prev) => (prev + 1) % (preset.words.length + 2));
    }, paceMs);
    return () => clearInterval(timer);
  }, [prefersReducedMotion, isPlaying, paceMs, preset.words.length]);

  const effectiveIndex = prefersReducedMotion
    ? preset.words.length - 1
    : Math.min(wordIndex, preset.words.length - 1);

  return (
    <div className="space-y-8">
      {/* Preset tabs */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="overflow-x-auto pb-1">
          <Tabs
            items={TAB_ITEMS}
            value={selectedId}
            onValueChange={(v) => setSelectedId(v as StyleId)}
            layoutId="subtitle-showcase-tabs"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="secondary"
            disabled={Boolean(prefersReducedMotion)}
            onClick={() => setIsPlaying((p) => !p)}
            leftIcon={
              isPlaying ? (
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {isPlaying ? "Pause" : "Play"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setWordIndex(0);
              setIsPlaying(true);
            }}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Replay
          </Button>
        </div>
      </div>

      {/* Main Showcase Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        {/* Animated Stage */}
        <Card
          padding="none"
          className={cn(
            "relative flex min-h-85 flex-col justify-between overflow-hidden border border-white/[0.12] bg-linear-to-br p-6 sm:min-h-95 sm:p-10",
            preset.backdrop
          )}
        >
          {/* Real studio footage blurred backdrop so legibility is judged on real video */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-creator-portrait.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover object-[50%_25%] opacity-28 blur-[10px] saturate-75"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/55 via-black/35 to-black/72"
          />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rc-grid-backdrop rc-grid-fade opacity-45" />

          {/* Top caption chrome */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-rc-muted">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-rc-bg/70 px-3 py-1 backdrop-blur-md">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  isPlaying && !prefersReducedMotion
                    ? "bg-rc-accent-end animate-pulse"
                    : "bg-rc-muted"
                )}
              />
              <span className="font-medium text-rc-text">{preset.name}</span>
            </span>
            <span className="rounded-full border border-white/10 bg-rc-bg/70 px-3 py-1 font-mono text-[11px] tabular-nums backdrop-blur-md">
              Word {effectiveIndex + 1} / {preset.words.length}
            </span>
          </div>

          {/* Word-by-word animated sentence */}
          <div className="relative z-10 my-10 flex items-center justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={preset.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className={cn(
                  "flex max-w-xl flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center",
                  preset.id === "editorial" &&
                    "rounded-2xl border border-white/12 bg-rc-bg/65 px-6 py-4 backdrop-blur-md",
                  preset.id === "kinetic" &&
                    "rounded-rc-lg border border-white/10 bg-rc-bg/55 px-6 py-5 backdrop-blur-md"
                )}
              >
                {preset.words.map((word, idx) => {
                  const revealed = prefersReducedMotion ? true : idx <= wordIndex;
                  const isCurrent = prefersReducedMotion
                    ? preset.accentWords.includes(idx)
                    : idx === wordIndex;
                  const isAccent = preset.accentWords.includes(idx);

                  return (
                    <motion.span
                      key={`${preset.id}-${word}-${idx}`}
                      animate={
                        prefersReducedMotion
                          ? { opacity: 1, y: 0, scale: 1 }
                          : {
                              opacity: revealed ? 1 : 0.16,
                              y: revealed ? 0 : 8,
                              scale: isCurrent ? 1.08 : 1,
                            }
                      }
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className={cn(
                        "relative inline-block transition-colors duration-150",
                        preset.id === "kinetic" && [
                          "rounded-[10px] px-2 py-0.5 font-heading text-2xl font-bold tracking-[-0.025em] sm:text-4xl",
                          isCurrent && "bg-rc-gradient text-white shadow-rc-glow",
                          !isCurrent && revealed && (isAccent ? "text-[#FF9566]" : "text-white"),
                          !revealed && "text-white/25",
                        ],
                        preset.id === "bold-pop" && [
                          "rounded-[10px] px-2.5 py-1 font-heading text-2xl font-extrabold uppercase tracking-[0.02em] sm:text-4xl",
                          isCurrent && "bg-white text-rc-bg shadow-[0_8px_24px_rgba(255,255,255,0.2)]",
                          !isCurrent && revealed && (isAccent ? "bg-rc-accent-end text-white" : "text-white"),
                          !revealed && "text-white/25",
                        ],
                        preset.id === "editorial" && [
                          "font-sans text-xl font-medium tracking-[-0.01em] sm:text-3xl",
                          isCurrent ? "text-[#FF9566]" : revealed ? "text-rc-text" : "text-white/20",
                        ],
                        preset.id === "highlighter" && [
                          "font-heading text-2xl font-semibold tracking-[-0.02em] sm:text-4xl px-1",
                          revealed ? "text-white" : "text-white/20",
                        ],
                        preset.id === "outline" && [
                          "font-heading text-2xl font-bold tracking-[-0.02em] sm:text-4xl",
                          revealed && !isAccent && "text-transparent [-webkit-text-stroke:1.5px_rgba(244,244,246,0.9)]",
                          revealed && isAccent && "text-rc-gradient",
                          !revealed && "text-transparent [-webkit-text-stroke:1px_rgba(255,255,255,0.18)]",
                        ]
                      )}
                    >
                      {preset.id === "highlighter" && revealed && (isCurrent || isAccent) && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0.5 -z-10 h-3 rounded-sm bg-rc-accent-start/45"
                        />
                      )}
                      {word}
                    </motion.span>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom timing rail */}
          <div className="relative z-10 flex items-center gap-1.5" aria-hidden="true">
            {preset.words.map((_, idx) => {
              const filled = prefersReducedMotion ? true : idx <= wordIndex;
              return (
                <div
                  key={idx}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors duration-200",
                    filled ? "bg-rc-gradient" : "bg-white/12"
                  )}
                />
              );
            })}
          </div>
        </Card>

        {/* Preset Spec Card */}
        <Card className="flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF8866]">
              Active Style Preset
            </p>
            <h3 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text">
              {preset.name}
            </h3>
            <p className="text-sm leading-relaxed text-rc-muted">{preset.tagline}</p>
          </div>

          <dl className="space-y-3 border-t border-rc-border pt-5 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-rc-muted">Typography</dt>
              <dd className="font-mono text-xs text-rc-text">{preset.fontMeta}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-rc-muted">Word Pacing</dt>
              <dd className="font-mono text-xs text-rc-text">{preset.pacingMeta}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-rc-muted">Legibility</dt>
              <dd className="font-mono text-xs text-rc-text">{preset.contrastMeta}</dd>
            </div>
          </dl>

          <p className="rounded-rc-md border border-rc-border bg-rc-bg/60 p-3 text-xs leading-relaxed text-rc-muted">
            {prefersReducedMotion
              ? "Reduced motion detected: words render statically with accent highlights."
              : "Every preset automatically respects vertical safe zones so captions clear app buttons."}
          </p>
        </Card>
      </div>
    </div>
  );
}
