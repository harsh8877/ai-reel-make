"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Film,
  HardDrive,
  Loader2,
  Maximize2,
  RotateCcw,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { Button, Card, ProgressBar, Skeleton, toast } from "@/components/ui";
import { ReelCard } from "@/components/reels/reel-card";
import {
  ApiError,
  PROCESSING_STEPS,
  UPLOAD_CONSTRAINTS,
  createUploadJob,
  extractVideoMetadata,
  getSampleUploadMeta,
  processVideoJob,
  validateVideoFile,
  type ProcessingStepId,
} from "@/lib/api";
import { formatDuration, formatFileSize } from "@/lib/format";
import { useProjectStore } from "@/stores/project-store";
import type { ReelClip } from "@/types/reel";
import { cn } from "@/lib/cn";

type UploadStage = "select" | "validating" | "selected" | "processing" | "done";

interface SelectedVideo {
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  resolution: string;
  thumbnailUrl: string | null;
  objectUrl?: string;
}

export function UploadPageClient() {
  const prefersReducedMotion = useReducedMotion();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const addProjectWithReels = useProjectStore((s) => s.addProjectWithReels);

  const [stage, setStage] = React.useState<UploadStage>("select");
  const [isDragging, setIsDragging] = React.useState(false);
  const [error, setError] = React.useState<{ title: string; detail?: string } | null>(null);
  const [selected, setSelected] = React.useState<SelectedVideo | null>(null);

  // Processing state
  const [progress, setProgress] = React.useState(0);
  const [activeStepId, setActiveStepId] = React.useState<ProcessingStepId>("uploading");
  const [activeStepIndex, setActiveStepIndex] = React.useState(0);
  const [statusMessage, setStatusMessage] = React.useState("Preparing upload…");
  const [generatedReels, setGeneratedReels] = React.useState<ReelClip[]>([]);
  const [completedProjectId, setCompletedProjectId] = React.useState<string | null>(null);

  // Cleanup active object URLs & abort on unmount
  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const resetToSelect = React.useCallback(
    (clearError = true) => {
      abortRef.current?.abort();
      abortRef.current = null;
      if (selected?.objectUrl) {
        URL.revokeObjectURL(selected.objectUrl);
      }
      setSelected(null);
      setGeneratedReels([]);
      setCompletedProjectId(null);
      setProgress(0);
      setActiveStepId("uploading");
      setActiveStepIndex(0);
      setStatusMessage("Preparing upload…");
      setStage("select");
      if (clearError) setError(null);
    },
    [selected?.objectUrl]
  );

  const handleFileSelection = React.useCallback(async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    // 1. Validate format & 500 MB cap
    const fileValidation = validateVideoFile(file);
    if (!fileValidation.ok) {
      setError({
        title: fileValidation.error.message,
        detail: fileValidation.error.detail,
      });
      setStage("select");
      return;
    }

    // 2. Probe duration (10 min cap) + capture thumbnail
    setStage("validating");
    try {
      const meta = await extractVideoMetadata(file);
      setSelected({
        fileName: file.name,
        fileSizeBytes: file.size,
        durationSec: meta.durationSec,
        resolution: meta.resolution,
        thumbnailUrl: meta.thumbnailUrl,
        objectUrl: meta.objectUrl,
      });
      setStage("selected");
    } catch (err) {
      const apiErr =
        err instanceof ApiError
          ? err
          : new ApiError(
              "UNREADABLE_VIDEO",
              "Unable to inspect this video",
              "Please choose another MP4, MOV, or WebM file."
            );
      setError({ title: apiErr.message, detail: apiErr.detail });
      setStage("select");
    }
  }, []);

  const handleTrySample = React.useCallback(() => {
    setError(null);
    const sample = getSampleUploadMeta();
    setSelected({
      fileName: sample.fileName,
      fileSizeBytes: sample.fileSizeBytes,
      durationSec: sample.durationSec,
      resolution: sample.resolution,
      thumbnailUrl: sample.thumbnailUrl,
    });
    setStage("selected");
  }, []);

  const handleStartProcessing = React.useCallback(async () => {
    if (!selected) return;
    setError(null);
    setStage("processing");
    setProgress(4);
    setActiveStepId("uploading");
    setActiveStepIndex(0);
    setStatusMessage("Initializing upload job…");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const { jobId, project } = await createUploadJob({
        fileName: selected.fileName,
        fileSizeBytes: selected.fileSizeBytes,
        durationSec: selected.durationSec,
        resolution: selected.resolution,
        thumbnailUrl: selected.thumbnailUrl,
        objectUrl: selected.objectUrl,
      });

      const result = await processVideoJob({
        jobId,
        project,
        signal: controller.signal,
        onProgress: (event) => {
          setProgress(event.progress);
          setActiveStepId(event.stepId);
          setActiveStepIndex(event.stepIndex);
          setStatusMessage(event.message);
        },
      });

      addProjectWithReels(result.project, result.reels);
      setGeneratedReels(result.reels);
      setCompletedProjectId(result.project.id);
      setActiveStepIndex(PROCESSING_STEPS.length);
      setProgress(100);
      setStage("done");

      toast.success(
        `${result.reels.length} reels created`,
        `"${result.project.title}" is ready to edit.`
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === "CANCELLED") {
        setStage("selected");
        setProgress(0);
        toast({ title: "Processing cancelled", description: "Your selected file is still ready." });
        return;
      }
      setError({
        title: err instanceof Error ? err.message : "Processing failed",
        detail: "Please retry generating reels from this video.",
      });
      setStage("selected");
    } finally {
      abortRef.current = null;
    }
  }, [selected, addProjectWithReels]);

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-rc-raised px-3 py-1 text-xs font-medium text-rc-text">
            <Sparkles className="h-3.5 w-3.5 text-[#FF7A45]" aria-hidden="true" />
            <span>New Reel Project</span>
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-4xl">
            Upload a video
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-rc-muted sm:text-[15px]">
            Drop your long-form clip to extract vertical 9:16 reels with word-synced captions.
          </p>
        </div>

        {(stage === "selected" || stage === "done") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => resetToSelect(true)}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Upload another
          </Button>
        )}
      </div>

      {/* Inline error alert */}
      <AnimatePresence initial={false}>
        {error && (
          <motion.div
            role="alert"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="flex items-start justify-between gap-4 rounded-[16px] border border-rc-danger/35 bg-rc-danger/10 p-4 text-sm"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rc-danger" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold text-rc-text">{error.title}</p>
                {error.detail && <p className="text-xs leading-relaxed text-rc-muted">{error.detail}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-rc-muted transition-colors hover:bg-white/10 hover:text-rc-text rc-focus-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main dynamic view */}
      <AnimatePresence mode="wait">
        {/* STAGE 1: DROPZONE / VALIDATING */}
        {(stage === "select" || stage === "validating") && (
          <motion.div
            key="stage-select"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
          >
            <Card
              padding="none"
              onDragOver={(e) => {
                e.preventDefault();
                if (stage === "select") setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (stage === "select") {
                  void handleFileSelection(e.dataTransfer.files[0]);
                }
              }}
              className={cn(
                "relative overflow-hidden border-2 border-dashed p-8 text-center transition-all duration-200 sm:p-14",
                isDragging
                  ? "border-[#FF7A45] bg-[#FF7A45]/[0.06] shadow-[var(--shadow-rc-glow)]"
                  : "border-white/15 bg-rc-surface hover:border-white/25"
              )}
            >
              <input
                ref={inputRef}
                type="file"
                accept={UPLOAD_CONSTRAINTS.acceptAttribute}
                className="hidden"
                aria-label="Choose a video file"
                onChange={(e) => {
                  void handleFileSelection(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />

              <div className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-30" />

              <div className="relative z-10 mx-auto flex max-w-lg flex-col items-center">
                <div
                  className={cn(
                    "flex h-16 w-16 items-center justify-center rounded-[20px] border border-white/12 bg-rc-raised shadow-[var(--shadow-rc-md)] transition-transform duration-200",
                    isDragging && "scale-110 border-[#FF7A45]/60 shadow-[var(--shadow-rc-glow)]"
                  )}
                >
                  {stage === "validating" ? (
                    <Loader2 className="h-7 w-7 animate-spin text-[#FF7A45]" aria-hidden="true" />
                  ) : (
                    <UploadCloud className="h-7 w-7 text-[#FF7A45]" aria-hidden="true" />
                  )}
                </div>

                <h2 className="mt-6 font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text">
                  {stage === "validating"
                    ? "Inspecting video metadata…"
                    : isDragging
                      ? "Release to load video"
                      : "Drag and drop your video here"}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-rc-muted">
                  {stage === "validating"
                    ? "Checking duration, resolution, and generating a preview thumbnail."
                    : "Or pick a file from your device. Files stay local during preview."}
                </p>

                <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                  <Button
                    size="lg"
                    variant="primary"
                    isLoading={stage === "validating"}
                    loadingText="Validating…"
                    leftIcon={<Film className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => inputRef.current?.click()}
                  >
                    Choose video file
                  </Button>
                  <Button
                    size="lg"
                    variant="secondary"
                    disabled={stage === "validating"}
                    leftIcon={<Sparkles className="h-4 w-4 text-[#FF7A45]" aria-hidden="true" />}
                    onClick={handleTrySample}
                  >
                    Use sample video
                  </Button>
                </div>

                {/* Constraints bar */}
                <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-full border border-rc-border bg-rc-bg/70 px-5 py-2 text-xs text-rc-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Film className="h-3.5 w-3.5 text-[#FF7A45]" aria-hidden="true" />
                    MP4, MOV, WebM
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <HardDrive className="h-3.5 w-3.5 text-[#FF3D77]" aria-hidden="true" />
                    Max {UPLOAD_CONSTRAINTS.maxSizeLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-rc-success" aria-hidden="true" />
                    Max {UPLOAD_CONSTRAINTS.maxDurationLabel}
                  </span>
                </div>
              </div>
            </Card>
          </motion.div>
        )}

        {/* STAGE 2: FILE SELECTED PREVIEW */}
        {stage === "selected" && selected && (
          <motion.div
            key="stage-selected"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
          >
            <Card padding="lg" className="space-y-8">
              <div className="grid grid-cols-1 gap-8 md:grid-cols-[1.1fr_1fr] md:items-center">
                {/* Thumbnail */}
                <div className="relative aspect-video w-full overflow-hidden rounded-[16px] border border-white/10 bg-rc-bg shadow-[var(--shadow-rc-md)]">
                  {selected.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selected.thumbnailUrl}
                      alt={`Thumbnail preview of ${selected.fileName}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-rc-raised text-rc-muted">
                      <Film className="h-10 w-10" aria-hidden="true" />
                    </div>
                  )}
                  <span className="absolute bottom-3 right-3 rounded-full border border-white/15 bg-[#0B0B0F]/80 px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-white backdrop-blur-md">
                    {formatDuration(selected.durationSec)}
                  </span>
                </div>

                {/* Metadata summary */}
                <div className="space-y-6">
                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rc-success/30 bg-rc-success/10 px-2.5 py-1 text-[11px] font-medium text-rc-success">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Validated & ready
                    </span>
                    <h2 className="break-words font-heading text-xl font-semibold tracking-[-0.02em] text-rc-text sm:text-2xl">
                      {selected.fileName}
                    </h2>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-[12px] border border-rc-border bg-rc-bg/70 p-3">
                      <dt className="flex items-center gap-1.5 text-[11px] text-rc-muted">
                        <HardDrive className="h-3 w-3" aria-hidden="true" />
                        File size
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-rc-text">
                        {formatFileSize(selected.fileSizeBytes)}
                      </dd>
                    </div>
                    <div className="rounded-[12px] border border-rc-border bg-rc-bg/70 p-3">
                      <dt className="flex items-center gap-1.5 text-[11px] text-rc-muted">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Duration
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-rc-text">
                        {formatDuration(selected.durationSec)}
                      </dd>
                    </div>
                    <div className="col-span-2 rounded-[12px] border border-rc-border bg-rc-bg/70 p-3 sm:col-span-1">
                      <dt className="flex items-center gap-1.5 text-[11px] text-rc-muted">
                        <Maximize2 className="h-3 w-3" aria-hidden="true" />
                        Resolution
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-rc-text">
                        {selected.resolution}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                    <Button
                      size="lg"
                      variant="primary"
                      onClick={() => void handleStartProcessing()}
                      rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                      className="w-full sm:w-auto"
                    >
                      Generate 9:16 Reels
                    </Button>
                    <Button
                      size="lg"
                      variant="secondary"
                      onClick={() => resetToSelect(true)}
                      className="w-full sm:w-auto"
                    >
                      Choose another
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>
        )}

        {/* STAGE 3 & 4: PROCESSING (STEPS + PROGRESS + SKELETONS) / DONE */}
        {(stage === "processing" || stage === "done") && selected && (
          <motion.div
            key="stage-processing"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.24 }}
            className="space-y-8"
          >
            {/* Progress & 4-Step Pipeline Card */}
            <Card padding="lg" className="space-y-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="h-14 w-24 shrink-0 overflow-hidden rounded-[10px] border border-white/10 bg-rc-bg">
                    {selected.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selected.thumbnailUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-rc-muted">
                        <Film className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-heading text-lg font-semibold text-rc-text">
                      {selected.fileName}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-rc-muted">
                      {formatFileSize(selected.fileSizeBytes)} · {formatDuration(selected.durationSec)} ·{" "}
                      {selected.resolution}
                    </p>
                  </div>
                </div>

                {stage === "processing" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => abortRef.current?.abort()}
                  >
                    Cancel
                  </Button>
                ) : (
                  <Link href={completedProjectId ? `/projects/${completedProjectId}` : "/projects"}>
                    <Button
                      size="sm"
                      variant="primary"
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Open Project
                    </Button>
                  </Link>
                )}
              </div>

              <ProgressBar
                value={progress}
                label={stage === "done" ? "All 4 reels are ready" : statusMessage}
                showValue
                size="lg"
                variant={stage === "done" ? "success" : "accent"}
              />

              {/* 4 Steps: Uploading, Transcribing, Finding best moments, Creating reels */}
              <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {PROCESSING_STEPS.map((step, idx) => {
                  const isCompleted = stage === "done" || idx < activeStepIndex;
                  const isActive = stage === "processing" && idx === activeStepIndex && step.id === activeStepId;

                  return (
                    <li
                      key={step.id}
                      aria-current={isActive ? "step" : undefined}
                      className={cn(
                        "rounded-[14px] border p-4 transition-all duration-200",
                        isCompleted && "border-rc-success/30 bg-rc-success/[0.06]",
                        isActive && "border-[#FF7A45]/55 bg-[#FF7A45]/[0.08] shadow-[var(--shadow-rc-glow)]",
                        !isCompleted && !isActive && "border-rc-border bg-rc-bg/50 opacity-65"
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                            isCompleted && "bg-rc-success text-[#0B0B0F]",
                            isActive && "bg-rc-gradient text-white",
                            !isCompleted && !isActive && "border border-white/15 bg-rc-raised text-rc-muted"
                          )}
                        >
                          {isCompleted ? (
                            <Check className="h-3.5 w-3.5 stroke-[2.6]" aria-hidden="true" />
                          ) : isActive ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            idx + 1
                          )}
                        </span>
                        <span className="font-heading text-sm font-semibold text-rc-text">
                          {step.label}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-rc-muted">
                        {step.description}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </Card>

            {/* Skeletons while processing → Generated Reel Cards when done */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-xl font-semibold tracking-[-0.02em] text-rc-text">
                  {stage === "done" ? "Generated 9:16 Reels" : "Preparing reel previews…"}
                </h2>
                <span className="font-mono text-xs text-rc-muted">
                  {stage === "done" ? `${generatedReels.length} clips ready` : "9:16 format"}
                </span>
              </div>

              {stage === "processing" ? (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="space-y-3 rounded-[20px] border border-rc-border bg-rc-surface p-3"
                    >
                      <Skeleton variant="reel" />
                      <div className="space-y-2 px-1 pb-1">
                        <Skeleton variant="text" className="w-4/5" />
                        <div className="flex items-center justify-between gap-2">
                          <Skeleton variant="text" className="h-3 w-16 rounded-full" />
                          <Skeleton variant="text" className="h-3 w-20" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {generatedReels.map((reel) => (
                    <ReelCard key={reel.id} reel={reel} />
                  ))}
                </div>
              )}
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
