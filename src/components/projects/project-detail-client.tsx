"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Film,
  Flame,
  HardDrive,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  Button,
  Card,
  Modal,
  Skeleton,
  Slider,
  Tabs,
  toast,
} from "@/components/ui";
import { ProjectReelCard } from "./project-reel-card";
import { ApiError, deleteReelById, fetchProjectById } from "@/lib/api";
import { formatDuration, formatFileSize } from "@/lib/format";
import { useProjectStore } from "@/stores/project-store";
import type { ReelClip, SourceProject } from "@/types/reel";
import { cn } from "@/lib/cn";

type ViewMode = "live" | "loading" | "empty" | "error";

export function ProjectDetailClient({ projectId }: { projectId: string }) {
  const prefersReducedMotion = useReducedMotion();

  const projects = useProjectStore((s) => s.projects);
  const allReels = useProjectStore((s) => s.reels);
  const deleteReel = useProjectStore((s) => s.deleteReel);
  const restoreReel = useProjectStore((s) => s.restoreReel);

  const [loadStatus, setLoadStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadedProject, setLoadedProject] = React.useState<SourceProject | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string>("");
  const [reloadNonce, setReloadNonce] = React.useState(0);

  // Subtle prototype state switcher so loading/empty/error states are easy to inspect
  const [viewMode, setViewMode] = React.useState<ViewMode>("live");

  // Preview modal state
  const [previewReel, setPreviewReel] = React.useState<ReelClip | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [playheadSec, setPlayheadSec] = React.useState(0);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = React.useState<ReelClip | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const projectReels = React.useMemo(
    () => allReels.filter((r) => r.projectId === projectId),
    [allReels, projectId]
  );

  // Load project via mock API service
  React.useEffect(() => {
    let active = true;
    setLoadStatus("loading");
    setErrorMessage("");

    fetchProjectById(projectId, useProjectStore.getState().projects, 420)
      .then((proj) => {
        if (!active) return;
        setLoadedProject(proj);
        setLoadStatus("ready");
      })
      .catch((err) => {
        if (!active) return;
        const msg =
          err instanceof ApiError
            ? err.detail ?? err.message
            : "We couldn't load this project right now.";
        setErrorMessage(msg);
        setLoadStatus("error");
      });

    return () => {
      active = false;
    };
  }, [projectId, reloadNonce]);

  // Live project sync if store updated (e.g. reelsCount after deletion)
  const currentProject = React.useMemo(
    () => projects.find((p) => p.id === projectId) ?? loadedProject,
    [projects, projectId, loadedProject]
  );

  // Preview playback simulation
  React.useEffect(() => {
    if (!previewReel || !isPlaying) return;
    const timer = setInterval(() => {
      setPlayheadSec((prev) => (prev + 0.5 >= previewReel.durationSec ? 0 : prev + 0.5));
    }, 500);
    return () => clearInterval(timer);
  }, [previewReel, isPlaying]);

  const openPreview = (reel: ReelClip) => {
    setPreviewReel(reel);
    setPlayheadSec(0);
    setIsPlaying(true);
  };

  const closePreview = () => {
    setIsPlaying(false);
    setPreviewReel(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteReelById(deleteTarget.id);
      const removed = deleteReel(deleteTarget.id);
      setDeleteTarget(null);
      if (removed) {
        toast({
          title: "Reel deleted",
          description: `"${removed.title}" was removed from this project.`,
          variant: "default",
          durationMs: 5500,
          action: {
            label: "Undo",
            onClick: () => {
              restoreReel(removed);
              toast.success("Reel restored", removed.title);
            },
          },
        });
      }
    } catch {
      toast.error("Delete failed", "Please try deleting this reel again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const effectiveState: "loading" | "error" | "empty" | "ready" =
    viewMode === "loading"
      ? "loading"
      : viewMode === "error"
        ? "error"
        : viewMode === "empty"
          ? "empty"
          : loadStatus === "loading"
            ? "loading"
            : loadStatus === "error"
              ? "error"
              : projectReels.length === 0
                ? "empty"
                : "ready";

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      {/* Breadcrumb + State Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/projects"
          className="inline-flex w-fit items-center gap-2 rounded-[10px] px-2 py-1 text-sm font-medium text-rc-muted transition-colors hover:bg-white/[0.05] hover:text-rc-text rc-focus-ring"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Projects</span>
        </Link>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <span className="shrink-0 text-[11px] font-medium uppercase tracking-[0.08em] text-rc-muted">
            View state:
          </span>
          <Tabs
            items={[
              { id: "live", label: "Live" },
              { id: "loading", label: "Loading" },
              { id: "empty", label: "Empty" },
              { id: "error", label: "Error" },
            ]}
            value={viewMode}
            onValueChange={(v) => setViewMode(v as ViewMode)}
            layoutId="project-detail-state-tabs"
          />
        </div>
      </div>

      {/* LOADING STATE */}
      {effectiveState === "loading" && (
        <div className="space-y-8" aria-busy="true" aria-label="Loading project reels">
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center gap-4">
              <Skeleton variant="rect" className="h-14 w-24 shrink-0 rounded-[12px]" />
              <div className="flex-1 space-y-2.5">
                <Skeleton variant="text" className="h-6 w-2/5" />
                <Skeleton variant="text" className="h-3.5 w-1/3" />
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-[20px] border border-rc-border bg-rc-surface p-3"
              >
                <Skeleton variant="reel" />
                <div className="space-y-2 px-1 pb-1">
                  <Skeleton variant="text" className="w-4/5" />
                  <Skeleton variant="text" className="h-3 w-full" />
                  <Skeleton variant="text" className="h-3 w-2/3" />
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2 pt-2">
                    <Skeleton variant="rect" className="h-9 rounded-[12px]" />
                    <Skeleton variant="rect" className="h-9 rounded-[12px]" />
                    <Skeleton variant="rect" className="h-9 w-9 rounded-[12px]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ERROR STATE */}
      {effectiveState === "error" && (
        <Card padding="lg" className="mx-auto max-w-2xl py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] border border-rc-danger/30 bg-rc-danger/10 text-rc-danger">
            <AlertCircle className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-5 font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text">
            Couldn&apos;t load project reels
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-rc-muted">
            {viewMode === "error"
              ? "Simulated network interruption while fetching generated reels. Retry to restore the project view."
              : errorMessage || "This project could not be loaded."}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={() => {
                setViewMode("live");
                setReloadNonce((n) => n + 1);
              }}
            >
              Retry
            </Button>
            <Link href="/projects">
              <Button variant="secondary">Back to Projects</Button>
            </Link>
          </div>
        </Card>
      )}

      {/* READY OR EMPTY HEADER */}
      {(effectiveState === "ready" || effectiveState === "empty") && (
        <>
          <Card padding="lg" className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4 min-w-0">
              <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-white/10 bg-rc-raised text-[#FF7A45]">
                {currentProject?.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={currentProject.thumbnailUrl}
                    alt={`Thumbnail of ${currentProject.title}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Film className="h-6 w-6" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-rc-raised px-2.5 py-0.5 text-[11px] font-medium text-rc-muted">
                    <Sparkles className="h-3 w-3 text-[#FF7A45]" aria-hidden="true" />
                    {effectiveState === "empty" ? "0 reels" : `${projectReels.length} reels generated`}
                  </span>
                </div>
                <h1 className="truncate font-heading text-2xl font-bold tracking-[-0.025em] text-rc-text sm:text-3xl">
                  {currentProject?.title ?? "Project Reels"}
                </h1>
                {currentProject && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-rc-muted">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatDuration(currentProject.durationSec)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <HardDrive className="h-3 w-3" aria-hidden="true" />
                      {formatFileSize(currentProject.fileSizeBytes)}
                    </span>
                    <span>{currentProject.resolution}</span>
                  </div>
                )}
              </div>
            </div>

            <Link href="/upload" className="shrink-0 rounded-[12px] rc-focus-ring">
              <Button
                variant="secondary"
                leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
              >
                Upload another video
              </Button>
            </Link>
          </Card>

          {/* EMPTY STATE */}
          {effectiveState === "empty" && (
            <Card padding="lg" className="py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] border border-white/10 bg-rc-raised text-rc-muted">
                <Film className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-5 font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text">
                No reels in this project yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-rc-muted">
                Upload a new video to extract 9:16 clips, or switch back to Live view if you were previewing the empty state.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link href="/upload">
                  <Button
                    variant="primary"
                    leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
                  >
                    Upload a video
                  </Button>
                </Link>
                {viewMode === "empty" && (
                  <Button variant="secondary" onClick={() => setViewMode("live")}>
                    Show project reels
                  </Button>
                )}
              </div>
            </Card>
          )}

          {/* READY GRID */}
          {effectiveState === "ready" && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
            >
              {projectReels.map((reel) => (
                <ProjectReelCard
                  key={reel.id}
                  reel={reel}
                  onPreview={openPreview}
                  onDelete={(r) => setDeleteTarget(r)}
                />
              ))}
            </motion.div>
          )}
        </>
      )}

      {/* PREVIEW MODAL */}
      <Modal
        open={previewReel !== null}
        onClose={closePreview}
        title={previewReel?.title ?? "Reel Preview"}
        description={previewReel?.whyThisMoment}
        size="md"
        footer={
          previewReel ? (
            <>
              <Button variant="ghost" onClick={closePreview}>
                Close
              </Button>
              <Link href={`/editor/${previewReel.id}`}>
                <Button
                  variant="primary"
                  leftIcon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                >
                  Edit Reel
                </Button>
              </Link>
            </>
          ) : null
        }
      >
        {previewReel && (
          <div className="flex flex-col items-center gap-5">
            <div
              className={cn(
                "relative aspect-[9/16] w-full max-w-[260px] overflow-hidden rounded-[20px] border border-white/15 bg-gradient-to-b shadow-[var(--shadow-rc-lg)]",
                previewReel.accentGradient
              )}
            >
              {previewReel.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewReel.thumbnailUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-50"
                />
              ) : (
                <div className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-50" />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0B0F] via-transparent to-[#0B0B0F]/40" />

              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="flex items-center justify-between text-[11px] font-medium text-white">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0B0B0F]/75 px-2.5 py-0.5 backdrop-blur-md">
                    <Flame className="h-3 w-3 text-[#FF7A45]" aria-hidden="true" />
                    {previewReel.viralScore}
                  </span>
                  <span className="rounded-full bg-[#0B0B0F]/75 px-2.5 py-0.5 font-mono tabular-nums backdrop-blur-md">
                    {formatDuration(previewReel.startSec)} – {formatDuration(previewReel.endSec)}
                  </span>
                </div>

                <div className="rounded-[12px] border border-white/15 bg-[#0B0B0F]/75 p-3 text-center backdrop-blur-md">
                  <p className="font-heading text-sm font-bold leading-snug text-white">
                    “{previewReel.hookQuote}”
                  </p>
                </div>
              </div>
            </div>

            <div className="flex w-full max-w-xs items-center gap-3">
              <Button
                size="icon"
                variant="primary"
                aria-label={isPlaying ? "Pause preview" : "Play preview"}
                onClick={() => setIsPlaying((p) => !p)}
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />
                )}
              </Button>
              <div className="flex-1">
                <Slider
                  label="Preview scrub"
                  value={playheadSec}
                  onChange={setPlayheadSec}
                  min={0}
                  max={previewReel.durationSec}
                  step={0.5}
                  formatValue={(v) => formatDuration(v)}
                />
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* DELETE CONFIRMATION MODAL */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title="Delete this reel?"
        description="You can undo immediately after deleting from the notification toast."
        size="sm"
        isLoading={isDeleting}
        loadingLabel="Removing reel…"
        footer={
          <>
            <Button variant="ghost" disabled={isDeleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void handleConfirmDelete()}
            >
              Delete Reel
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <div className="rounded-[12px] border border-rc-border bg-rc-bg/70 p-4 text-sm">
            <p className="font-heading font-semibold text-rc-text">{deleteTarget.title}</p>
            <p className="mt-1 font-mono text-xs tabular-nums text-rc-muted">
              {formatDuration(deleteTarget.durationSec)} · {formatDuration(deleteTarget.startSec)} –{" "}
              {formatDuration(deleteTarget.endSec)}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
