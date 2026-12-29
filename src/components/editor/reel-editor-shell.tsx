"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Captions,
  Download,
  Flame,
  Pause,
  Play,
  Scissors,
  Sliders,
  Sparkles,
  Volume2,
} from "lucide-react";
import {
  Button,
  Card,
  Modal,
  ProgressBar,
  Slider,
  Tabs,
  Tooltip,
  toast,
} from "@/components/ui";
import { formatDuration } from "@/lib/format";
import { useProjectStore } from "@/stores/project-store";
import type { CaptionStyle } from "@/types/reel";
import { cn } from "@/lib/cn";

const CAPTION_STYLES: Array<{ id: CaptionStyle; label: string; desc: string }> = [
  { id: "kinetic", label: "Kinetic", desc: "Dynamic word pop with gradient emphasis" },
  { id: "bold-pop", label: "Bold Pop", desc: "High-contrast centered punchlines" },
  { id: "minimal", label: "Minimal", desc: "Clean editorial lower-third line" },
  { id: "subtitle", label: "Subtitle", desc: "Classic subtle boxed transcript" },
];

export function ReelEditorShell({ reelId }: { reelId: string }) {
  const reel = useProjectStore((s) => s.reels.find((r) => r.id === reelId));
  const updateReelSettings = useProjectStore((s) => s.updateReelSettings);

  const [inspectorTab, setInspectorTab] = React.useState("captions");
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [playheadSec, setPlayheadSec] = React.useState(4);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const [isExporting, setIsExporting] = React.useState(false);

  React.useEffect(() => {
    if (!isPlaying || !reel) return;
    const timer = setInterval(() => {
      setPlayheadSec((prev) => (prev + 0.5 >= reel.durationSec ? 0 : prev + 0.5));
    }, 500);
    return () => clearInterval(timer);
  }, [isPlaying, reel]);

  if (!reel) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-8">
        <Card padding="lg" className="space-y-4">
          <h1 className="font-heading text-2xl font-semibold text-rc-text">Reel not found</h1>
          <p className="text-sm text-rc-muted">
            This reel may have been removed or the session was reset.
          </p>
          <div className="pt-2">
            <Link href="/">
              <Button leftIcon={<ArrowLeft className="h-4 w-4" />}>Back to ReelCraft</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const startExport = () => {
    setIsExporting(true);
    setExportProgress(16);
    const tid = toast.loading("Exporting 9:16 reel…", reel.title);
    setTimeout(() => setExportProgress(58), 550);
    setTimeout(() => setExportProgress(92), 1100);
    setTimeout(() => {
      setExportProgress(100);
      setIsExporting(false);
      updateReelSettings(reel.id, { status: "exported" });
      toast.update(tid, {
        title: "Export ready",
        description: `${reel.title} rendered at 1080 × 1920 (60 FPS).`,
        variant: "success",
        durationMs: 4200,
      });
    }, 1600);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
      {/* Top toolbar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/">
            <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Back
            </Button>
          </Link>
          <div>
            <h1 className="font-heading text-xl font-semibold tracking-[-0.02em] text-rc-text sm:text-2xl">
              {reel.title}
            </h1>
            <p className="text-xs text-rc-muted font-mono tabular-nums">
              {formatDuration(reel.durationSec)} · 9:16 Vertical · Hook Score {reel.viralScore}
            </p>
          </div>
        </div>

        <Button
          variant="primary"
          leftIcon={<Download className="h-4 w-4" />}
          onClick={() => {
            setExportProgress(0);
            setExportOpen(true);
          }}
        >
          Export Reel
        </Button>
      </div>

      {/* Main split workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_400px]">
        {/* Preview Stage */}
        <Card padding="lg" className="flex flex-col items-center justify-center gap-6 bg-rc-surface">
          <div
            className={cn(
              "relative aspect-[9/16] w-full max-w-[320px] overflow-hidden rounded-[20px] border border-white/15 bg-gradient-to-b shadow-[var(--shadow-rc-lg)]",
              reel.accentGradient
            )}
          >
            <div className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-50" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0B0B0F] via-[#0B0B0F]/65 to-transparent" />

            <div className="relative z-10 flex h-full flex-col justify-between p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0B0B0F]/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                  <Flame className="h-3 w-3 text-[#FF7A45]" />
                  {reel.viralScore}
                </span>
                <span className="rounded-full border border-white/10 bg-[#0B0B0F]/75 px-2.5 py-1 font-mono text-[11px] tabular-nums text-rc-text">
                  {formatDuration(playheadSec)} / {formatDuration(reel.durationSec)}
                </span>
              </div>

              <div className="space-y-4">
                <div
                  className="mx-auto text-center transition-transform duration-200"
                  style={{ transform: `scale(${Math.min(1.12, reel.zoom / 100)})` }}
                >
                  <p
                    className={cn(
                      "rounded-[12px] px-4 py-3 text-white",
                      reel.captionStyle === "kinetic" &&
                        "bg-black/55 font-heading text-lg font-bold tracking-[-0.02em] border border-[#FF7A45]/35",
                      reel.captionStyle === "bold-pop" &&
                        "bg-rc-gradient font-heading text-base font-extrabold uppercase tracking-wide",
                      reel.captionStyle === "minimal" &&
                        "bg-black/35 font-sans text-sm font-medium backdrop-blur-md",
                      reel.captionStyle === "subtitle" &&
                        "bg-black/80 font-sans text-xs font-medium"
                    )}
                  >
                    “{reel.hookQuote}”
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Playback controls */}
          <div className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-center gap-3">
              <Tooltip content={isPlaying ? "Pause preview" : "Play preview"}>
                <Button
                  size="icon"
                  variant="primary"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? "Pause preview" : "Play preview"}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
                </Button>
              </Tooltip>
              <div className="flex-1">
                <Slider
                  label="Timeline"
                  value={playheadSec}
                  onChange={setPlayheadSec}
                  min={0}
                  max={reel.durationSec}
                  step={0.5}
                  formatValue={(v) => formatDuration(v)}
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Inspector Panel */}
        <Card className="space-y-6">
          <Tabs
            items={[
              { id: "captions", label: "Captions", icon: <Captions className="h-3.5 w-3.5" /> },
              { id: "frame", label: "Framing", icon: <Sliders className="h-3.5 w-3.5" /> },
              { id: "audio", label: "Audio", icon: <Volume2 className="h-3.5 w-3.5" /> },
            ]}
            value={inspectorTab}
            onValueChange={setInspectorTab}
            layoutId="editor-inspector-tabs"
            className="w-full justify-between"
          />

          {inspectorTab === "captions" && (
            <div className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-rc-muted">
                Caption Preset
              </p>
              <div className="space-y-2.5">
                {CAPTION_STYLES.map((style) => {
                  const selected = reel.captionStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => {
                        updateReelSettings(reel.id, { captionStyle: style.id });
                        toast.success("Caption style updated", style.label);
                      }}
                      className={cn(
                        "w-full rounded-[12px] border p-3.5 text-left transition-all rc-focus-ring",
                        selected
                          ? "border-[#FF7A45]/60 bg-[#FF7A45]/10"
                          : "border-rc-border bg-rc-bg/50 hover:border-white/20 hover:bg-rc-raised"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-heading text-sm font-semibold text-rc-text">
                          {style.label}
                        </span>
                        {selected && <Sparkles className="h-3.5 w-3.5 text-[#FF7A45]" />}
                      </div>
                      <p className="mt-1 text-xs text-rc-muted">{style.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {inspectorTab === "frame" && (
            <div className="space-y-6">
              <Slider
                label="Auto-Reframe Zoom"
                value={reel.zoom}
                min={100}
                max={140}
                unit="%"
                showTicks
                onChange={(zoom) => updateReelSettings(reel.id, { zoom })}
              />
              <div className="rounded-[12px] border border-rc-border bg-rc-bg/60 p-4 text-xs leading-relaxed text-rc-muted">
                <Scissors className="mb-2 h-4 w-4 text-[#FF7A45]" />
                Speaker face-tracking locks onto the upper-third safe zone so captions never obstruct expressions.
              </div>
            </div>
          )}

          {inspectorTab === "audio" && (
            <div className="space-y-6">
              <Slider
                label="Master Volume"
                value={reel.volume}
                min={0}
                max={100}
                unit="%"
                showTicks
                onChange={(volume) => updateReelSettings(reel.id, { volume })}
              />
              <ProgressBar
                label="Loudness Target (-14 LUFS)"
                value={Math.min(100, reel.volume)}
                variant="success"
                showValue
                size="sm"
              />
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Vertical Reel"
        description="Render 1080 × 1920 MP4 with burned-in captions."
        footer={
          <>
            <Button variant="ghost" onClick={() => setExportOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              isLoading={isExporting}
              loadingText="Rendering…"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={startExport}
            >
              Start Render
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-[12px] border border-rc-border bg-rc-bg/60 p-4 text-xs text-rc-muted space-y-1">
            <p className="text-rc-text font-medium">{reel.title}</p>
            <p className="font-mono">1080 × 1920 · 60 FPS · {reel.captionStyle} captions</p>
          </div>
          {exportProgress > 0 && (
            <ProgressBar
              label={exportProgress >= 100 ? "Export complete" : "Rendering frames…"}
              value={exportProgress}
              variant={exportProgress >= 100 ? "success" : "accent"}
              showValue
              size="md"
            />
          )}
        </div>
      </Modal>
    </div>
  );
}
