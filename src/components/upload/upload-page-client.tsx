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
  RefreshCw,
  RotateCcw,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { AuthGate } from "@/components/auth/auth-gate";
import { Button, Card, ProgressBar, Skeleton, toast } from "@/components/ui";
import { ReelCard } from "@/components/reels/reel-card";
import {
  ApiError,
  PROCESSING_STEPS,
  UPLOAD_CONSTRAINTS,
  confirmProjectUpload,
  createProject,
  extractVideoMetadata,
  getJobStatus,
  listClips,
  retryProjectJob,
  uploadFileToPresignedUrl,
  validateVideoFile,
} from "@/lib/api";
import { formatDuration, formatFileSize } from "@/lib/format";
import type { ApiClip, JobStep } from "@/types/reel";
import { cn } from "@/lib/cn";

type UploadStage = "select" | "validating" | "selected" | "processing" | "failed" | "done";

interface SelectedVideo {
  file: File;
  durationSec: number;
  resolution: string;
  thumbnailUrl: string | null;
  objectUrl: string;
}

function stepToIndex(step: JobStep): number {
  if (step === "uploading") return 0;
  if (step === "transcribing") return 1;
  if (step === "finding_moments") return 2;
  if (step === "creating_reels") return 3;
  return 4;
}

export function UploadPageClient() {
  return (
    <AuthGate
      title="Sign in to upload a video"
      description="Sign in with Google to upload directly to Cloudflare R2 and generate 9:16 reels."
    >
      <UploadPageInner />
    </AuthGate>
  );
}

function UploadPageInner() {
  const prefersReducedMotion = useReducedMotion();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const isStartingRef = React.useRef(false);
  const pollTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopPollRef = React.useRef<(() => void) | null>(null);

  const [stage, setStage] = React.useState<UploadStage>("select");
  const [isStarting, setIsStarting] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [error, setError] = React.useState<{ title: string; detail?: string } | null>(null);
  const [selected, setSelected] = React.useState<SelectedVideo | null>(null);

  const [projectId, setProjectId] = React.useState<string | null>(null);
  const [progress, setProgress] = React.useState(0);
  const [activeStepIndex, setActiveStepIndex] = React.useState(0);
  const [statusMessage, setStatusMessage] = React.useState("Ready to upload");
  const [failureMessage, setFailureMessage] = React.useState<string>("");
  const [isRetrying, setIsRetrying] = React.useState(false);
  const [generatedClips, setGeneratedClips] = React.useState<ApiClip[]>([]);

  const clearPollTimer = React.useCallback(() => {
    stopPollRef.current?.();
    stopPollRef.current = null;
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
      clearPollTimer();
    };
  }, [clearPollTimer]);

  const resetToSelect = React.useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    isStartingRef.current = false;
    setIsStarting(false);
    clearPollTimer();
    if (selected?.objectUrl) {
      URL.revokeObjectURL(selected.objectUrl);
    }
    setSelected(null);
    setProjectId(null);
    setGeneratedClips([]);
    setProgress(0);
    setActiveStepIndex(0);
    setStatusMessage("Ready to upload");
    setFailureMessage("");
    setError(null);
    setStage("select");
  }, [selected?.objectUrl, clearPollTimer]);

  const pollJob = React.useCallback(
    (jobId: string, activeProjectId: string) => {
      clearPollTimer();
      let cancelled = false;
      let consecutiveErrors = 0;
      const MAX_TRANSIENT_RETRIES = 8;

      const isTransientError = (err: unknown): boolean => {
        if (err instanceof ApiError) {
          if (err.code === "NETWORK_ERROR" || err.code === "RATE_LIMITED") return true;
          if (err.status && [429, 502, 503, 504].includes(err.status)) return true;
        }
        return false;
      };

      const tick = async () => {
        if (cancelled) return;
        try {
          const { job } = await getJobStatus(jobId);
          if (cancelled) return;
          consecutiveErrors = 0;
          setProgress(job.progress);
          setActiveStepIndex(stepToIndex(job.step));
          setStatusMessage(job.message || "Processing video…");

          if (job.status === "completed") {
            const clips = await listClips(activeProjectId);
            if (cancelled) return;
            setGeneratedClips(clips);
            setActiveStepIndex(PROCESSING_STEPS.length);
            setProgress(100);
            setStage("done");
            toast.success(
              `${clips.length} reel${clips.length === 1 ? "" : "s"} created`,
              "Your 9:16 clips are ready to edit."
            );
            return;
          }

          if (job.status === "failed") {
            setFailureMessage(job.errorMessage || job.message || "Background processing failed.");
            setStage("failed");
            return;
          }

          pollTimerRef.current = setTimeout(() => void tick(), 3000);
        } catch (err) {
          if (cancelled) return;
          if (isTransientError(err) && consecutiveErrors < MAX_TRANSIENT_RETRIES) {
            consecutiveErrors += 1;
            const delayMs = Math.min(10000, 2000 * 2 ** (consecutiveErrors - 1));
            const reason =
              err instanceof ApiError && err.status === 429
                ? "Rate limited (429) — retrying"
                : err instanceof ApiError && err.status && err.status >= 500
                  ? `Server busy or restarting (${err.status}) — retrying`
                  : "Connection interrupted — reconnecting";
            setStatusMessage(
              `${reason} (${consecutiveErrors}/${MAX_TRANSIENT_RETRIES})…`
            );
            pollTimerRef.current = setTimeout(() => void tick(), delayMs);
            return;
          }
          setFailureMessage(
            err instanceof Error ? err.message : "Lost connection while polling job status."
          );
          setStage("failed");
        }
      };

      void tick();
      const stop = () => {
        cancelled = true;
      };
      stopPollRef.current = stop;
      return stop;
    },
    [clearPollTimer]
  );

  const handleFileSelection = React.useCallback(async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    const validation = validateVideoFile(file);
    if (!validation.ok) {
      setError({ title: validation.error.message, detail: validation.error.detail });
      setStage("select");
      return;
    }

    setStage("validating");
    try {
      const meta = await extractVideoMetadata(file);
      setSelected({
        file,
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
          : new ApiError("UNREADABLE_VIDEO", "Unable to inspect this video");
      setError({ title: apiErr.message, detail: apiErr.detail });
      setStage("select");
    }
  }, []);

  const handleStartUpload = React.useCallback(async () => {
    if (!selected || isStartingRef.current) return;
    isStartingRef.current = true;
    setIsStarting(true);
    setError(null);
    setFailureMessage("");
    setStage("processing");
    setActiveStepIndex(0);
    setProgress(2);
    setStatusMessage("Requesting Cloudflare R2 presigned URL…");

    const controller = new AbortController();
    abortRef.current = controller;
    let createdProjectId: string | null = null;
    let uploadConfirmed = false;

    try {
      const mimeType =
        selected.file.type ||
        (selected.file.name.toLowerCase().endsWith(".mov")
          ? "video/quicktime"
          : selected.file.name.toLowerCase().endsWith(".webm")
            ? "video/webm"
            : "video/mp4");

      // 1. Create Project on Express API & obtain presigned R2 PUT URL
      const created = await createProject({
        fileName: selected.file.name,
        mimeType,
        fileSizeBytes: selected.file.size,
      });
      createdProjectId = created.project._id;
      setProjectId(createdProjectId);

      // 2. Direct upload to Cloudflare R2 with real byte-level progress
      setStatusMessage("Uploading video directly to Cloudflare R2…");
      await uploadFileToPresignedUrl({
        url: created.upload.url,
        file: selected.file,
        contentType: mimeType,
        signal: controller.signal,
        onProgress: (pct) => {
          setProgress(Math.max(3, Math.round(pct * 0.25)));
          setStatusMessage(`Uploading to Cloudflare R2… ${pct}%`);
        },
      });

      // 3. Confirm upload on server (HeadObject MIME/size + ffprobe duration + BullMQ enqueue)
      setProgress(26);
      setActiveStepIndex(1);
      setStatusMessage("Verifying video metadata & queuing worker…");
      const confirmed = await confirmProjectUpload(createdProjectId);
      uploadConfirmed = true;

      // 4. Poll real BullMQ job status
      pollJob(confirmed.job._id, createdProjectId);
    } catch (err) {
      if (err instanceof ApiError && err.code === "CANCELLED") {
        setStage("selected");
        setProgress(0);
        toast({ title: "Upload cancelled" });
        return;
      }
      const message =
        err instanceof ApiError
          ? err.detail || err.message
          : err instanceof Error
            ? err.message
            : "Upload failed";
      setFailureMessage(message);
      setStage(uploadConfirmed && createdProjectId ? "failed" : "selected");
      setError({ title: "Upload failed", detail: message });
    } finally {
      abortRef.current = null;
      isStartingRef.current = false;
      setIsStarting(false);
    }
  }, [selected, pollJob]);

  const handleRetry = async () => {
    if (!projectId) {
      void handleStartUpload();
      return;
    }
    setIsRetrying(true);
    setFailureMessage("");
    setError(null);
    try {
      const retried = await retryProjectJob(projectId);
      setStage("processing");
      setActiveStepIndex(1);
      setProgress(retried.job.progress || 8);
      setStatusMessage(retried.job.message || "Retry queued…");
      pollJob(retried.job._id, projectId);
    } catch (err) {
      setFailureMessage(err instanceof Error ? err.message : "Could not retry processing.");
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-rc-raised px-3 py-1 text-xs font-medium text-rc-text">
            <Sparkles className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
            <span>Direct R2 Upload</span>
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-4xl">
            Upload a video
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-rc-muted sm:text-[15px]">
            Upload directly to Cloudflare R2. Our worker transcribes, selects 3–5 moments, and crops them to 9:16.
          </p>
        </div>

        {(stage === "selected" || stage === "done" || stage === "failed") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={resetToSelect}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Upload another
          </Button>
        )}
      </div>

      {/* Inline validation error */}
      <AnimatePresence initial={false}>
        {error && stage !== "failed" && (
          <motion.div
            role="alert"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="flex items-start justify-between gap-4 rounded-2xl border border-rc-danger/35 bg-rc-danger/10 p-4 text-sm"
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
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rc-muted hover:bg-white/10 hover:text-rc-text rc-focus-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {/* DROPZONE */}
        {(stage === "select" || stage === "validating") && (
          <motion.div
            key="stage-select"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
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
                if (stage === "select") void handleFileSelection(e.dataTransfer.files[0]);
              }}
              className={cn(
                "relative overflow-hidden border-2 border-dashed p-8 text-center transition-all duration-200 sm:p-14",
                isDragging
                  ? "border-rc-accent-start bg-rc-accent-start/6 shadow-rc-glow"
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
                    "flex h-16 w-16 items-center justify-center rounded-rc-lg border border-white/12 bg-rc-raised shadow-rc-md transition-transform duration-200",
                    isDragging && "scale-110 border-rc-accent-start/60 shadow-rc-glow"
                  )}
                >
                  {stage === "validating" ? (
                    <Loader2 className="h-7 w-7 animate-spin text-rc-accent-start" aria-hidden="true" />
                  ) : (
                    <UploadCloud className="h-7 w-7 text-rc-accent-start" aria-hidden="true" />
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
                  MP4, MOV, or WebM up to 500 MB and 10 minutes. Validated on both client and server.
                </p>

                <div className="mt-7">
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
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-full border border-rc-border bg-rc-bg/70 px-5 py-2 text-xs text-rc-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Film className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
                    MP4, MOV, WebM
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <HardDrive className="h-3.5 w-3.5 text-rc-accent-end" aria-hidden="true" />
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

        {/* SELECTED PREVIEW */}
        {stage === "selected" && selected && (
          <motion.div
            key="stage-selected"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
          >
            <Card padding="lg">
              <div className="grid grid-cols-1 gap-8 md:grid-cols-[1.1fr_1fr] md:items-center">
                <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-rc-bg shadow-rc-md">
                  {selected.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selected.thumbnailUrl}
                      alt={`Thumbnail preview of ${selected.file.name}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-rc-raised text-rc-muted">
                      <Film className="h-10 w-10" aria-hidden="true" />
                    </div>
                  )}
                  <span className="absolute bottom-3 right-3 rounded-full border border-white/15 bg-rc-bg/80 px-2.5 py-1 font-mono text-xs tabular-nums text-white backdrop-blur-md">
                    {formatDuration(selected.durationSec)}
                  </span>
                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rc-success/30 bg-rc-success/10 px-2.5 py-1 text-[11px] font-medium text-rc-success">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Ready to upload
                    </span>
                    <h2 className="wrap-break-word font-heading text-xl font-semibold tracking-[-0.02em] text-rc-text sm:text-2xl">
                      {selected.file.name}
                    </h2>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-rc-md border border-rc-border bg-rc-bg/70 p-3">
                      <dt className="flex items-center gap-1.5 text-[11px] text-rc-muted">
                        <HardDrive className="h-3 w-3" aria-hidden="true" />
                        File size
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-rc-text">
                        {formatFileSize(selected.file.size)}
                      </dd>
                    </div>
                    <div className="rounded-rc-md border border-rc-border bg-rc-bg/70 p-3">
                      <dt className="flex items-center gap-1.5 text-[11px] text-rc-muted">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Duration
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-rc-text">
                        {formatDuration(selected.durationSec)}
                      </dd>
                    </div>
                    <div className="col-span-2 rounded-rc-md border border-rc-border bg-rc-bg/70 p-3 sm:col-span-1">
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
                      isLoading={isStarting}
                      loadingText="Starting…"
                      disabled={isStarting}
                      onClick={() => void handleStartUpload()}
                      rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                      className="w-full sm:w-auto"
                    >
                      Upload & Generate Reels
                    </Button>
                    <Button
                      size="lg"
                      variant="secondary"
                      onClick={resetToSelect}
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

        {/* PROCESSING / FAILED / DONE */}
        {(stage === "processing" || stage === "failed" || stage === "done") && selected && (
          <motion.div
            key="stage-processing"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8"
          >
            <Card padding="lg" className="space-y-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="h-14 w-24 shrink-0 overflow-hidden rounded-[10px] border border-white/10 bg-rc-bg">
                    {selected.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={selected.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-rc-muted">
                        <Film className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-heading text-lg font-semibold text-rc-text">
                      {selected.file.name}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-rc-muted">
                      {formatFileSize(selected.file.size)} · {formatDuration(selected.durationSec)}
                    </p>
                  </div>
                </div>

                {stage === "processing" && abortRef.current && (
                  <Button size="sm" variant="ghost" onClick={() => abortRef.current?.abort()}>
                    Cancel
                  </Button>
                )}

                {stage === "done" && projectId && (
                  <Link href={`/projects/${projectId}`}>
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

              {stage === "failed" ? (
                <div className="flex flex-col gap-4 rounded-[14px] border border-rc-danger/35 bg-rc-danger/10 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rc-danger" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-rc-text">Processing failed</p>
                      <p className="text-xs leading-relaxed text-rc-muted">{failureMessage}</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    isLoading={isRetrying}
                    loadingText="Retrying…"
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => void handleRetry()}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                <ProgressBar
                  value={progress}
                  label={statusMessage}
                  showValue
                  size="lg"
                  variant={stage === "done" ? "success" : "accent"}
                />
              )}

              <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {PROCESSING_STEPS.map((step, idx) => {
                  const isCompleted = stage === "done" || idx < activeStepIndex;
                  const isActive = stage === "processing" && idx === activeStepIndex;

                  return (
                    <li
                      key={step.id}
                      aria-current={isActive ? "step" : undefined}
                      className={cn(
                        "rounded-[14px] border p-4 transition-all",
                        isCompleted && "border-rc-success/30 bg-rc-success/6",
                        isActive && "border-rc-accent-start/55 bg-rc-accent-start/8 shadow-rc-glow",
                        !isCompleted && !isActive && "border-rc-border bg-rc-bg/50 opacity-65"
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                            isCompleted && "bg-rc-success text-rc-bg",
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

            {stage !== "failed" && (
              <section className="space-y-4">
                <h2 className="font-heading text-xl font-semibold text-rc-text">
                  {stage === "done" ? "Generated 9:16 Reels" : "Preparing reel previews…"}
                </h2>
                {stage === "processing" ? (
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="space-y-3 rounded-rc-lg border border-rc-border bg-rc-surface p-3">
                        <Skeleton variant="reel" />
                        <Skeleton variant="text" className="w-4/5" />
                        <Skeleton variant="text" className="h-3 w-1/2" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                    {generatedClips.map((clip) => (
                      <ReelCard key={clip._id} clip={clip} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
