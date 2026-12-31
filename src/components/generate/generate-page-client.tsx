"use client";

import * as React from "react";
import {
  AlertCircle,
  Clock,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { AuthForm } from "@/components/auth/auth-form";
import { useAuthStore } from "@/stores/auth-store";
import {
  Button,
  Card,
  Modal,
  ProgressBar,
  Skeleton,
  Tabs,
  toast,
} from "@/components/ui";
import {
  ApiError,
  createGeneration,
  createReferenceUpload,
  deleteGeneration,
  getGeneration,
  getGenerationMeta,
  listGenerations,
  saveGenerationToAssets,
  uploadFileToPresignedUrl,
  type ApiGeneration,
  type GenerationMetaResponse,
  type GenerationType,
  type ImageAspectRatio,
  type VideoAspectRatio,
  type VideoDurationSec,
} from "@/lib/api";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/cn";

const VIDEO_DURATIONS: VideoDurationSec[] = [4, 6, 8];
const VIDEO_ASPECTS: Array<{ id: VideoAspectRatio; label: string; sub: string }> = [
  { id: "9:16", label: "Vertical 9:16", sub: "Reels / Shorts" },
  { id: "16:9", label: "Landscape 16:9", sub: "YouTube / Wide" },
];
const IMAGE_ASPECTS: Array<{ id: ImageAspectRatio; label: string }> = [
  { id: "9:16", label: "9:16" },
  { id: "16:9", label: "16:9" },
  { id: "1:1", label: "1:1" },
  { id: "4:5", label: "4:5" },
];

const ALLOWED_REF_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
type AllowedRefMime = (typeof ALLOWED_REF_MIMES)[number];

const PUBLIC_META_PREVIEW = {
  models: {
    video: "gemini-omni-1.2-flash",
    image: "gemini-3.1-flash-image",
  },
  pricing: {
    videoPerSecUsd: 0.07,
    imagePerUnitUsd: 0.067,
    videoEstimates: { "4": 0.28, "6": 0.42, "8": 0.56 } as Record<"4" | "6" | "8", number>,
  },
  retentionDays: 7,
};

export function GeneratePageClient() {
  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <GenerateWorkspace />
      </main>
    </div>
  );
}

function GenerateWorkspace() {
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.loading);

  const [meta, setMeta] = React.useState<GenerationMetaResponse | null>(null);
  const [items, setItems] = React.useState<ApiGeneration[]>([]);
  const [activeJobId, setActiveJobId] = React.useState<string | null>(null);
  const [queuePosition, setQueuePosition] = React.useState<number | null>(null);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "error">("ready");
  const [loadError, setLoadError] = React.useState("");
  const [authModalOpen, setAuthModalOpen] = React.useState(false);

  // Form state
  const [mode, setMode] = React.useState<GenerationType>("video");
  const [prompt, setPrompt] = React.useState("");
  const [videoDuration, setVideoDuration] = React.useState<VideoDurationSec>(4);
  const [videoAspect, setVideoAspect] = React.useState<VideoAspectRatio>("9:16");
  const [imageAspect, setImageAspect] = React.useState<ImageAspectRatio>("9:16");

  // Optional reference image for text-to-image
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [refFile, setRefFile] = React.useState<File | null>(null);
  const [refPreviewUrl, setRefPreviewUrl] = React.useState<string | null>(null);
  const [refUploadPct, setRefUploadPct] = React.useState(0);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  // Library actions
  const [savingAssetId, setSavingAssetId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ApiGeneration | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const pollTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPoll = React.useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      clearPoll();
    };
  }, [clearPoll]);

  React.useEffect(() => {
    return () => {
      if (refPreviewUrl) URL.revokeObjectURL(refPreviewUrl);
    };
  }, [refPreviewUrl]);

  const loadAll = React.useCallback(async (isManualRetry = false) => {
    if (!user) {
      setMeta(null);
      setItems([]);
      setActiveJobId(null);
      setQueuePosition(null);
      setLoadState("ready");
      return;
    }
    setLoadState("loading");
    setLoadError("");
    try {
      const [metaRes, listRes] = await Promise.all([
        getGenerationMeta(),
        listGenerations(),
      ]);
      setMeta(metaRes);
      setItems(listRes.generations);
      setActiveJobId(listRes.activeJobId ?? metaRes.activeJobId);
      setQueuePosition(listRes.queuePosition);
      setLoadState("ready");
      if (isManualRetry) {
        toast.success("Connected", "Backend API server is online.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load generator.";
      setLoadError(msg);
      setLoadState("error");
      if (isManualRetry) {
        toast.error("Still offline", msg);
      }
    }
  }, [user]);

  React.useEffect(() => {
    if (!authLoading) {
      void loadAll();
    }
  }, [authLoading, loadAll]);

  // Poll the active queued/processing generation job
  React.useEffect(() => {
    if (!activeJobId) {
      clearPoll();
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await getGeneration(activeJobId);
        if (cancelled) return;

        setQueuePosition(res.queuePosition);
        setItems((prev) => {
          const exists = prev.some((i) => i._id === res.generation._id);
          if (!exists) return [res.generation, ...prev];
          return prev.map((i) => (i._id === res.generation._id ? res.generation : i));
        });

        if (res.generation.status === "completed") {
          setActiveJobId(null);
          setQueuePosition(null);
          toast.success(
            res.generation.type === "video" ? "Video ready" : "Image ready",
            "Saved to your 7-day library."
          );
          void getGenerationMeta().then(setMeta).catch(() => undefined);
          return;
        }

        if (res.generation.status === "blocked") {
          setActiveJobId(null);
          setQueuePosition(null);
          toast.error("Blocked by safety filter", res.generation.safetyReason);
          void getGenerationMeta().then(setMeta).catch(() => undefined);
          return;
        }

        if (res.generation.status === "failed") {
          setActiveJobId(null);
          setQueuePosition(null);
          toast.error("Generation failed", res.generation.errorMessage);
          void getGenerationMeta().then(setMeta).catch(() => undefined);
          return;
        }

        pollTimerRef.current = setTimeout(() => void poll(), 2500);
      } catch {
        if (!cancelled) {
          pollTimerRef.current = setTimeout(() => void poll(), 4000);
        }
      }
    };

    pollTimerRef.current = setTimeout(() => void poll(), 1800);
    return () => {
      cancelled = true;
      clearPoll();
    };
  }, [activeJobId, clearPoll]);

  const handleSelectReferenceFile = (file: File | null) => {
    if (!file) return;
    const mime = file.type.toLowerCase() as AllowedRefMime;
    if (!ALLOWED_REF_MIMES.includes(mime)) {
      toast.error("Unsupported format", "Upload a PNG, JPEG, or WebP reference image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image too large", "Reference images must be 10 MB or smaller.");
      return;
    }
    if (refPreviewUrl) URL.revokeObjectURL(refPreviewUrl);
    setRefFile(file);
    setRefPreviewUrl(URL.createObjectURL(file));
    setRefUploadPct(0);
  };

  const clearReferenceFile = () => {
    if (refPreviewUrl) URL.revokeObjectURL(refPreviewUrl);
    setRefFile(null);
    setRefPreviewUrl(null);
    setRefUploadPct(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const pricingMeta = meta ?? PUBLIC_META_PREVIEW;

  const estimatedCostUsd = React.useMemo(() => {
    return mode === "video"
      ? pricingMeta.pricing.videoEstimates[String(videoDuration) as "4" | "6" | "8"]
      : pricingMeta.pricing.imagePerUnitUsd;
  }, [pricingMeta, mode, videoDuration]);

  const activeItem = items.find((i) => i._id === activeJobId) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (trimmed.length < 3) {
      setSubmitError("Enter a descriptive prompt (at least 3 characters).");
      return;
    }

    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      let referenceImageKey: string | undefined;
      let referenceImageMimeType: AllowedRefMime | undefined;

      if (mode === "image" && refFile) {
        const mime = refFile.type.toLowerCase() as AllowedRefMime;
        const presign = await createReferenceUpload({
          fileName: refFile.name,
          mimeType: mime,
          fileSizeBytes: refFile.size,
        });
        await uploadFileToPresignedUrl({
          url: presign.upload.url,
          file: refFile,
          contentType: mime,
          onProgress: setRefUploadPct,
        });
        referenceImageKey = presign.upload.key;
        referenceImageMimeType = mime;
      }

      const payload =
        mode === "video"
          ? {
              type: "video" as const,
              prompt: trimmed,
              aspectRatio: videoAspect,
              durationSec: videoDuration,
            }
          : {
              type: "image" as const,
              prompt: trimmed,
              aspectRatio: imageAspect,
              ...(referenceImageKey
                ? { referenceImageKey, referenceImageMimeType }
                : {}),
            };

      const res = await createGeneration(payload);
      setItems((prev) => [res.generation, ...prev]);
      setActiveJobId(res.generation._id);
      setQueuePosition(res.queuePosition);
      setPrompt("");
      clearReferenceFile();

      toast.success(
        "Queued",
        `Generation job added to queue (position #${res.queuePosition}).`
      );
      void getGenerationMeta().then(setMeta).catch(() => undefined);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.code === "USER_JOB_ACTIVE") {
          void loadAll();
        }
      } else {
        setSubmitError(err instanceof Error ? err.message : "Generation failed.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveToAssets = async (item: ApiGeneration) => {
    setSavingAssetId(item._id);
    try {
      await saveGenerationToAssets(item._id);
      toast.success(
        "Added to Editor Assets",
        "Open any clip → Media tab to place it on your timeline."
      );
    } catch (err) {
      toast.error(
        "Could not save to assets",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSavingAssetId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteGeneration(deleteTarget._id);
      setItems((prev) => prev.filter((i) => i._id !== deleteTarget._id));
      toast.success("Deleted from library");
      setDeleteTarget(null);
    } catch (err) {
      toast.error("Delete failed", err instanceof Error ? err.message : undefined);
    } finally {
      setIsDeleting(false);
    }
  };

  const isOffline = Boolean(user && loadState === "error");
  const isCheckingBackend = Boolean(user && loadState === "loading");

  const siteSpendPct = meta
    ? Math.min(
        100,
        (meta.usage.siteSpentTodayUsd / Math.max(0.01, meta.limits.siteDailySpendLimitUsd)) * 100
      )
    : 0;

  const retentionDays = meta?.limits.retentionDays ?? PUBLIC_META_PREVIEW.retentionDays;
  const isFreeImageMode =
    meta?.imageProvider === "pollinations" || meta?.imageProvider === "cloudflare";
  const isFreeVideoMode = meta?.videoProvider === "free-motion";
  const isVideoMode = mode === "video";
  const modeConfigured =
    mode === "image"
      ? (meta?.imageConfigured ?? meta?.configured)
      : (meta?.videoConfigured ?? meta?.configured);

  const modeStats = meta?.usage.byType?.[mode];
  const modeDailyLimit =
    modeStats?.dailyLimit ??
    (isVideoMode ? meta?.limits.userDailyVideoLimit : meta?.limits.userDailyImageLimit) ??
    meta?.limits.userDailyCountLimit ??
    10;
  const modeCountToday = modeStats?.countToday ?? 0;
  const modeRemainingCount =
    modeStats?.remainingCount ?? Math.max(0, modeDailyLimit - modeCountToday);
  const modeSpentToday = modeStats?.spentTodayUsd ?? 0;
  const filteredItems = items.filter((i) => i.type === mode);

  const canAfford = meta
    ? meta.usage.userRemainingUsd + 0.0001 >= estimatedCostUsd &&
      meta.usage.siteRemainingUsd + 0.0001 >= estimatedCostUsd &&
      modeRemainingCount > 0
    : true;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-rc-accent-start/30 bg-rc-accent-start/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FF9566] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            AI Generation Studio
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-5xl">
            Generate{" "}
            <span className="font-serif text-[1.12em] font-normal italic text-rc-gradient">
              video &amp; images
            </span>
          </h1>
          <p className="max-w-2xl text-sm text-rc-muted">
            Create 4, 6, or 8 second B-roll clips ({pricingMeta.models.video}) and custom overlays (
            {pricingMeta.models.image}). One active job per user, strict daily spend caps, safety
            filtering, and automatic {retentionDays}-day cloud cleanup.
          </p>
        </div>

        {user ? (
          <Button
            size="sm"
            variant="secondary"
            isLoading={isCheckingBackend}
            loadingText="Refreshing…"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void loadAll(true)}
          >
            Refresh
          </Button>
        ) : (
          <Button
            size="sm"
            variant="primary"
            onClick={() => setAuthModalOpen(true)}
          >
            Sign in to generate
          </Button>
        )}
      </div>

      {/* Backend unreachable banner (keeps composer visible, disables submit honestly) */}
      {isOffline && (
        <div className="flex flex-col gap-3 rounded-2xl border border-rc-danger/35 bg-rc-danger/10 p-4 text-sm text-rc-danger sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Backend API server is offline</p>
              <p className="text-xs text-red-200/85">{loadError}</p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            isLoading={isCheckingBackend}
            loadingText="Retrying…"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void loadAll(true)}
            className="shrink-0"
          >
            Retry
          </Button>
        </div>
      )}

      {/* Missing API key notice (signed-in only, from live server meta) */}
      {meta && !meta.configured && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">GEMINI_API_KEY is not configured on the server</p>
            <p className="text-xs text-amber-100/80">
              Add <code className="font-mono">GEMINI_API_KEY</code> to{" "}
              <code className="font-mono">server/.env</code> to enable live generation requests.
              No mock outputs are returned.
            </p>
          </div>
        </div>
      )}

      {/* Live Spend & Limits Bar (scoped to active tab: Video vs Image) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card padding="md" className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-rc-muted">
              <Wallet className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
              {isVideoMode ? "Your daily video usage" : "Your daily image usage"}
            </span>
            <span className="font-mono tabular-nums text-rc-text">
              {meta
                ? (isVideoMode && isFreeVideoMode) || (!isVideoMode && isFreeImageMode)
                  ? `${modeCountToday} / ${modeDailyLimit} ${isVideoMode ? "videos" : "images"}`
                  : `$${modeSpentToday.toFixed(2)} / $${meta.limits.userDailySpendLimitUsd.toFixed(2)}`
                : isOffline
                  ? "Offline"
                  : isCheckingBackend
                    ? "Loading…"
                    : "Sign in to view"}
            </span>
          </div>
          <ProgressBar
            value={
              meta
                ? Math.min(100, (modeCountToday / Math.max(1, modeDailyLimit)) * 100)
                : 0
            }
            variant={modeRemainingCount <= 1 && meta ? "warning" : "accent"}
          />
          <p className="text-[11px] text-rc-muted">
            {meta
              ? `${modeRemainingCount} of ${modeDailyLimit} ${isVideoMode ? "videos" : "images"} left today`
              : isOffline
                ? "Start backend API to view live usage"
                : "10 images + 10 videos daily · resets at 00:00 UTC"}
          </p>
        </Card>

        <Card padding="md" className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-rc-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-rc-success" aria-hidden="true" />
              Site-wide daily pool
            </span>
            <span className="font-mono tabular-nums text-rc-text">
              {meta ? `$${meta.usage.siteRemainingUsd.toFixed(2)} left` : "Protected pool"}
            </span>
          </div>
          <ProgressBar
            value={siteSpendPct}
            variant={siteSpendPct >= 90 ? "warning" : "success"}
          />
          <p className="text-[11px] text-rc-muted">
            {meta
              ? `Cap $${meta.limits.siteDailySpendLimitUsd.toFixed(2)}/day · Resets at 00:00 UTC`
              : "Strict server-enforced spend caps · Resets at 00:00 UTC"}
          </p>
        </Card>

        <Card padding="md" className="flex flex-col justify-between gap-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-rc-muted">
              {isVideoMode ? "Video pricing" : "Image pricing"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-rc-raised px-2 py-0.5 text-[10px] text-rc-muted">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {retentionDays}-day TTL
            </span>
          </div>
          <div className="space-y-1 font-mono text-[11px] text-rc-text">
            {isVideoMode ? (
              <p>
                {isFreeVideoMode
                  ? "Free (Motion Reel · FLUX.1 + FFmpeg)"
                  : `$${pricingMeta.pricing.videoPerSecUsd.toFixed(2)}/s (4s $${pricingMeta.pricing.videoEstimates["4"].toFixed(2)} · 6s $${pricingMeta.pricing.videoEstimates["6"].toFixed(2)} · 8s $${pricingMeta.pricing.videoEstimates["8"].toFixed(2)})`}
              </p>
            ) : (
              <p>
                {meta?.imageProvider === "cloudflare"
                  ? "Free (Cloudflare Workers AI · FLUX.1)"
                  : meta?.imageProvider === "pollinations"
                    ? "Free (Pollinations.ai · sana, basic)"
                    : `$${pricingMeta.pricing.imagePerUnitUsd.toFixed(3)}/image (1K)`}
              </p>
            )}
          </div>
        </Card>
      </div>

      {/* Studio Composer */}
      <Card padding="lg" className="space-y-6 border-white/[0.11] bg-rc-surface/92 shadow-rc-md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            items={[
              {
                id: "video",
                label: "Text to Video",
                icon: <Film className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                id: "image",
                label: "Text to Image",
                icon: <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />,
              },
            ]}
            value={mode}
            onValueChange={(v) => {
              setMode(v as GenerationType);
              setSubmitError(null);
            }}
            layoutId="generate-mode-tabs"
          />

          <div className="inline-flex items-center gap-2 rounded-full border border-rc-border bg-rc-bg/70 px-3 py-1.5 text-xs">
            <span className="text-rc-muted">Estimated cost</span>
            <span className="font-mono font-semibold text-rc-text">
              {(mode === "image" && isFreeImageMode) || (mode === "video" && isFreeVideoMode)
                ? "Free ($0.00)"
                : `$${estimatedCostUsd.toFixed(3)}`}
            </span>
          </div>
        </div>

        {/* Active job banner */}
        {activeItem && (
          <div className="space-y-2.5 rounded-[14px] border border-rc-accent-start/35 bg-rc-accent-start/8 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-white">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-rc-accent-start" aria-hidden="true" />
                Active {activeItem.type} job ({activeItem.status})
              </span>
              {queuePosition !== null && (
                <span className="rounded-full bg-rc-accent-start px-2.5 py-0.5 font-mono text-[10px] font-bold text-rc-bg">
                  Queue #{queuePosition}
                </span>
              )}
            </div>
            <p className="line-clamp-1 text-xs text-rc-muted">{activeItem.prompt}</p>
            <ProgressBar
              label={activeItem.message}
              value={activeItem.progress}
              variant="accent"
              showValue
            />
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {/* Prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="gen-prompt" className="text-xs font-medium text-rc-text">
                Prompt ({prompt.length}/1200)
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] text-rc-muted">
                <ShieldCheck className="h-3 w-3 text-rc-success" aria-hidden="true" />
                Safety-filtered
              </span>
            </div>
            <textarea
              id="gen-prompt"
              rows={4}
              maxLength={1200}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === "video"
                  ? "Describe camera motion, lighting, subject, and mood (e.g. Handheld golden-hour close-up of rain droplets sliding off a neon cafe window in Tokyo, shallow depth of field)…"
                  : "Describe the visual style, composition, and subject (e.g. Minimalist matte-black studio background with warm coral rim light, editorial product photography)…"
              }
              className="w-full resize-y rounded-[14px] border border-white/[0.1] bg-[#07070b]/90 p-4 text-sm leading-relaxed text-rc-text placeholder:text-rc-muted/55 transition-all focus:border-rc-accent-start/55 focus:shadow-[0_0_0_3px_rgba(255,122,69,0.14)] outline-none"
            />
          </div>

          {/* Mode-specific controls */}
          {mode === "video" ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="space-y-2">
                <span className="text-xs font-medium text-rc-muted">Duration</span>
                <div className="grid grid-cols-3 gap-2">
                  {VIDEO_DURATIONS.map((sec) => {
                    const est = pricingMeta.pricing.videoEstimates[String(sec) as "4" | "6" | "8"];
                    const active = videoDuration === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setVideoDuration(sec)}
                        className={cn(
                          "rounded-rc-md border px-3 py-2.5 text-center transition-colors rc-focus-ring",
                          active
                            ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                            : "border-rc-border bg-rc-bg/60 text-rc-muted hover:border-white/15 hover:text-rc-text"
                        )}
                      >
                        <div className="font-heading text-sm font-semibold">{sec}s</div>
                        <div className="font-mono text-[10px] opacity-80">
                          {isFreeVideoMode ? "Free" : `$${est.toFixed(2)}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-rc-muted">Orientation</span>
                <div className="grid grid-cols-2 gap-2">
                  {VIDEO_ASPECTS.map((aspect) => {
                    const active = videoAspect === aspect.id;
                    return (
                      <button
                        key={aspect.id}
                        type="button"
                        onClick={() => setVideoAspect(aspect.id)}
                        className={cn(
                          "rounded-rc-md border px-3 py-2.5 text-left transition-colors rc-focus-ring",
                          active
                            ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                            : "border-rc-border bg-rc-bg/60 text-rc-muted hover:border-white/15 hover:text-rc-text"
                        )}
                      >
                        <div className="font-heading text-xs font-semibold">{aspect.label}</div>
                        <div className="text-[10px] opacity-80">{aspect.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="space-y-2">
                <span className="text-xs font-medium text-rc-muted">Aspect ratio</span>
                <div className="grid grid-cols-4 gap-2">
                  {IMAGE_ASPECTS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setImageAspect(a.id)}
                      className={cn(
                        "rounded-rc-md border py-2.5 font-mono text-xs font-semibold transition-colors rc-focus-ring",
                        imageAspect === a.id
                          ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                          : "border-rc-border bg-rc-bg/60 text-rc-muted hover:border-white/15 hover:text-rc-text"
                      )}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Reference Image Upload */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-rc-muted">
                  Reference image (optional)
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleSelectReferenceFile(e.target.files?.[0] ?? null)}
                />

                {refFile && refPreviewUrl ? (
                  <div className="flex items-center gap-3 rounded-rc-md border border-rc-border bg-rc-bg/70 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={refPreviewUrl}
                      alt="Reference preview"
                      className="h-12 w-12 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-rc-text">
                        {refFile.name}
                      </p>
                      <p className="font-mono text-[10px] text-rc-muted">
                        {formatFileSize(refFile.size)}
                        {refUploadPct > 0 && refUploadPct < 100
                          ? ` · Uploading ${refUploadPct}%`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove reference image"
                      onClick={clearReferenceFile}
                      className="rounded-lg p-1.5 text-rc-muted transition-colors hover:bg-rc-raised hover:text-white rc-focus-ring"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleSelectReferenceFile(e.dataTransfer.files?.[0] ?? null);
                    }}
                    className="flex h-16.5 w-full items-center justify-center gap-2 rounded-rc-md border border-dashed border-white/15 bg-rc-bg/40 px-4 text-xs text-rc-muted transition-colors hover:border-rc-accent-start/50 hover:text-rc-text rc-focus-ring"
                  >
                    <Upload className="h-4 w-4 text-rc-accent-start" aria-hidden="true" />
                    <span>Upload PNG, JPEG, or WebP (max 10 MB)</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {submitError && (
            <div className="flex items-start gap-2.5 rounded-rc-md border border-rc-danger/35 bg-rc-danger/10 p-3 text-xs text-rc-danger">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-rc-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-rc-muted">
              Failed or safety-blocked generations automatically refund reserved budget.
            </p>
            <Button
              type="submit"
              variant="primary"
              disabled={
                Boolean(user) &&
                (isOffline || isCheckingBackend || !modeConfigured || Boolean(activeJobId) || !canAfford)
              }
              isLoading={isSubmitting}
              loadingText={mode === "image" && refFile ? "Uploading & queuing…" : "Queuing…"}
              leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
            >
              {!user
                ? mode === "video"
                  ? `Sign in to generate ${videoDuration}s Video`
                  : "Sign in to generate Image"
                : isOffline
                  ? "Backend offline"
                  : isCheckingBackend
                    ? "Connecting…"
                    : activeJobId
                      ? "Job in progress (1 max)"
                      : !canAfford
                        ? "Daily limit reached"
                        : mode === "video"
                          ? `Generate ${videoDuration}s Video`
                          : "Generate Image"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Prompt Formula & Examples Gallery */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-heading text-xl font-semibold text-rc-text">
              Prompt ideas (click to try)
            </h2>
            <p className="text-xs text-rc-muted">
              Formula: <span className="text-rc-text font-medium">Subject + Action + Setting + Lighting + Camera move</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              {
                type: "video" as const,
                aspect: "9:16" as const,
                duration: 6 as const,
                tag: "Vertical B-Roll · 6s",
                prompt:
                  "Slow dolly-in close-up of rain droplets sliding down a glowing neon coffee shop window at dusk, warm amber interior bokeh, shallow depth of field, cinematic film look",
              },
              {
                type: "video" as const,
                aspect: "16:9" as const,
                duration: 8 as const,
                tag: "Landscape Establishing · 8s",
                prompt:
                  "Sweeping drone shot gliding above a misty pine valley at golden sunrise, sunbeams piercing low fog, calm epic pacing, natural cinematic colour grade",
              },
              {
                type: "video" as const,
                aspect: "9:16" as const,
                duration: 4 as const,
                tag: "Product Hook · 4s",
                prompt:
                  "High-speed macro shot of a matte black wristwatch struck by a crisp splash of crystal water against a dark studio backdrop, rim lighting, subtle camera push",
              },
              {
                type: "image" as const,
                aspect: "9:16" as const,
                tag: "Reel Cover BG · 9:16",
                prompt:
                  "Minimalist dark studio desk with warm coral and magenta rim lighting, clean negative space in the upper half for bold typography, editorial photography",
              },
              {
                type: "image" as const,
                aspect: "1:1" as const,
                tag: "Editorial Portrait · 1:1",
                prompt:
                  "Clean studio portrait in sculptural minimalist attire against a deep matte slate backdrop, soft directional key light, crisp skin texture, magazine grade",
              },
              {
                type: "image" as const,
                aspect: "16:9" as const,
                tag: "Thumbnail Art · 16:9",
                prompt:
                  "Futuristic sunlit glass workspace overlooking mountains at sunset, sleek laptop silhouette, soft atmospheric haze, ultra crisp architectural photography",
              },
            ] as const
          )
            .filter((ex) => ex.type === mode)
            .map((ex) => (
            <button
              key={ex.prompt}
              type="button"
              onClick={() => {
                setMode(ex.type);
                if (ex.type === "video") {
                  setVideoAspect(ex.aspect);
                  setVideoDuration(ex.duration);
                } else {
                  setImageAspect(ex.aspect);
                }
                setPrompt(ex.prompt);
                setSubmitError(null);
                window.scrollTo({ top: 180, behavior: "smooth" });
              }}
              className="group rounded-2xl border border-rc-border bg-rc-surface p-4 text-left transition-colors hover:border-rc-accent-start/50 hover:bg-rc-raised rc-focus-ring"
            >
              <div className="mb-2 flex items-center justify-between text-[10px] font-mono font-semibold uppercase tracking-wider text-rc-accent-start">
                <span>{ex.tag}</span>
                <span className="text-rc-muted group-hover:text-rc-text">Use →</span>
              </div>
              <p className="line-clamp-3 text-xs leading-relaxed text-rc-muted group-hover:text-rc-text">
                {ex.prompt}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 7-Day Library (filtered by active tab: Videos vs Images) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-heading text-xl font-semibold text-rc-text">
              {isVideoMode
                ? `Your videos (${filteredItems.length})`
                : `Your images (${filteredItems.length})`}
            </h2>
            <p className="text-xs text-rc-muted">
              Generated {isVideoMode ? "videos" : "images"} are stored privately in cloud storage
              and automatically deleted after {retentionDays} days.
            </p>
          </div>
        </div>

        {!user ? (
          <Card padding="lg" className="space-y-3 text-center">
            <Sparkles className="mx-auto h-7 w-7 text-rc-accent-start" aria-hidden="true" />
            <p className="font-heading text-base font-semibold text-rc-text">
              Sign in to view your 7-day library
            </p>
            <p className="text-xs text-rc-muted">
              Your prompt stays ready above — sign in or create a free account to queue and save
              generated videos and images.
            </p>
            <div className="pt-1">
              <Button size="sm" variant="primary" onClick={() => setAuthModalOpen(true)}>
                Sign in / Sign up
              </Button>
            </div>
          </Card>
        ) : isCheckingBackend ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-64 rounded-rc-lg" />
            <Skeleton className="h-64 rounded-rc-lg" />
            <Skeleton className="h-64 rounded-rc-lg" />
          </div>
        ) : isOffline ? (
          <Card padding="lg" className="space-y-3 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-rc-danger" aria-hidden="true" />
            <p className="font-heading text-base font-semibold text-rc-text">
              Could not load your library
            </p>
            <p className="text-xs text-rc-muted">{loadError}</p>
            <div className="pt-1">
              <Button
                size="sm"
                variant="secondary"
                isLoading={isCheckingBackend}
                loadingText="Retrying…"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void loadAll(true)}
              >
                Retry
              </Button>
            </div>
          </Card>
        ) : filteredItems.length === 0 ? (
          <Card padding="lg" className="text-center">
            <Sparkles className="mx-auto mb-3 h-7 w-7 text-rc-muted" aria-hidden="true" />
            <p className="font-heading text-base font-semibold text-rc-text">
              {isVideoMode ? "No videos generated yet" : "No images generated yet"}
            </p>
            <p className="mt-1 text-xs text-rc-muted">
              Your generated {isVideoMode ? "4/6/8s videos" : "images"} will appear here for{" "}
              {retentionDays} days.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => (
              <Card
                key={item._id}
                padding="none"
                className="flex flex-col overflow-hidden"
              >
                {/* Media preview */}
                <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-[#08080C]">
                  {item.status === "completed" && item.outputUrl ? (
                    item.type === "video" ? (
                      <video
                        src={item.outputUrl}
                        poster={item.thumbnailUrl ?? undefined}
                        controls
                        preload="metadata"
                        className="h-full w-full object-contain bg-black"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.outputUrl}
                        alt={item.prompt}
                        className="h-full w-full object-contain"
                      />
                    )
                  ) : item.status === "queued" || item.status === "processing" ? (
                    <div className="flex flex-col items-center gap-2 p-4 text-center">
                      <Loader2 className="h-6 w-6 animate-spin text-rc-accent-start" aria-hidden="true" />
                      <p className="text-xs text-rc-muted">{item.message}</p>
                    </div>
                  ) : item.status === "blocked" ? (
                    <div className="flex flex-col items-center gap-2 p-4 text-center text-amber-300">
                      <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                      <p className="text-xs">
                        {item.safetyReason || "Blocked by safety filters"}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 p-4 text-center text-rc-danger">
                      <AlertCircle className="h-6 w-6" aria-hidden="true" />
                      <p className="text-xs">
                        {item.errorMessage || "Generation failed"}
                      </p>
                    </div>
                  )}

                  <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
                    <span className="rounded-full border border-white/15 bg-rc-bg/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white backdrop-blur-md">
                      {item.type} · {item.aspectRatio}
                      {item.durationSec ? ` · ${item.durationSec}s` : ""}
                    </span>
                  </div>

                  <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full border border-white/10 bg-rc-bg/80 px-2 py-0.5 font-mono text-[10px] text-rc-muted backdrop-blur-md">
                    {item.daysRemaining > 0
                      ? `Deletes in ${item.daysRemaining}d`
                      : "Expiring soon"}
                  </span>
                </div>

                {/* Details */}
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <p className="line-clamp-2 text-xs leading-relaxed text-rc-text">
                      {item.prompt}
                    </p>
                    <p className="font-mono text-[10px] text-rc-muted">
                      {item.providerModel} · $
                      {(item.status === "completed" ? item.actualCostUsd : 0).toFixed(3)}
                      {item.fileSizeBytes ? ` · ${formatFileSize(item.fileSizeBytes)}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-rc-border pt-3">
                    {item.status === "completed" && item.outputUrl && (
                      <a
                        href={item.outputUrl}
                        download
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex flex-1"
                      >
                        <Button
                          size="sm"
                          variant="secondary"
                          fullWidth
                          leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          Download
                        </Button>
                      </a>
                    )}

                    {item.status === "completed" && item.type === "image" && (
                      <Button
                        size="sm"
                        variant="primary"
                        isLoading={savingAssetId === item._id}
                        leftIcon={<Layers className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => void handleSaveToAssets(item)}
                      >
                        To Assets
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="danger"
                      disabled={item.status === "queued" || item.status === "processing"}
                      aria-label="Delete generated file"
                      onClick={() => setDeleteTarget(item)}
                      className="w-9 px-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Delete confirmation modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!isDeleting) setDeleteTarget(null);
        }}
        title="Delete generated file?"
        description="This permanently removes the file from Cloudflare R2 and your library."
        footer={
          <>
            <Button
              variant="ghost"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-rc-muted">
          {deleteTarget?.prompt}
        </p>
      </Modal>

      {/* Sign In / Sign Up Modal (triggered only when signed-out visitor clicks Generate) */}
      <Modal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        size="md"
        className="max-w-md"
        hideCloseButton={false}
      >
        <AuthForm
          embedded
          title="Sign in to generate"
          description="Your prompt is saved — sign in or create a free account to run it."
          onSuccess={() => {
            setAuthModalOpen(false);
            toast.success("Signed in!", "Click Generate to run your prompt.");
          }}
        />
      </Modal>
    </div>
  );
}
