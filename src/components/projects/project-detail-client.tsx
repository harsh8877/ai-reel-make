"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Download,
  Film,
  HardDrive,
  Palette,
  Pencil,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { AuthGate } from "@/components/auth/auth-gate";
import {
  Button,
  Card,
  Modal,
  ProgressBar,
  Skeleton,
  toast,
} from "@/components/ui";
import { ProjectReelCard } from "./project-reel-card";
import {
  applyBrandKitToProject,
  batchExportProject,
  deleteClip,
  getProject,
  listBrandKits,
  listClips,
  retryProjectJob,
  type ApiBrandKit,
  type ExportAspectRatio,
  type ExportFps,
  type ExportQuality,
} from "@/lib/api";
import { SKILLS_REGISTRY } from "@/lib/skills-registry";
import { COLOUR_PRESETS_MAP } from "@/lib/colour-registry";
import { SUBTITLE_STYLE_REGISTRY } from "@/components/editor/remotion/subtitles";
import { formatDuration, formatFileSize } from "@/lib/format";
import type { ApiClip, ApiJob, ApiProject } from "@/types/reel";

export function ProjectDetailClient({ projectId }: { projectId: string }) {
  return (
    <AuthGate
      title="Sign in to view project reels"
      description="Continue with Google to load your generated 9:16 clips."
    >
      <ProjectDetailInner projectId={projectId} />
    </AuthGate>
  );
}

function ProjectDetailInner({ projectId }: { projectId: string }) {
  const prefersReducedMotion = useReducedMotion();

  const [loadStatus, setLoadStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [project, setProject] = React.useState<ApiProject | null>(null);
  const [latestJob, setLatestJob] = React.useState<ApiJob | null>(null);
  const [clips, setClips] = React.useState<ApiClip[]>([]);
  const [errorMessage, setErrorMessage] = React.useState("");
  const [isRetrying, setIsRetrying] = React.useState(false);

  const [previewClip, setPreviewClip] = React.useState<ApiClip | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ApiClip | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [brandKits, setBrandKits] = React.useState<ApiBrandKit[]>([]);
  const [selectedBrandKitId, setSelectedBrandKitId] = React.useState("");
  const [isApplyingBrand, setIsApplyingBrand] = React.useState(false);

  // Batch Edit & Export All modal state
  const [batchOpen, setBatchOpen] = React.useState(false);
  const [batchSkillId, setBatchSkillId] = React.useState("");
  const [batchSubtitlePreset, setBatchSubtitlePreset] = React.useState("");
  const [batchColourPreset, setBatchColourPreset] = React.useState("");
  const [batchAspect, setBatchAspect] = React.useState<ExportAspectRatio>("9:16");
  const [batchQuality, setBatchQuality] = React.useState<ExportQuality>("1080p");
  const [batchFps, setBatchFps] = React.useState<ExportFps>(30);
  const [isBatchExporting, setIsBatchExporting] = React.useState(false);

  const handleBatchExport = async () => {
    setIsBatchExporting(true);
    try {
      const res = await batchExportProject(projectId, {
        brandKitId: selectedBrandKitId || undefined,
        skillId: batchSkillId || undefined,
        subtitlePreset: batchSubtitlePreset || undefined,
        colourPreset: batchColourPreset || undefined,
        aspectRatio: batchAspect,
        quality: batchQuality,
        fps: batchFps,
      });
      toast.success(
        `Queued ${res.queuedCount} reels for export`,
        `Total credits charged: ${res.creditsCharged}.`
      );
      setBatchOpen(false);
      await loadProjectData();
    } catch (err) {
      toast.error(
        "Batch export failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsBatchExporting(false);
    }
  };

  React.useEffect(() => {
    listBrandKits()
      .then((kits) => {
        setBrandKits(kits);
        if (kits[0]) setSelectedBrandKitId(kits[0]._id);
      })
      .catch(() => undefined);
  }, []);

  const handleApplyBrandKit = async () => {
    if (!selectedBrandKitId) return;
    setIsApplyingBrand(true);
    try {
      const res = await applyBrandKitToProject(selectedBrandKitId, projectId);
      toast.success(
        `Applied "${res.brandKitName}"`,
        `Updated ${res.appliedCount} ${res.appliedCount === 1 ? "clip" : "clips"} in this project.`
      );
      await loadProjectData();
    } catch (err) {
      toast.error(
        "Failed to apply Brand Kit",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsApplyingBrand(false);
    }
  };

  const loadProjectData = React.useCallback(async () => {
    setLoadStatus("loading");
    setErrorMessage("");
    try {
      const [{ project: fetchedProject, latestJob: fetchedJob }, fetchedClips] =
        await Promise.all([getProject(projectId), listClips(projectId)]);
      setProject(fetchedProject);
      setLatestJob(fetchedJob);
      setClips(fetchedClips);
      setLoadStatus("ready");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to load project.");
      setLoadStatus("error");
    }
  }, [projectId]);

  React.useEffect(() => {
    void loadProjectData();
  }, [loadProjectData]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteClip(deleteTarget._id);
      setClips((prev) => prev.filter((c) => c._id !== deleteTarget._id));
      toast.success("Reel deleted", `"${deleteTarget.title}" was removed.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error("Delete failed", err instanceof Error ? err.message : undefined);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRetryProject = async () => {
    setIsRetrying(true);
    try {
      const res = await retryProjectJob(projectId);
      setProject(res.project);
      setLatestJob(res.job);
      toast.success("Retry queued", "Processing has been re-queued.");
    } catch (err) {
      toast.error("Retry failed", err instanceof Error ? err.message : undefined);
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <Link
        href="/projects"
        className="inline-flex w-fit items-center gap-2 rounded-[10px] px-2 py-1 text-sm font-medium text-rc-muted transition-colors hover:bg-white/5 hover:text-rc-text rc-focus-ring"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Projects</span>
      </Link>

      {loadStatus === "loading" && (
        <div className="space-y-8" aria-busy="true">
          <Card padding="lg" className="space-y-3">
            <Skeleton variant="text" className="h-6 w-2/5" />
            <Skeleton variant="text" className="h-3.5 w-1/3" />
          </Card>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="space-y-3 rounded-rc-lg border border-rc-border bg-rc-surface p-3">
                <Skeleton variant="reel" />
                <Skeleton variant="text" className="w-4/5" />
                <Skeleton variant="text" className="h-3 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      )}

      {loadStatus === "error" && (
        <Card padding="lg" className="mx-auto max-w-2xl py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rc-danger/30 bg-rc-danger/10 text-rc-danger">
            <AlertCircle className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-5 font-heading text-2xl font-semibold text-rc-text">
            Couldn&apos;t load project reels
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-rc-muted">{errorMessage}</p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void loadProjectData()}
            >
              Retry
            </Button>
            <Link href="/projects">
              <Button variant="secondary">Back to Projects</Button>
            </Link>
          </div>
        </Card>
      )}

      {loadStatus === "ready" && project && (
        <>
          <Card padding="lg" className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-rc-md border border-white/10 bg-rc-raised text-rc-accent-start">
                <Film className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-rc-raised px-2.5 py-0.5 text-[11px] font-medium text-rc-muted">
                  <Sparkles className="h-3 w-3 text-rc-accent-start" aria-hidden="true" />
                  {clips.length} reel{clips.length === 1 ? "" : "s"}
                </span>
                <h1 className="truncate font-heading text-2xl font-bold tracking-[-0.025em] text-rc-text sm:text-3xl">
                  {project.title}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-rc-muted">
                  {project.durationSec !== undefined && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatDuration(project.durationSec)}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <HardDrive className="h-3 w-3" aria-hidden="true" />
                    {formatFileSize(project.fileSizeBytes)}
                  </span>
                  {project.resolution && <span>{project.resolution}</span>}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {brandKits.length > 0 && clips.length > 0 && (
                <div className="flex items-center gap-1.5 rounded-rc-md border border-rc-border bg-rc-bg/70 p-1">
                  <select
                    value={selectedBrandKitId}
                    aria-label="Select Brand Kit"
                    onChange={(e) => setSelectedBrandKitId(e.target.value)}
                    className="h-8 rounded bg-transparent px-2 text-xs text-rc-text outline-none"
                  >
                    {brandKits.map((k) => (
                      <option key={k._id} value={k._id}>
                        {k.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={isApplyingBrand}
                    leftIcon={<Palette className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => void handleApplyBrandKit()}
                    className="h-8 px-2.5 text-xs"
                  >
                    Apply to all
                  </Button>
                </div>
              )}
              {clips.length > 0 && (
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setBatchOpen(true)}
                >
                  Batch Export ({clips.length})
                </Button>
              )}
              <Link href="/upload" className="shrink-0">
                <Button variant="secondary" leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}>
                  Upload another video
                </Button>
              </Link>
            </div>
          </Card>

          {project.status === "failed" && (
            <Card className="flex flex-col gap-4 border-rc-danger/35 bg-rc-danger/10 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-rc-text">Project processing failed</p>
                <p className="text-xs text-rc-muted">
                  {project.errorMessage ?? latestJob?.errorMessage ?? "Please retry processing."}
                </p>
              </div>
              <Button
                size="sm"
                variant="primary"
                isLoading={isRetrying}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void handleRetryProject()}
              >
                Retry Processing
              </Button>
            </Card>
          )}

          {project.status === "processing" && latestJob && (
            <Card>
              <ProgressBar
                value={latestJob.progress}
                label={latestJob.message}
                showValue
                variant="accent"
              />
            </Card>
          )}

          {clips.length === 0 ? (
            <Card padding="lg" className="py-16 text-center">
              <Film className="mx-auto h-10 w-10 text-rc-muted" aria-hidden="true" />
              <h2 className="mt-5 font-heading text-2xl font-semibold text-rc-text">
                No reels in this project yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-rc-muted">
                {project.status === "processing"
                  ? "The worker is still extracting moments. Refresh in a moment."
                  : "Upload a video to generate 9:16 clips."}
              </p>
              <div className="mt-7 flex justify-center gap-3">
                <Button variant="secondary" onClick={() => void loadProjectData()}>
                  Refresh
                </Button>
                <Link href="/upload">
                  <Button variant="primary" leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}>
                    Upload a video
                  </Button>
                </Link>
              </div>
            </Card>
          ) : (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
            >
              {clips.map((clip) => (
                <ProjectReelCard
                  key={clip._id}
                  clip={clip}
                  onPreview={setPreviewClip}
                  onDelete={setDeleteTarget}
                />
              ))}
            </motion.div>
          )}
        </>
      )}

      {/* REAL SIGNED VIDEO PREVIEW MODAL */}
      <Modal
        open={previewClip !== null}
        onClose={() => setPreviewClip(null)}
        title={previewClip?.title ?? "Reel Preview"}
        description={previewClip?.whyThisMoment}
        size="md"
        footer={
          previewClip ? (
            <>
              <Button variant="ghost" onClick={() => setPreviewClip(null)}>
                Close
              </Button>
              <Link href={`/editor/${previewClip._id}`}>
                <Button variant="primary" leftIcon={<Pencil className="h-4 w-4" aria-hidden="true" />}>
                  Edit Reel
                </Button>
              </Link>
            </>
          ) : null
        }
      >
        {previewClip && (
          <div className="flex flex-col items-center">
            {previewClip.videoUrl ? (
              <video
                key={previewClip.videoUrl}
                src={previewClip.videoUrl}
                poster={previewClip.thumbnailUrl ?? undefined}
                controls
                playsInline
                className="aspect-9/16 w-full max-w-70 rounded-2xl border border-white/15 bg-black shadow-rc-lg"
              />
            ) : (
              <div className="flex aspect-9/16 w-full max-w-65 items-center justify-center rounded-2xl border border-white/10 bg-rc-bg text-center text-xs text-rc-muted p-6">
                Signed video URL is unavailable for this clip.
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* BATCH EDIT & EXPORT ALL MODAL */}
      <Modal
        open={batchOpen}
        onClose={() => !isBatchExporting && setBatchOpen(false)}
        title={`Batch Edit & Export All (${clips.length} reels)`}
        description="Apply one Skill, Subtitle style, Colour grade, or Brand Kit to every reel in this project and queue all exports at once."
        footer={
          <>
            <Button
              variant="ghost"
              disabled={isBatchExporting}
              onClick={() => setBatchOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              isLoading={isBatchExporting}
              loadingText="Queueing…"
              leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void handleBatchExport()}
            >
              Queue {clips.length} Exports
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="text-rc-muted">Apply Skill (optional)</span>
            <select
              value={batchSkillId}
              onChange={(e) => setBatchSkillId(e.target.value)}
              className="h-9 w-full rounded-md border border-rc-border bg-rc-bg px-2 text-xs text-rc-text"
            >
              <option value="">Keep current</option>
              {SKILLS_REGISTRY.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-rc-muted">Subtitle Preset (optional)</span>
            <select
              value={batchSubtitlePreset}
              onChange={(e) => setBatchSubtitlePreset(e.target.value)}
              className="h-9 w-full rounded-md border border-rc-border bg-rc-bg px-2 text-xs text-rc-text"
            >
              <option value="">Keep current</option>
              {SUBTITLE_STYLE_REGISTRY.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-rc-muted">Colour Grade (optional)</span>
            <select
              value={batchColourPreset}
              onChange={(e) => setBatchColourPreset(e.target.value)}
              className="h-9 w-full rounded-md border border-rc-border bg-rc-bg px-2 text-xs text-rc-text"
            >
              <option value="">Keep current</option>
              {Object.values(COLOUR_PRESETS_MAP).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-rc-muted">Aspect Ratio</span>
            <select
              value={batchAspect}
              onChange={(e) => setBatchAspect(e.target.value as ExportAspectRatio)}
              className="h-9 w-full rounded-md border border-rc-border bg-rc-bg px-2 text-xs text-rc-text"
            >
              <option value="9:16">9:16 Reels / Shorts</option>
              <option value="1:1">1:1 Feed</option>
              <option value="4:5">4:5 Instagram</option>
              <option value="16:9">16:9 YouTube</option>
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-rc-muted">Resolution</span>
            <select
              value={batchQuality}
              onChange={(e) => setBatchQuality(e.target.value as ExportQuality)}
              className="h-9 w-full rounded-md border border-rc-border bg-rc-bg px-2 text-xs text-rc-text"
            >
              <option value="1080p">1080p HD</option>
              <option value="4k">4K (Pro)</option>
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-rc-muted">Frame Rate</span>
            <select
              value={batchFps}
              onChange={(e) => setBatchFps(Number(e.target.value) as ExportFps)}
              className="h-9 w-full rounded-md border border-rc-border bg-rc-bg px-2 text-xs text-rc-text"
            >
              <option value={30}>30 fps</option>
              <option value={60}>60 fps (Pro)</option>
            </select>
          </label>
        </div>
      </Modal>

      {/* DELETE MODAL */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title="Delete this reel?"
        description="This removes the clip and its R2 media permanently."
        size="sm"
        isLoading={isDeleting}
        loadingLabel="Deleting reel…"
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
          <div className="rounded-rc-md border border-rc-border bg-rc-bg/70 p-4 text-sm">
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
