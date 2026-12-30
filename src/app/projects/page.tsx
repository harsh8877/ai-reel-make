"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Film, Plus, RefreshCw, Wand2 } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { AuthGate } from "@/components/auth/auth-gate";
import { Button, Card, ProgressBar, Skeleton, Tabs } from "@/components/ui";
import { ReelCard } from "@/components/reels/reel-card";
import { listClips, listProjects } from "@/lib/api";
import { formatDuration, formatFileSize } from "@/lib/format";
import { useProjectStore } from "@/stores/project-store";

export default function ProjectsPage() {
  return (
    <div className="min-h-screen bg-rc-bg">
      <AppHeader />
      <main>
        <AuthGate
          title="Sign in to view your projects"
          description="Access your uploaded videos and generated 9:16 reels securely."
        >
          <ProjectsInner />
        </AuthGate>
      </main>
    </div>
  );
}

function ProjectsInner() {
  const projects = useProjectStore((s) => s.projects);
  const clips = useProjectStore((s) => s.clips);
  const setProjects = useProjectStore((s) => s.setProjects);
  const setClips = useProjectStore((s) => s.setClips);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState("all");

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [fetchedProjects, fetchedClips] = await Promise.all([
        listProjects(),
        listClips(),
      ]);
      setProjects(fetchedProjects);
      setClips(fetchedClips);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load projects.");
    } finally {
      setLoading(false);
    }
  }, [setProjects, setClips]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredClips = React.useMemo(() => {
    if (filter === "all") return clips;
    return clips.filter((c) => c.status === filter);
  }, [clips, filter]);

  return (
    <div className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6 lg:px-8">
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text">
              Projects
            </h1>
            <p className="text-sm text-rc-muted">
              Your uploaded source videos and generated 9:16 reel batches.
            </p>
          </div>
          <Link href="/upload">
            <Button leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
              Upload a video
            </Button>
          </Link>
        </div>

        {loading && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {[0, 1].map((i) => (
              <Card key={i} className="space-y-4">
                <Skeleton variant="text" className="h-6 w-2/3" />
                <Skeleton variant="text" className="h-3.5 w-1/2" />
                <Skeleton variant="rect" className="h-3 rounded-full" />
              </Card>
            ))}
          </div>
        )}

        {!loading && error && (
          <Card padding="lg" className="flex flex-col items-center gap-4 py-12 text-center">
            <AlertCircle className="h-8 w-8 text-rc-danger" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="font-heading text-lg font-semibold text-rc-text">
                Could not load projects
              </h2>
              <p className="text-sm text-rc-muted">{error}</p>
            </div>
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void loadData()}
            >
              Retry
            </Button>
          </Card>
        )}

        {!loading && !error && projects.length === 0 && (
          <Card padding="lg" className="py-14 text-center space-y-4">
            <Film className="mx-auto h-9 w-9 text-rc-muted" aria-hidden="true" />
            <h2 className="font-heading text-xl font-semibold text-rc-text">
              No projects yet
            </h2>
            <p className="mx-auto max-w-md text-sm text-rc-muted">
              Upload your first MP4, MOV, or WebM video to automatically extract editable 9:16 reels.
            </p>
            <Link href="/upload" className="inline-block pt-2">
              <Button leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
                Upload a video
              </Button>
            </Link>
          </Card>
        )}

        {!loading && !error && projects.length > 0 && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {projects.map((project) => {
              const jobProgress = project.latestJob?.progress ?? (project.status === "ready" ? 100 : 0);
              return (
                <Link
                  key={project._id}
                  href={`/projects/${project._id}`}
                  className="group block rounded-rc-lg rc-focus-ring"
                >
                  <Card variant="interactive" className="h-full space-y-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-rc-md border border-white/10 bg-rc-raised text-rc-accent-start">
                          <Film className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="space-y-1">
                          <h2 className="font-heading text-lg font-semibold text-rc-text transition-colors group-hover:text-white">
                            {project.title}
                          </h2>
                          <p className="font-mono text-xs text-rc-muted">
                            {project.resolution ?? "—"} ·{" "}
                            {project.durationSec ? formatDuration(project.durationSec) : "—"} ·{" "}
                            {formatFileSize(project.fileSizeBytes)}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full border border-white/10 bg-rc-bg px-2.5 py-1 text-[11px] font-medium capitalize text-rc-text">
                        {project.status.replace("_", " ")}
                      </span>
                    </div>

                    <ProgressBar
                      value={jobProgress}
                      label={
                        project.status === "ready"
                          ? `${project.reelsCount ?? 0} reels extracted`
                          : project.latestJob?.message ?? project.status
                      }
                      showValue
                      variant={
                        project.status === "ready"
                          ? "success"
                          : project.status === "failed"
                            ? "danger"
                            : "accent"
                      }
                      size="sm"
                    />

                    <div className="flex items-center justify-between border-t border-rc-border pt-4 text-xs text-rc-muted">
                      <span>{new Date(project.createdAt).toLocaleDateString()}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#FF8866] transition-transform duration-150 group-hover:translate-x-0.5">
                        View reels <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {!loading && !error && clips.length > 0 && (
        <section className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF8866]">
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Your Clips</span>
              </div>
              <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text sm:text-3xl">
                Generated 9:16 Reels
              </h2>
            </div>

            <div className="overflow-x-auto pb-1">
              <Tabs
                items={[
                  { id: "all", label: "All", badge: clips.length },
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

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredClips.map((clip) => (
              <ReelCard key={clip._id} clip={clip} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
