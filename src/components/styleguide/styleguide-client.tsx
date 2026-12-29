"use client";

import * as React from "react";
import {
  Bell,
  Captions,
  Download,
  Flame,
  LayoutGrid,
  Play,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Modal,
  ProgressBar,
  Skeleton,
  Slider,
  Tabs,
  ToastCard,
  Tooltip,
  toast,
  type ButtonVariant,
  type ButtonVisualState,
  type TabOption,
} from "@/components/ui";
import { TokenShowcase } from "./token-showcase";
import { cn } from "@/lib/cn";

const SECTIONS = [
  { id: "tokens-colors", label: "Colors" },
  { id: "tokens-typography", label: "Typography" },
  { id: "tokens-layout", label: "Spacing & Radii" },
  { id: "comp-button", label: "Button" },
  { id: "comp-card", label: "Card" },
  { id: "comp-tabs", label: "Tabs" },
  { id: "comp-slider", label: "Slider" },
  { id: "comp-modal", label: "Modal" },
  { id: "comp-tooltip", label: "Tooltip" },
  { id: "comp-toast", label: "Toast" },
  { id: "comp-skeleton", label: "Skeleton" },
  { id: "comp-progress", label: "ProgressBar" },
] as const;

const STATE_LABELS: Array<{ key: ButtonVisualState; label: string }> = [
  { key: "default", label: "Default" },
  { key: "hover", label: "Hover" },
  { key: "active", label: "Active" },
  { key: "disabled", label: "Disabled" },
  { key: "loading", label: "Loading" },
];

const BUTTON_VARIANTS: Array<{ key: ButtonVariant; label: string }> = [
  { key: "primary", label: "Primary Gradient" },
  { key: "secondary", label: "Secondary Raised" },
  { key: "outline", label: "Outline" },
  { key: "ghost", label: "Ghost" },
  { key: "danger", label: "Danger" },
];

const DEMO_TABS: TabOption[] = [
  { id: "clips", label: "Clips", icon: <Scissors className="h-3.5 w-3.5" />, badge: 4 },
  { id: "captions", label: "Captions", icon: <Captions className="h-3.5 w-3.5" /> },
  { id: "audio", label: "Audio", icon: <Volume2 className="h-3.5 w-3.5" /> },
  { id: "effects", label: "Effects", icon: <Wand2 className="h-3.5 w-3.5" />, disabled: true },
];

function SectionHeading({
  id,
  eyebrow,
  title,
  description,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div id={id} className="scroll-mt-24 space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF8866]">
        {eyebrow}
      </p>
      <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text sm:text-3xl">
        {title}
      </h2>
      <p className="max-w-2xl text-sm leading-relaxed text-rc-muted">{description}</p>
    </div>
  );
}

function StateTag({ label }: { label: string }) {
  return (
    <span className="inline-flex rounded-full border border-rc-border bg-rc-bg px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-rc-muted">
      {label}
    </span>
  );
}

export function StyleguideClient() {
  const [pillTab, setPillTab] = React.useState("clips");
  const [underlineTab, setUnderlineTab] = React.useState("captions");
  const [volume, setVolume] = React.useState(78);
  const [zoom, setZoom] = React.useState(112);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [loadingModalOpen, setLoadingModalOpen] = React.useState(false);
  const [modalExportBusy, setModalExportBusy] = React.useState(false);
  const [simProgress, setSimProgress] = React.useState(64);
  const [isSimulating, setIsSimulating] = React.useState(false);

  const runProgressSimulation = () => {
    setIsSimulating(true);
    setSimProgress(10);
    const id = toast.loading("Rendering 9:16 export…", "Applying kinetic captions & loudness leveling");

    const schedule = [
      { pct: 38, delay: 450 },
      { pct: 72, delay: 950 },
      { pct: 100, delay: 1550 },
    ];

    schedule.forEach(({ pct, delay }) => {
      setTimeout(() => {
        setSimProgress(pct);
        if (pct === 100) {
          setIsSimulating(false);
          toast.update(id, {
            title: "Export complete",
            description: "reel-hook-01-1080x1920.mp4 is ready to download.",
            variant: "success",
            durationMs: 4000,
          });
        }
      }, delay);
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
      {/* Page Hero */}
      <div className="mb-12 rounded-[20px] border border-white/10 bg-rc-surface p-8 shadow-[var(--shadow-rc-md)] sm:p-10 relative overflow-hidden">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-rc-gradient opacity-15 blur-3xl" />
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-rc-raised px-3 py-1 text-xs font-medium text-rc-text">
              <Sparkles className="h-3.5 w-3.5 text-[#FF7A45]" aria-hidden="true" />
              <span>ReelCraft Design System v0.1</span>
            </div>
            <h1 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-5xl">
              Component <span className="text-rc-gradient">Styleguide</span>
            </h1>
            <p className="max-w-2xl text-[15px] leading-relaxed text-rc-muted">
              Complete dark-theme visual language and reusable UI primitives for ReelCraft. Every component is documented with{" "}
              <span className="text-rc-text">default</span>, <span className="text-rc-text">hover</span>,{" "}
              <span className="text-rc-text">active</span>, <span className="text-rc-text">disabled</span>, and{" "}
              <span className="text-rc-text">loading</span> states.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              leftIcon={<Bell className="h-4 w-4" />}
              onClick={() =>
                toast.success("Design system ready", "All 9 components loaded cleanly.")
              }
            >
              Test Toast
            </Button>
            <Button
              variant="secondary"
              leftIcon={<LayoutGrid className="h-4 w-4" />}
              onClick={() => setModalOpen(true)}
            >
              Open Modal
            </Button>
          </div>
        </div>

        {/* Jump pills */}
        <nav
          aria-label="Styleguide sections"
          className="relative z-10 mt-8 flex flex-wrap gap-2 border-t border-rc-border pt-6"
        >
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="rounded-full border border-rc-border bg-rc-bg/70 px-3 py-1.5 text-xs font-medium text-rc-muted transition-colors hover:border-white/20 hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
            >
              {s.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="space-y-20">
        {/* Tokens */}
        <TokenShowcase />

        <div className="border-t border-rc-border" />

        {/* 1. Button */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-button"
            eyebrow="Component · 01"
            title="Button"
            description="Five variants, four sizes, icon slots, Framer Motion press feedback, and explicit loading/disabled handling."
          />

          <Card padding="none" className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-rc-border bg-rc-bg/50 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
                  <th className="px-6 py-4">Variant</th>
                  {STATE_LABELS.map((s) => (
                    <th key={s.key} className="px-4 py-4">
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rc-border">
                {BUTTON_VARIANTS.map(({ key, label }) => (
                  <tr key={key}>
                    <td className="px-6 py-5 text-sm font-medium text-rc-text">{label}</td>
                    {STATE_LABELS.map((s) => (
                      <td key={s.key} className="px-4 py-5">
                        <Button
                          variant={key}
                          size="sm"
                          visualState={s.key}
                          loadingText="Saving…"
                          leftIcon={
                            key === "danger" ? (
                              <Trash2 className="h-3.5 w-3.5" />
                            ) : key === "primary" ? (
                              <Sparkles className="h-3.5 w-3.5" />
                            ) : undefined
                          }
                        >
                          {key === "danger" ? "Delete" : "Generate"}
                        </Button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="flex flex-wrap items-center gap-4">
            <span className="mr-2 text-xs font-semibold uppercase tracking-[0.08em] text-rc-muted">
              Sizes:
            </span>
            <Button size="sm" leftIcon={<Play className="h-3.5 w-3.5" />}>
              Small (36px)
            </Button>
            <Button size="md" leftIcon={<Upload className="h-4 w-4" />}>
              Medium (44px)
            </Button>
            <Button size="lg" leftIcon={<Download className="h-4 w-4" />}>
              Large (48px)
            </Button>
            <Button size="icon" variant="secondary" aria-label="Play preview">
              <Play className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="primary"
              isLoading
              aria-label="Loading preview"
            />
          </Card>
        </section>

        {/* 2. Card */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-card"
            eyebrow="Component · 02"
            title="Card"
            description="20px rounded surfaces for reel items, analytics summaries, and panel groups across all interactive states."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {STATE_LABELS.map((s) => (
              <div key={s.key} className="space-y-2.5">
                <StateTag label={s.label} />
                <Card
                  variant={s.key === "default" ? "default" : "interactive"}
                  visualState={s.key}
                  padding="sm"
                  className="h-44 flex flex-col justify-between"
                >
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-rc-gradient text-white">
                        <Flame className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#FF8866]">96</span>
                    </div>
                    <CardTitle className="mt-2 text-[15px]">Hook Score</CardTitle>
                    <CardDescription className="text-xs">
                      Opening tension peaks at 00:04.
                    </CardDescription>
                  </CardHeader>
                  <div className="text-[11px] font-mono text-rc-muted">9:16 · 00:42</div>
                </Card>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card variant="default">
              <CardHeader>
                <CardTitle>Default Surface</CardTitle>
                <CardDescription>bg-rc-surface (#14141B) with hairline border.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-rc-muted">Used for primary dashboard containers.</p>
              </CardContent>
            </Card>
            <Card variant="raised">
              <CardHeader>
                <CardTitle>Raised Surface</CardTitle>
                <CardDescription>bg-rc-raised (#1C1C26) with deeper elevation.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-rc-muted">Used for nested inspector panels.</p>
              </CardContent>
            </Card>
            <Card variant="glass">
              <CardHeader>
                <CardTitle>Glass Surface</CardTitle>
                <CardDescription>Translucent blur for overlays and dropzones.</CardDescription>
              </CardHeader>
              <CardFooter className="mt-4 pt-3">
                <span className="text-xs text-rc-muted">backdrop-blur-xl</span>
                <Button size="sm" variant="ghost">Inspect</Button>
              </CardFooter>
            </Card>
          </div>
        </section>

        {/* 3. Tabs */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-tabs"
            eyebrow="Component · 03"
            title="Tabs"
            description="Animated Framer Motion layoutId indicator with keyboard Arrow/Home/End navigation in Pill and Underline styles."
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-semibold text-rc-text">
                  Interactive Pill Tabs
                </h3>
                <StateTag label={`Active: ${pillTab}`} />
              </div>
              <Tabs
                items={DEMO_TABS}
                value={pillTab}
                onValueChange={setPillTab}
                variant="pill"
                layoutId="sg-pill-live"
              />
              <p className="text-xs text-rc-muted">
                Note: &ldquo;Effects&rdquo; is disabled. Try clicking or using Left/Right arrow keys.
              </p>
            </Card>

            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-semibold text-rc-text">
                  Interactive Underline Tabs
                </h3>
                <StateTag label={`Active: ${underlineTab}`} />
              </div>
              <Tabs
                items={DEMO_TABS}
                value={underlineTab}
                onValueChange={setUnderlineTab}
                variant="underline"
                layoutId="sg-underline-live"
              />
              <p className="text-xs text-rc-muted">
                Gradient underline bar smoothly tracks the active selection.
              </p>
            </Card>
          </div>

          {/* State Matrix */}
          <Card className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-2.5">
              <StateTag label="Default & Hover" />
              <Tabs
                items={[
                  { id: "a", label: "Clips" },
                  { id: "b", label: "Captions" },
                ]}
                value="a"
                onValueChange={() => undefined}
                previewHoverId="b"
                layoutId="sg-tabs-hover"
              />
            </div>
            <div className="space-y-2.5">
              <StateTag label="Active" />
              <Tabs
                items={[
                  { id: "a", label: "Clips" },
                  { id: "b", label: "Audio" },
                ]}
                value="b"
                onValueChange={() => undefined}
                layoutId="sg-tabs-active"
              />
            </div>
            <div className="space-y-2.5">
              <StateTag label="Disabled" />
              <Tabs
                items={[
                  { id: "a", label: "Clips" },
                  { id: "b", label: "Audio" },
                ]}
                value="a"
                onValueChange={() => undefined}
                disabled
                layoutId="sg-tabs-disabled"
              />
            </div>
            <div className="space-y-2.5">
              <StateTag label="Loading" />
              <Tabs
                items={[
                  { id: "a", label: "Syncing", isLoading: true },
                  { id: "b", label: "Audio" },
                ]}
                value="a"
                onValueChange={() => undefined}
                layoutId="sg-tabs-loading"
              />
            </div>
          </Card>
        </section>

        {/* 4. Slider */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-slider"
            eyebrow="Component · 04"
            title="Slider"
            description="Precision scrubbing control with gradient track, custom glowing thumb, tabular readouts, and keyboard support."
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="space-y-6">
              <h3 className="font-heading text-base font-semibold text-rc-text">
                Live Interactive Sliders
              </h3>
              <Slider
                label="Dialogue Volume"
                value={volume}
                onChange={setVolume}
                min={0}
                max={100}
                unit="%"
                showTicks
              />
              <Slider
                label="Auto-Reframe Zoom"
                value={zoom}
                onChange={setZoom}
                min={100}
                max={150}
                unit="%"
                showTicks
              />
            </Card>

            <Card className="space-y-5">
              <h3 className="font-heading text-base font-semibold text-rc-text">
                State Matrix
              </h3>
              <Slider label="Default" value={42} unit="%" visualState="default" />
              <Slider label="Hover" value={58} unit="%" visualState="hover" />
              <Slider label="Active (Dragging)" value={76} unit="%" visualState="active" />
              <Slider label="Disabled" value={30} unit="%" visualState="disabled" />
              <Slider label="Loading (Syncing)" value={50} unit="%" visualState="loading" />
            </Card>
          </div>
        </section>

        {/* 5. Modal */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-modal"
            eyebrow="Component · 05"
            title="Modal"
            description="Portal-rendered dialog with blurred backdrop, spring enter/exit transitions, Escape close, scroll lock, and loading overlay."
          />

          <Card className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-2.5">
              <StateTag label="Default" />
              <Button fullWidth variant="secondary" onClick={() => setModalOpen(true)}>
                Open Export Modal
              </Button>
            </div>
            <div className="space-y-2.5">
              <StateTag label="Hover Trigger" />
              <Button
                fullWidth
                variant="secondary"
                visualState="hover"
                onClick={() => setModalOpen(true)}
              >
                Hover Preview
              </Button>
            </div>
            <div className="space-y-2.5">
              <StateTag label="Active Trigger" />
              <Button
                fullWidth
                variant="primary"
                visualState="active"
                onClick={() => setModalOpen(true)}
              >
                Active Launch
              </Button>
            </div>
            <div className="space-y-2.5">
              <StateTag label="Disabled" />
              <Button fullWidth variant="secondary" disabled>
                Export Locked
              </Button>
            </div>
            <div className="space-y-2.5">
              <StateTag label="Loading Overlay" />
              <Button
                fullWidth
                variant="primary"
                onClick={() => {
                  setLoadingModalOpen(true);
                  setTimeout(() => setLoadingModalOpen(false), 2400);
                }}
              >
                Preview Busy
              </Button>
            </div>
          </Card>

          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Export 9:16 Reel"
            description="Configure output quality before rendering your vertical clip."
            isLoading={modalExportBusy}
            loadingLabel="Encoding 1080 × 1920 H.264…"
            footer={
              <>
                <Button variant="ghost" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  leftIcon={<Download className="h-4 w-4" />}
                  onClick={() => {
                    setModalExportBusy(true);
                    setTimeout(() => {
                      setModalExportBusy(false);
                      setModalOpen(false);
                      toast.success("Reel exported", "Saved as 1080 × 1920 MP4 (60 FPS).");
                    }, 1500);
                  }}
                >
                  Render & Download
                </Button>
              </>
            }
          >
            <div className="space-y-5">
              <div className="rounded-[12px] border border-rc-border bg-rc-bg/60 p-4 text-sm text-rc-muted">
                Resolution: <span className="font-mono text-rc-text">1080 × 1920</span> · Frame rate:{" "}
                <span className="font-mono text-rc-text">60 FPS</span> · Burn-in captions:{" "}
                <span className="text-rc-success">Enabled</span>
              </div>
              <Slider label="Target Bitrate" value={18} min={8} max={32} unit=" Mbps" showTicks />
            </div>
          </Modal>

          <Modal
            open={loadingModalOpen}
            onClose={() => setLoadingModalOpen(false)}
            title="Syncing Transcript"
            description="This closes automatically after demonstrating the loading state."
            isLoading
            loadingLabel="Analyzing waveform & speaker timestamps…"
          >
            <p className="text-sm text-rc-muted">Preparing clip timeline…</p>
          </Modal>
        </section>

        {/* 6. Tooltip */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-tooltip"
            eyebrow="Component · 06"
            title="Tooltip"
            description="Compact contextual hints animated on hover and keyboard focus. All placements shown live below."
          />

          <Card className="grid grid-cols-1 gap-8 py-10 sm:grid-cols-2 lg:grid-cols-5">
            <div className="flex flex-col items-center gap-4">
              <StateTag label="Default (Hover Me)" />
              <Tooltip content="Trim clip to active hook" placement="top">
                <Button size="sm" variant="secondary">Hover Trigger</Button>
              </Tooltip>
            </div>
            <div className="flex flex-col items-center gap-4">
              <StateTag label="Hover (Open Top)" />
              <Tooltip content="96% Hook Score" placement="top" forceOpen>
                <Button size="sm" variant="secondary" visualState="hover">Top</Button>
              </Tooltip>
            </div>
            <div className="flex flex-col items-center gap-4">
              <StateTag label="Active (Open Bottom)" />
              <Tooltip content="Auto-tracking speaker" placement="bottom" forceOpen>
                <Button size="sm" variant="primary" visualState="active">Bottom</Button>
              </Tooltip>
            </div>
            <div className="flex flex-col items-center gap-4">
              <StateTag label="Disabled" />
              <Tooltip content="Suppressed" disabled forceOpen>
                <Button size="sm" variant="secondary" disabled>Disabled</Button>
              </Tooltip>
            </div>
            <div className="flex flex-col items-center gap-4">
              <StateTag label="Loading" />
              <Tooltip content="Fetching score…" isLoading placement="top" forceOpen>
                <Button size="sm" variant="outline">Loading</Button>
              </Tooltip>
            </div>
          </Card>
        </section>

        {/* 7. Toast */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-toast"
            eyebrow="Component · 07"
            title="Toast"
            description="Zustand-powered notification stack with progress countdowns, action links, and five semantic variants."
          />

          <Card className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => toast({ title: "Auto-save enabled", description: "Changes sync to your project store." })}
            >
              Trigger Default
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => toast.success("Reel exported!", "Ready in 1080 × 1920 vertical HD.")}
            >
              Trigger Success
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => toast.warning("Clip exceeds 60s", "Shorten for Instagram Reels compatibility.")}
            >
              Trigger Warning
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => toast.error("Upload failed", "Check video codec and try again.")}
            >
              Trigger Error
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const id = toast.loading("Detecting speakers…", "This takes ~2 seconds.");
                setTimeout(() => toast.dismiss(id), 2200);
              }}
            >
              Trigger Loading
            </Button>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <StateTag label="Default" />
              <ToastCard
                toast={{
                  title: "Caption style updated",
                  description: "Applied Kinetic Bold to 14 segments.",
                  variant: "default",
                  dismissible: true,
                  durationMs: 0,
                }}
                onDismiss={() => undefined}
              />
            </div>
            <div className="space-y-2">
              <StateTag label="Hover" />
              <ToastCard
                visualState="hover"
                toast={{
                  title: "3 viral hooks detected",
                  description: "Average retention score: 91/100.",
                  variant: "success",
                  dismissible: true,
                  durationMs: 0,
                }}
                onDismiss={() => undefined}
              />
            </div>
            <div className="space-y-2">
              <StateTag label="Active" />
              <ToastCard
                visualState="active"
                toast={{
                  title: "Clip copied to clipboard",
                  description: "Paste the preview link anywhere.",
                  variant: "default",
                  dismissible: true,
                  durationMs: 0,
                  action: { label: "Open Link", onClick: () => undefined },
                }}
                onDismiss={() => undefined}
              />
            </div>
            <div className="space-y-2">
              <StateTag label="Disabled" />
              <ToastCard
                visualState="disabled"
                toast={{
                  title: "Offline queue paused",
                  description: "Reconnect to resume cloud render.",
                  variant: "warning",
                  dismissible: true,
                  durationMs: 0,
                }}
                onDismiss={() => undefined}
              />
            </div>
            <div className="space-y-2">
              <StateTag label="Error" />
              <ToastCard
                toast={{
                  title: "Unsupported audio track",
                  description: "Convert AC-3 audio to AAC and retry.",
                  variant: "error",
                  dismissible: true,
                  durationMs: 0,
                }}
                onDismiss={() => undefined}
              />
            </div>
            <div className="space-y-2">
              <StateTag label="Loading" />
              <ToastCard
                visualState="loading"
                toast={{
                  title: "Transcribing episode…",
                  description: "Estimated 18 seconds remaining.",
                  variant: "loading",
                  dismissible: false,
                  durationMs: 0,
                }}
              />
            </div>
          </div>
        </section>

        {/* 8. Skeleton */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-skeleton"
            eyebrow="Component · 08"
            title="Skeleton"
            description="Shimmer placeholders tuned for dark #1C1C26 surfaces, including a native 9:16 reel frame preset."
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="space-y-4">
              <StateTag label="Loading (Shimmer Active)" />
              <div className="flex items-center gap-3">
                <Skeleton variant="circle" />
                <div className="flex-1 space-y-2">
                  <Skeleton variant="text" className="w-3/4" />
                  <Skeleton variant="text" className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton variant="rect" className="h-28" />
            </Card>

            <Card className="space-y-4">
              <StateTag label="Idle (Static / Reduced Motion)" />
              <div className="flex items-center gap-3">
                <Skeleton variant="circle" state="idle" />
                <div className="flex-1 space-y-2">
                  <Skeleton variant="text" state="idle" className="w-3/4" />
                  <Skeleton variant="text" state="idle" className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton variant="rect" state="idle" className="h-28" />
            </Card>

            <Card className="space-y-4">
              <StateTag label="9:16 Reel Placeholder (Disabled)" />
              <div className="mx-auto w-32">
                <Skeleton variant="reel" state="disabled" />
              </div>
            </Card>
          </div>
        </section>

        {/* 9. ProgressBar */}
        <section className="space-y-6">
          <SectionHeading
            id="comp-progress"
            eyebrow="Component · 09"
            title="ProgressBar"
            description="Smooth animated upload, analysis, and export meters with determinate percentages and indeterminate loading state."
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-heading text-base font-semibold text-rc-text">
                  Interactive Render Simulator
                </h3>
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={isSimulating}
                  loadingText="Rendering…"
                  onClick={runProgressSimulation}
                >
                  Simulate Export
                </Button>
              </div>
              <ProgressBar
                label="Export Pipeline"
                value={simProgress}
                showValue
                size="lg"
                variant={simProgress >= 100 ? "success" : "accent"}
                description="H.264 1080 × 1920 · Auto-captions burned in"
              />
              <div className="space-y-4 pt-2 border-t border-rc-border">
                <ProgressBar label="Success" value={100} showValue variant="success" size="sm" />
                <ProgressBar label="Warning" value={72} showValue variant="warning" size="sm" />
                <ProgressBar label="Danger" value={28} showValue variant="danger" size="sm" />
              </div>
            </Card>

            <Card className="space-y-6">
              <h3 className="font-heading text-base font-semibold text-rc-text">
                State Matrix
              </h3>
              <ProgressBar label="Default" value={45} showValue />
              <ProgressBar
                label="Hover / Focused Highlight"
                value={68}
                showValue
                className={cn("rounded-[12px] bg-white/[0.03] p-2 -m-2 ring-1 ring-white/10")}
              />
              <ProgressBar label="Active Upload" value={84} showValue size="lg" />
              <ProgressBar label="Disabled / Paused" value={52} showValue disabled />
              <ProgressBar label="Loading (Indeterminate)" isLoading showValue />
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}
