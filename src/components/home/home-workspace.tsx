"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Palette, Sparkles, Wand2 } from "lucide-react";
import { Button, Tabs } from "@/components/ui";
import { VideoUploadZone } from "@/components/upload/video-upload-zone";
import { ReelCard } from "@/components/reels/reel-card";
import { useProjectStore } from "@/stores/project-store";

export function HomeWorkspace() {
  const reels = useProjectStore((s) => s.reels);
  const [filter, setFilter] = React.useState("all");

  const filteredReels = React.useMemo(() => {
    if (filter === "all") return reels;
    return reels.filter((r) => r.status === filter);
  }, [reels, filter]);

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:px-8 sm:py-16">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[20px] border border-white/[0.08] bg-rc-surface px-6 py-12 shadow-[var(--shadow-rc-lg)] sm:px-12 sm:py-16">
        <div className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-60" />
        <div className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full bg-[#FF3D77]/20 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-28 -left-28 h-80 w-80 rounded-full bg-[#FF7A45]/15 blur-[100px]" />

        <div className="relative z-10 mx-auto max-w-3xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-rc-raised/90 px-3.5 py-1.5 text-xs font-medium text-rc-text shadow-[var(--shadow-rc-sm)]">
            <Sparkles className="h-3.5 w-3.5 text-[#FF7A45]" aria-hidden="true" />
            <span>Auto-framed 9:16 Reels from any long video</span>
          </div>

          <h1 className="font-heading text-4xl font-bold tracking-[-0.035em] leading-[1.08] text-rc-text sm:text-6xl">
            Turn long videos into{" "}
            <span className="text-rc-gradient">viral 9:16 reels.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-rc-muted sm:text-[17px]">
            Upload podcasts, keynotes, or streams. ReelCraft surfaces high-retention hooks, crops speakers automatically, and lets you polish every caption.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a href="#upload">
              <Button size="lg" variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Start Creating
              </Button>
            </a>
            <Link href="/styleguide">
              <Button size="lg" variant="secondary" leftIcon={<Palette className="h-4 w-4" />}>
                View Styleguide
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Upload Dropzone */}
      <section className="space-y-4">
        <VideoUploadZone />
      </section>

      {/* Generated Reels Grid */}
      <section className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF8866]">
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>AI Highlight Cuts</span>
            </div>
            <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text sm:text-3xl">
              Generated Reels
            </h2>
          </div>

          <Tabs
            items={[
              { id: "all", label: "All", badge: reels.length },
              { id: "ready", label: "Ready" },
              { id: "exported", label: "Exported" },
              { id: "draft", label: "Draft" },
            ]}
            value={filter}
            onValueChange={setFilter}
            layoutId="home-reel-filter"
          />
        </div>

        {filteredReels.length === 0 ? (
          <div className="rounded-[20px] border border-rc-border bg-rc-surface p-12 text-center text-sm text-rc-muted">
            No reels match this filter yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredReels.map((reel) => (
              <ReelCard key={reel.id} reel={reel} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
