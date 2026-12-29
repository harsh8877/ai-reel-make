"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Film, Plus, Wand2 } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { Button, Card, ProgressBar, Tabs } from "@/components/ui";
import { ReelCard } from "@/components/reels/reel-card";
import { formatDuration, formatFileSize } from "@/lib/format";
import { useProjectStore } from "@/stores/project-store";

export default function ProjectsPage() {
  const projects = useProjectStore((s) => s.projects);
  const reels = useProjectStore((s) => s.reels);
  const [filter, setFilter] = React.useState("all");

  const filteredReels = React.useMemo(() => {
    if (filter === "all") return reels;
    return reels.filter((r) => r.status === filter);
  }, [reels, filter]);

  return (
    <div className="min-h-screen bg-rc-bg">
      <AppHeader />
      <main className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6 lg:px-8">
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text">
                Projects
              </h1>
              <p className="text-sm text-rc-muted">
                Source recordings and their extracted 9:16 reel batches.
              </p>
            </div>
            <Link href="/upload">
              <Button leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
                Upload a video
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {projects.map((project) => (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className="group block rounded-[20px] rc-focus-ring"
              >
                <Card variant="interactive" className="h-full space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-white/10 bg-rc-raised text-[#FF7A45]">
                        <Film className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="space-y-1">
                        <h2 className="font-heading text-lg font-semibold text-rc-text group-hover:text-white transition-colors">
                          {project.title}
                        </h2>
                        <p className="font-mono text-xs text-rc-muted">
                          {project.resolution} · {formatDuration(project.durationSec)} ·{" "}
                          {formatFileSize(project.fileSizeBytes)}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-white/10 bg-rc-bg px-2.5 py-1 text-[11px] font-medium capitalize text-rc-text">
                      {project.status}
                    </span>
                  </div>

                  <ProgressBar
                    value={project.progress}
                    label={
                      project.status === "ready"
                        ? `${project.reelsCount} reels extracted`
                        : "Analyzing source…"
                    }
                    showValue
                    variant={project.status === "ready" ? "success" : "accent"}
                    size="sm"
                  />

                  <div className="flex items-center justify-between border-t border-rc-border pt-4 text-xs text-rc-muted">
                    <span>Uploaded {project.uploadedAt}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#FF8866] transition-transform duration-150 group-hover:translate-x-0.5">
                      View reels <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF8866]">
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Extracted Clips</span>
              </div>
              <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text sm:text-3xl">
                Generated 9:16 Reels
              </h2>
            </div>

            <div className="overflow-x-auto pb-1">
              <Tabs
                items={[
                  { id: "all", label: "All", badge: reels.length },
                  { id: "ready", label: "Ready" },
                  { id: "exported", label: "Exported" },
                  { id: "draft", label: "Draft" },
                ]}
                value={filter}
                onValueChange={setFilter}
                layoutId="projects-reel-filter"
              />
            </div>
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
      </main>
    </div>
  );
}
