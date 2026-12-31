"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Captions,
  Crop,
  FolderOpen,
  Keyboard,
  Layers,
  Lock,
  Scissors,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Button, Card } from "@/components/ui";
import { HeroPhonePreview } from "./hero-phone-preview";
import { SubtitleShowcase } from "./subtitle-showcase";
import { ColourLooksShowcase } from "./colour-looks-showcase";
import { SkillsShowcase } from "./skills-showcase";
import { InteractiveEditDemo } from "./interactive-edit-demo";
import { FaqAccordion } from "./faq-accordion";
import { HoverLift, Reveal } from "./reveal";

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Upload your long video",
    description:
      "Drop in a podcast, keynote, interview, or walkthrough. MP4, MOV, and WebM recordings load right into your workspace.",
    icon: Upload,
    accent: "from-rc-accent-start/25 to-transparent",
    visual: (
      <div className="mt-5 flex h-24 items-center justify-center rounded-rc-md border border-dashed border-white/15 bg-rc-bg/70 p-4">
        <div className="flex w-full items-center gap-3 rounded-[10px] border border-white/10 bg-rc-raised px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rc-gradient text-white">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="h-2 w-2/3 rounded-full bg-white/30" />
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-3/4 rounded-full bg-rc-gradient" />
            </div>
          </div>
        </div>
      </div>
    ),
  },
  {
    step: "02",
    title: "Isolate & reframe to 9:16",
    description:
      "ReelCraft structures standout moments into vertical clips with speaker-centered framing guides built for phone screens.",
    icon: Crop,
    accent: "from-rc-accent-end/25 to-transparent",
    visual: (
      <div className="mt-5 flex h-24 items-center justify-center gap-3 rounded-rc-md border border-rc-border bg-rc-bg/70 p-4">
        {/* 16:9 source */}
        <div className="flex h-12 w-20 items-center justify-center rounded-lg border border-white/15 bg-rc-surface">
          <span className="font-mono text-[9px] text-rc-muted">16:9</span>
        </div>
        <ArrowRight className="h-4 w-4 text-rc-accent-start" aria-hidden="true" />
        {/* 9:16 output */}
        <div className="relative flex h-16 w-10 items-center justify-center rounded-lg border border-rc-accent-start/60 bg-rc-gradient/20 shadow-[0_0_16px_rgba(255,61,119,0.2)]">
          <span className="font-mono text-[9px] font-semibold text-white">9:16</span>
        </div>
      </div>
    ),
  },
  {
    step: "03",
    title: "Polish captions & export",
    description:
      "Fine-tune word-synced caption styles, nudge framing zoom, balance audio levels, and export crisp vertical clips.",
    icon: Wand2,
    accent: "from-rc-accent-start/20 via-rc-accent-end/20 to-transparent",
    visual: (
      <div className="mt-5 flex h-24 flex-col justify-center gap-2 rounded-rc-md border border-rc-border bg-rc-bg/70 p-4">
        <div className="flex items-center justify-center gap-1.5">
          <span className="rounded-md bg-white/15 px-2 py-0.5 font-heading text-[11px] font-semibold text-white">
            Sharp
          </span>
          <span className="rounded-md bg-rc-gradient px-2 py-0.5 font-heading text-[11px] font-bold text-white">
            hooks
          </span>
          <span className="rounded-md bg-white/15 px-2 py-0.5 font-heading text-[11px] font-semibold text-white">
            stay.
          </span>
        </div>
        <div className="mx-auto flex w-3/4 items-center gap-1">
          <span className="h-1 flex-1 rounded-full bg-rc-gradient" />
          <span className="h-1 w-6 rounded-full bg-white/15" />
        </div>
      </div>
    ),
  },
] as const;

const TIMELINE_CUTS = [
  { w: "w-[22%]", active: false },
  { w: "w-[34%]", active: true },
  { w: "w-[14%]", active: false },
  { w: "w-[30%]", active: true },
] as const;

export function LandingPage() {
  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />

      <main>
        {/* HERO */}
        <section className="relative overflow-hidden border-b border-white/[0.07]">
          {/* Dual ambient studio key-lights behind hero */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-0 h-[560px] w-[1040px] -translate-x-1/2 -translate-y-1/3 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,122,69,0.22)_0%,rgba(255,61,119,0.17)_38%,transparent_72%)] blur-[72px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 top-24 h-96 w-96 rounded-full bg-[radial-gradient(circle,rgba(255,61,119,0.14)_0%,transparent_70%)] blur-[80px]"
          />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rc-grid-backdrop rc-grid-fade opacity-55" />

          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10 lg:px-8 lg:py-24">
            {/* Hero Copy */}
            <Reveal className="space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-rc-raised/80 px-4 py-1.5 text-xs font-medium text-rc-text shadow-[0_6px_20px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-xl">
                <span className="h-1.5 w-1.5 rounded-full bg-rc-accent-start shadow-[0_0_8px_rgba(255,122,69,0.85)]" aria-hidden="true" />
                <Sparkles className="h-3.5 w-3.5 text-[#FF9566]" aria-hidden="true" />
                <span>Short-form studio for long-form creators</span>
              </div>

              <h1 className="font-heading text-4xl font-bold leading-[1.04] tracking-[-0.04em] text-rc-text sm:text-5xl lg:text-[68px]">
                One long video.
                <br />
                Crisp{" "}
                <span className="font-serif text-[1.14em] font-normal italic tracking-[-0.015em] text-rc-gradient">
                  9:16 reels
                </span>{" "}
                ready to edit.
              </h1>

              <p className="mx-auto max-w-xl text-[15px] leading-relaxed text-rc-muted sm:text-[17px] lg:mx-0">
                Upload a podcast, talk, or stream. ReelCraft turns standout moments into vertical clips with speaker framing, word-synced captions, and a calm dark editor built for speed.
              </p>

              <div className="flex flex-col items-stretch justify-center gap-3 pt-2 sm:flex-row sm:items-center lg:justify-start">
                <Link href="/upload" className="w-full sm:w-auto rounded-rc-md rc-focus-ring">
                  <Button
                    size="lg"
                    variant="primary"
                    fullWidth
                    leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
                  >
                    Upload a video
                  </Button>
                </Link>
                <a href="#how-it-works" className="w-full sm:w-auto rounded-rc-md rc-focus-ring">
                  <Button
                    size="lg"
                    variant="secondary"
                    rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                    fullWidth
                  >
                    How it works
                  </Button>
                </a>
              </div>

              {/* Clean technical pills (no fake counts/testimonials) */}
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-3 text-xs text-rc-muted lg:justify-start">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-rc-accent-start" aria-hidden="true" />
                  1080 × 1920 vertical canvas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-rc-accent-end" aria-hidden="true" />
                  MP4 · MOV · WebM
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-rc-success" aria-hidden="true" />
                  Word-by-word captions
                </span>
              </div>
            </Reveal>

            {/* 9:16 Phone Preview */}
            <div className="flex justify-center lg:justify-end">
              <HeroPhonePreview />
            </div>
          </div>
        </section>

        {/* 3-STEP HOW IT WORKS */}
        <section id="how-it-works" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
            <Reveal className="max-w-2xl space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF8866]">
                Workflow
              </p>
              <h2 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-4xl">
                From raw recording to vertical cut in three steps
              </h2>
              <p className="text-[15px] leading-relaxed text-rc-muted">
                No cluttered timelines or bloated presets. Move straight from source footage to editable 9:16 reels.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {HOW_IT_WORKS_STEPS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <Reveal key={item.step} delay={idx * 0.08} className="h-full">
                    <HoverLift>
                      <Card
                        variant="default"
                        className="group relative flex h-full flex-col justify-between overflow-hidden transition-colors duration-200 hover:border-white/15 hover:bg-rc-raised"
                      >
                        <div
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b opacity-60 transition-opacity group-hover:opacity-90 ${item.accent}`}
                        />
                        <div className="relative z-10 space-y-4">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-rc-md border border-white/12 bg-rc-raised text-[#FF8866] shadow-rc-sm">
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="font-mono text-xs font-semibold tabular-nums text-rc-muted">
                              STEP {item.step}
                            </span>
                          </div>
                          <h3 className="font-heading text-xl font-semibold tracking-[-0.02em] text-rc-text">
                            {item.title}
                          </h3>
                          <p className="text-sm leading-relaxed text-rc-muted">
                            {item.description}
                          </p>
                        </div>
                        <div className="relative z-10">{item.visual}</div>
                      </Card>
                    </HoverLift>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* BENTO GRID OF FEATURES */}
        <section id="features" className="scroll-mt-20 border-t border-rc-border py-20 sm:py-24">
          <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
            <Reveal className="max-w-2xl space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF8866]">
                Features
              </p>
              <h2 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-4xl">
                Built for focused vertical editing
              </h2>
              <p className="text-[15px] leading-relaxed text-rc-muted">
                Every panel is stripped back to the controls that actually shape pacing, legibility, and framing.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12">
              {/* Large Card 1: Smart Framing */}
              <Reveal className="lg:col-span-7">
                <HoverLift>
                  <Card className="group flex h-full flex-col justify-between gap-6 transition-colors duration-200 hover:border-white/15 hover:bg-rc-raised">
                    <div className="space-y-3">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/10 bg-rc-bg text-rc-accent-start">
                        <Crop className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="font-heading text-xl font-semibold text-rc-text">
                        Smart 9:16 subject framing
                      </h3>
                      <p className="max-w-lg text-sm leading-relaxed text-rc-muted">
                        Wide studio shots re-center cleanly into a vertical viewport. Nudge zoom and crop offsets anytime without fighting nested keyframes.
                      </p>
                    </div>

                    {/* Real studio footage 16:9 → 9:16 framing visualizer */}
                    <div className="relative overflow-hidden rounded-[14px] border border-white/[0.08] bg-[#07070b] p-4">
                      <div className="relative mx-auto aspect-video max-w-md overflow-hidden rounded-[10px] border border-white/10 bg-rc-surface">
                        {/* Dimmed wide 16:9 background shot */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/images/hero-creator-portrait.jpg"
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none h-full w-full object-cover object-[50%_26%] opacity-30 blur-[1.5px] grayscale-[40%]"
                        />
                        {/* Active crisp 9:16 crop window centered on subject */}
                        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[31.6%] -translate-x-1/2 overflow-hidden border-x-2 border-rc-accent-start shadow-[0_0_28px_rgba(255,122,69,0.35)]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/hero-creator-portrait.jpg"
                            alt="Smart 9:16 vertical crop locked on speaker"
                            className="h-full w-full object-cover object-[50%_26%] contrast-[1.06] saturate-[1.08]"
                          />
                          <span className="absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-rc-gradient px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider text-white shadow-rc-glow">
                            9:16
                          </span>
                        </div>
                        <span className="pointer-events-none absolute bottom-2 right-2.5 rounded-full border border-white/12 bg-black/65 px-2 py-0.5 font-mono text-[9.5px] text-white/75 backdrop-blur-sm">
                          16:9 Source
                        </span>
                      </div>
                    </div>
                  </Card>
                </HoverLift>
              </Reveal>

              {/* Card 2: Safe-Zone Guides */}
              <Reveal delay={0.06} className="lg:col-span-5">
                <HoverLift>
                  <Card className="group flex h-full flex-col justify-between gap-6 transition-colors duration-200 hover:border-white/15 hover:bg-rc-raised">
                    <div className="space-y-3">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/10 bg-rc-bg text-rc-accent-end">
                        <Layers className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="font-heading text-xl font-semibold text-rc-text">
                        Platform safe-zone guides
                      </h3>
                      <p className="text-sm leading-relaxed text-rc-muted">
                        Visual margin overlays keep hooks and captions clear of likes, comments, and handle bars on every vertical app.
                      </p>
                    </div>

                    <div className="flex h-32 items-center justify-center rounded-[14px] border border-rc-border bg-rc-bg p-4">
                      <div className="relative h-24 w-14 rounded-[10px] border border-white/20 bg-rc-surface">
                        <div className="absolute inset-x-1.5 bottom-5 top-3 rounded-sm border border-dashed border-rc-success/60 bg-rc-success/10" />
                        <div className="absolute bottom-1.5 left-1.5 right-4 h-1.5 rounded-full bg-white/20" />
                        <div className="absolute bottom-3 right-1 flex flex-col gap-1">
                          <span className="h-2 w-2 rounded-full bg-white/25" />
                          <span className="h-2 w-2 rounded-full bg-white/25" />
                        </div>
                      </div>
                    </div>
                  </Card>
                </HoverLift>
              </Reveal>

              {/* Card 3: Hook Cut Timeline */}
              <Reveal delay={0.04} className="lg:col-span-4">
                <HoverLift>
                  <Card className="flex h-full flex-col justify-between gap-6 transition-colors duration-200 hover:border-white/15 hover:bg-rc-raised">
                    <div className="space-y-3">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/10 bg-rc-bg text-rc-accent-start">
                        <Scissors className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="font-heading text-lg font-semibold text-rc-text">
                        Clean beat-based trims
                      </h3>
                      <p className="text-sm leading-relaxed text-rc-muted">
                        Spot active segments at a glance and scrub tight opening lines with precision range controls.
                      </p>
                    </div>

                    <div className="flex gap-1.5 rounded-rc-md border border-rc-border bg-rc-bg p-3">
                      {TIMELINE_CUTS.map((seg, i) => (
                        <div
                          key={i}
                          className={`h-8 rounded-md ${seg.w} ${
                            seg.active
                              ? "bg-rc-gradient shadow-[0_0_12px_rgba(255,61,119,0.25)]"
                              : "bg-white/8"
                          }`}
                        />
                      ))}
                    </div>
                  </Card>
                </HoverLift>
              </Reveal>

              {/* Card 4: Caption Presets */}
              <Reveal delay={0.08} className="lg:col-span-4">
                <HoverLift>
                  <Card className="flex h-full flex-col justify-between gap-6 transition-colors duration-200 hover:border-white/15 hover:bg-rc-raised">
                    <div className="space-y-3">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/10 bg-rc-bg text-rc-accent-end">
                        <Captions className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="font-heading text-lg font-semibold text-rc-text">
                        Reusable caption styles
                      </h3>
                      <p className="text-sm leading-relaxed text-rc-muted">
                        Switch entire clip transcripts between bold, editorial, or kinetic styling in one click.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {["Kinetic", "Bold Pop", "Editorial", "Highlighter"].map((pill, i) => (
                        <span
                          key={pill}
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            i === 0
                              ? "bg-rc-gradient text-white"
                              : "border border-rc-border bg-rc-bg text-rc-muted"
                          }`}
                        >
                          {pill}
                        </span>
                      ))}
                    </div>
                  </Card>
                </HoverLift>
              </Reveal>

              {/* Card 5: Keyboard + Local Privacy */}
              <Reveal delay={0.12} className="lg:col-span-4">
                <HoverLift>
                  <Card className="flex h-full flex-col justify-between gap-6 transition-colors duration-200 hover:border-white/15 hover:bg-rc-raised">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/10 bg-rc-bg text-rc-accent-start">
                          <Keyboard className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/10 bg-rc-bg text-rc-success">
                          <Lock className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                      <h3 className="font-heading text-lg font-semibold text-rc-text">
                        Keyboard-ready & private preview
                      </h3>
                      <p className="text-sm leading-relaxed text-rc-muted">
                        Full focus rings and arrow navigation keep editing fast while preview videos remain in your browser.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-[11px] text-rc-text">
                      <kbd className="rounded-lg border border-white/15 bg-rc-bg px-2.5 py-1 shadow-[inset_0_-2px_0_rgba(255,255,255,0.08)]">
                        Space
                      </kbd>
                      <kbd className="rounded-lg border border-white/15 bg-rc-bg px-2.5 py-1 shadow-[inset_0_-2px_0_rgba(255,255,255,0.08)]">
                        ← →
                      </kbd>
                      <kbd className="rounded-lg border border-white/15 bg-rc-bg px-2.5 py-1 shadow-[inset_0_-2px_0_rgba(255,255,255,0.08)]">
                        Esc
                      </kbd>
                    </div>
                  </Card>
                </HoverLift>
              </Reveal>
            </div>
          </div>
        </section>

        {/* INTERACTIVE TRY-AN-EDIT DEMO */}
        <section id="try-edit" className="scroll-mt-20 border-t border-rc-border py-20 sm:py-24">
          <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6 lg:px-8">
            <Reveal className="max-w-2xl space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF8866]">
                Interactive Demo
              </p>
              <h2 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-4xl">
                Direct the edit in your words
              </h2>
              <p className="text-[15px] leading-relaxed text-rc-muted">
                Test subtitles, colour grades, effects, and multilingual EditDoc commands right here — no sign-in required.
              </p>
            </Reveal>

            <Reveal delay={0.08}>
              <InteractiveEditDemo />
            </Reveal>
          </div>
        </section>

        {/* SUBTITLE STYLE SHOWCASE */}
        <section id="captions" className="scroll-mt-20 border-t border-rc-border py-20 sm:py-24">
          <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6 lg:px-8">
            <Reveal className="max-w-2xl space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF8866]">
                Captions
              </p>
              <h2 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-4xl">
                Subtitle styles that move with every word
              </h2>
              <p className="text-[15px] leading-relaxed text-rc-muted">
                Preview how each preset animates word by word. Switch styles, pause the loop, or replay the beat directly below.
              </p>
            </Reveal>

            <Reveal delay={0.08}>
              <SubtitleShowcase />
            </Reveal>
          </div>
        </section>

        {/* COLOUR GRADING SHOWCASE ("One shot, 16 looks.") */}
        <section id="colour" className="scroll-mt-20 border-t border-rc-border py-20 sm:py-24">
          <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6 lg:px-8">
            <Reveal className="mx-auto max-w-2xl space-y-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF8866]">
                Colour Grades
              </p>
              <h2 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-5xl">
                One shot,{" "}
                <span className="font-serif text-[1.15em] font-normal italic text-rc-gradient">
                  16 looks.
                </span>
              </h2>
              <p className="text-[15px] leading-relaxed text-rc-muted">
                Compare the original shot with any ReelCraft grade. Choose a look, drag the split divider, and tune the intensity slider to see the exact difference.
              </p>
            </Reveal>

            <Reveal delay={0.08}>
              <ColourLooksShowcase />
            </Reveal>
          </div>
        </section>

        {/* SKILLS SHOWCASE ("See the skills.") */}
        <section id="skills" className="scroll-mt-20 border-t border-rc-border py-20 sm:py-24">
          <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6 lg:px-8">
            <Reveal className="max-w-2xl space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF8866]">
                Skills
              </p>
              <h2 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-5xl">
                See the{" "}
                <span className="font-serif text-[1.15em] font-normal italic text-rc-gradient">
                  skills.
                </span>
              </h2>
              <p className="text-[15px] leading-relaxed text-rc-muted">
                Curated combinations of effects, framing, and colour grades ready to apply inside ReelCraft Studio.
              </p>
            </Reveal>

            <Reveal delay={0.08}>
              <SkillsShowcase />
            </Reveal>
          </div>
        </section>

        {/* FAQ ACCORDION */}
        <section id="faq" className="scroll-mt-20 border-t border-rc-border py-20 sm:py-24">
          <div className="mx-auto max-w-3xl space-y-10 px-4 sm:px-6 lg:px-8">
            <Reveal className="space-y-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF8866]">
                FAQ
              </p>
              <h2 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-4xl">
                Common questions
              </h2>
              <p className="text-[15px] text-rc-muted">
                Practical details about formats, framing, captions, and accessibility.
              </p>
            </Reveal>

            <Reveal delay={0.06}>
              <FaqAccordion />
            </Reveal>
          </div>
        </section>

        {/* BOTTOM CTA */}
        <section className="px-4 pb-20 sm:px-6 lg:px-8">
          <Reveal className="mx-auto max-w-7xl">
            <div className="rc-card-sheen relative overflow-hidden rounded-[26px] border border-white/[0.12] bg-rc-surface px-6 py-14 text-center shadow-rc-lg sm:px-12 sm:py-20">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rc-grid-backdrop rc-grid-fade opacity-35"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-rc-gradient opacity-22 blur-[100px]"
              />
              <div className="relative z-10 mx-auto max-w-2xl space-y-5">
                <h2 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-4xl">
                  Ready to turn your next recording into vertical clips?
                </h2>
                <p className="text-[15px] leading-relaxed text-rc-muted">
                  Load a local video file to test the upload pipeline, or explore your generated reels and the component styleguide.
                </p>
                <div className="flex flex-col items-stretch justify-center gap-3 pt-2 sm:flex-row sm:items-center">
                  <Link href="/upload" className="rounded-rc-md rc-focus-ring">
                    <Button
                      size="lg"
                      variant="primary"
                      fullWidth
                      leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
                    >
                      Upload a video
                    </Button>
                  </Link>
                  <Link href="/projects" className="rounded-rc-md rc-focus-ring">
                    <Button
                      size="lg"
                      variant="secondary"
                      fullWidth
                      leftIcon={<FolderOpen className="h-4 w-4" aria-hidden="true" />}
                    >
                      Open Projects
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-rc-border bg-[#09090D]">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="space-y-2">
            <BrandLogo />
            <p className="max-w-xs text-xs leading-relaxed text-rc-muted">
              A focused workspace for reframing long-form video into polished 9:16 reels.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-rc-muted">
            <a href="#how-it-works" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              How it works
            </a>
            <a href="#features" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Features
            </a>
            <a href="#captions" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Captions
            </a>
            <a href="#faq" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              FAQ
            </a>
            <Link href="/projects" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Projects
            </Link>
            <Link href="/generate" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Generate
            </Link>
            <Link href="/help" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Help
            </Link>
            <Link href="/contact" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Contact
            </Link>
            <Link href="/terms" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Terms
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Privacy
            </Link>
            <Link href="/styleguide" className="transition-colors hover:text-rc-text rc-focus-ring rounded">
              Styleguide
            </Link>
          </nav>
        </div>

        <div className="border-t border-white/[0.06]">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 py-5 text-xs text-rc-muted sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <span>© {new Date().getFullYear()} ReelCraft Studio. All rights reserved.</span>
            <span>Private cloud storage · Automatic 7-day export retention.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
