"use client";

import Link from "next/link";
import { Film, Plus, ArrowRight } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { Button, Card, ProgressBar } from "@/components/ui";
import { formatDuration, formatFileSize } from "@/lib/format";
import { useProjectStore } from "@/stores/project-store";

export default function ProjectsPage() {
  const projects = useProjectStore((s) => s.projects);

  return (
    <div className="min-h-screen bg-rc-bg">
      <AppHeader />
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-12 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text">
              Projects
            </h1>
            <p className="text-sm text-rc-muted">
              Long-form uploads and their extracted 9:16 reel batches.
            </p>
          </div>
          <Link href="/#upload">
            <Button leftIcon={<Plus className="h-4 w-4" />}>New Upload</Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {projects.map((project) => (
            <Card key={project.id} variant="interactive" className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-white/10 bg-rc-raised text-[#FF7A45]">
                    <Film className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-heading text-lg font-semibold text-rc-text">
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
                label={project.status === "ready" ? `${project.reelsCount} reels extracted` : "Analyzing source…"}
                showValue
                variant={project.status === "ready" ? "success" : "accent"}
                size="sm"
              />

              <div className="flex items-center justify-between border-t border-rc-border pt-4 text-xs text-rc-muted">
                <span>Uploaded {project.uploadedAt}</span>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 font-medium text-[#FF8866] hover:text-[#FF7A45] rc-focus-ring rounded"
                >
                  Open Reels <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
