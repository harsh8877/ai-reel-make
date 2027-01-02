"use client";

import * as React from "react";
import {
  Box,
  CheckCircle2,
  Download,
  Eraser,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pipette,
  RotateCcw,
  Sparkles,
  User,
} from "lucide-react";
import { Button, ProgressBar, Slider, toast } from "@/components/ui";
import {
  applyClipBackgroundRemoval,
  disableClipBackgroundRemoval,
  exportTransparentWebm,
  getBgMaskUploadUrl,
  listAssets,
  uploadBlobToPresignedUrl,
  type ApiAsset,
} from "@/lib/api";
import { generateVideoSegmentationMask } from "@/lib/mediapipe-vision";
import { insertSubjectLayerInOrder } from "@/lib/layer-order";
import { useEditDocStore } from "@/stores/edit-doc-store";
import type { BgRemovalMode, BgReplaceType } from "@/types/edit-doc";
import type { ApiClip } from "@/types/reel";
import { cn } from "@/lib/cn";

interface BgRemovalPanelProps {
  videoUrl?: string | null;
  onClipUpdated: (clip: ApiClip) => void;
}

const SOLID_SWATCHES = [
  { label: "Studio White", value: "#FFFFFF" },
  { label: "Soft Cream", value: "#F6F1EA" },
  { label: "Deep Studio", value: "#0B0B0F" },
  { label: "Slate", value: "#1E293B" },
  { label: "Coral", value: "#FF7A45" },
  { label: "Chroma Green", value: "#00B140" },
];

const GRADIENT_PRESETS = [
  { label: "Clean Mist", from: "#E2E8F0", to: "#CBD5E1" },
  { label: "Sunset", from: "#FF7A45", to: "#FF3D77" },
  { label: "Midnight", from: "#0F172A", to: "#312E81" },
  { label: "Aqua", from: "#0E7490", to: "#22D3EE" },
];

export function BgRemovalPanel({ videoUrl, onClipUpdated }: BgRemovalPanelProps) {
  const doc = useEditDocStore((s) => s.doc);
  const mutateDoc = useEditDocStore((s) => s.mutateDoc);

  const saved = doc?.bgRemoval;

  const [mode, setMode] = React.useState<BgRemovalMode>(saved?.mode ?? "ai-object");
  const [replaceType, setReplaceType] = React.useState<BgReplaceType>(
    saved?.replaceType ?? "solid"
  );
  const [solidColor, setSolidColor] = React.useState(saved?.solidColor ?? "#FFFFFF");
  const [gradientFrom, setGradientFrom] = React.useState(saved?.gradientFrom ?? "#0F172A");
  const [gradientTo, setGradientTo] = React.useState(saved?.gradientTo ?? "#312E81");
  const [blurAmount, setBlurAmount] = React.useState(saved?.blurAmount ?? 18);
  const [feather, setFeather] = React.useState(Math.round((saved?.feather ?? 0.25) * 100));
  const [keyColor, setKeyColor] = React.useState(saved?.keyColor ?? "#00FF00");
  const [similarity, setSimilarity] = React.useState(Math.round((saved?.similarity ?? 0.15) * 100));
  const [smoothness, setSmoothness] = React.useState(Math.round((saved?.smoothness ?? 0.08) * 100));
  const [backgroundAssetId, setBackgroundAssetId] = React.useState<string>(
    saved?.backgroundAssetId ?? ""
  );

  const [imageAssets, setImageAssets] = React.useState<ApiAsset[]>([]);
  const [loadingAssets, setLoadingAssets] = React.useState(false);

  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isExportingAlpha, setIsExportingAlpha] = React.useState(false);
  const [isCreatingCutout, setIsCreatingCutout] = React.useState(false);
  const [isDisabling, setIsDisabling] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [progressLabel, setProgressLabel] = React.useState("");

  React.useEffect(() => {
    if (replaceType !== "image") return;
    let active = true;
    setLoadingAssets(true);
    listAssets("image")
      .then((assets) => {
        if (active) setImageAssets(assets);
      })
      .catch(() => {
        if (active) setImageAssets([]);
      })
      .finally(() => {
        if (active) setLoadingAssets(false);
      });
    return () => {
      active = false;
    };
  }, [replaceType]);

  if (!doc) return null;

  const hasCachedMaskForMode =
    mode !== "chroma-key" &&
    Boolean(saved?.maskVideoKey) &&
    saved?.mode === mode;

  const ensureMaskUploaded = async (forceResegment: boolean): Promise<{
    maskVideoKey?: string;
    maskFps?: number;
  }> => {
    if (mode === "chroma-key") {
      return { maskVideoKey: undefined, maskFps: undefined };
    }
    if (hasCachedMaskForMode && !forceResegment && saved?.maskVideoKey) {
      return { maskVideoKey: saved.maskVideoKey, maskFps: saved.maskFps ?? 10 };
    }
    if (!videoUrl) {
      throw new Error("Wait for the clip video to finish loading.");
    }

    const result = await generateVideoSegmentationMask({
      videoUrl,
      mode,
      onProgress: (pct, label) => {
        setProgress(pct);
        setProgressLabel(label);
      },
    });

    if (result.foregroundCoverage < 0.015) {
      toast.warning(
        "Low subject detection",
        mode === "ai-object"
          ? "DeepLabV3 detected very little foreground. Try AI Person or Chroma Key mode."
          : "No person detected in frame. Try AI Object / Product mode instead."
      );
    }

    setProgress(74);
    setProgressLabel("Uploading matte mask…");

    const uploadInfo = await getBgMaskUploadUrl(doc.clipId, {
      contentType: result.mimeType,
      fileSizeBytes: result.blob.size,
    });

    await uploadBlobToPresignedUrl({
      url: uploadInfo.uploadUrl,
      blob: result.blob,
      contentType: result.mimeType,
      onProgress: (upPct) => {
        setProgress(74 + Math.round(upPct * 0.12));
      },
    });

    return { maskVideoKey: uploadInfo.key, maskFps: result.maskFps };
  };

  const handleApply = async (forceResegment = false) => {
    if (!videoUrl) {
      toast.warning("Video not ready", "Wait for the clip video to finish loading.");
      return;
    }
    if (replaceType === "image" && !backgroundAssetId) {
      toast.warning("Select background image", "Pick an uploaded image from the list below.");
      return;
    }

    setIsProcessing(true);
    setProgress(4);
    setProgressLabel("Preparing background removal…");

    try {
      const { maskVideoKey, maskFps } = await ensureMaskUploaded(forceResegment);

      setProgress(88);
      setProgressLabel("Compositing background with FFmpeg…");

      const updatedClip = await applyClipBackgroundRemoval(doc.clipId, {
        mode,
        replaceType,
        solidColor,
        gradientFrom,
        gradientTo,
        blurAmount,
        backgroundAssetId: replaceType === "image" ? backgroundAssetId : undefined,
        feather: Number((feather / 100).toFixed(2)),
        keyColor,
        similarity: Number((similarity / 100).toFixed(2)),
        smoothness: Number((smoothness / 100).toFixed(2)),
        maskVideoKey,
        maskFps,
      });

      setProgress(100);
      mutateDoc((draft) => {
        const nextBg = updatedClip.editDoc.bgRemoval;
        const nextDraft = {
          ...draft,
          bgRemoval: nextBg,
        };
        return nextBg?.transparentVideoUrl
          ? {
              ...nextDraft,
              layerOrder: insertSubjectLayerInOrder(nextDraft),
            }
          : nextDraft;
      });
      onClipUpdated(updatedClip);

      if (updatedClip.editDoc.bgRemoval?.transparentVideoUrl) {
        toast.success(
          "Background removed",
          "Shapes and overlays now sit behind your subject while captions stay on top."
        );
      } else {
        toast.warning(
          "Background removed (no cutout layer)",
          "Could not generate transparent subject cutout, so shapes may still sit above the subject. Try Enable Subject Cutout."
        );
      }
    } catch (err) {
      toast.error(
        "Background removal failed",
        err instanceof Error ? err.message : "Could not process clip background."
      );
    } finally {
      setIsProcessing(false);
      setProgress(0);
      setProgressLabel("");
    }
  };

  const handleExportTransparentWebm = async () => {
    if (!videoUrl) {
      toast.warning("Video not ready", "Wait for the clip video to finish loading.");
      return;
    }

    setIsExportingAlpha(true);
    setProgress(4);
    setProgressLabel("Preparing transparent WebM (VP9 Alpha)…");

    try {
      const { maskVideoKey, maskFps } = await ensureMaskUploaded(false);

      setProgress(88);
      setProgressLabel("Rendering true alpha WebM (yuva420p)…");

      const res = await exportTransparentWebm(doc.clipId, {
        mode,
        feather: Number((feather / 100).toFixed(2)),
        keyColor,
        similarity: Number((similarity / 100).toFixed(2)),
        smoothness: Number((smoothness / 100).toFixed(2)),
        maskVideoKey,
        maskFps,
      });

      mutateDoc((draft) => {
        const nextDraft = {
          ...draft,
          bgRemoval: res.clip.editDoc.bgRemoval,
        };
        return {
          ...nextDraft,
          layerOrder: insertSubjectLayerInOrder(nextDraft),
        };
      });
      onClipUpdated(res.clip);

      const anchor = document.createElement("a");
      anchor.href = res.downloadUrl;
      anchor.download = res.fileName;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      toast.success(
        "Transparent WebM ready",
        "Downloaded real alpha-channel WebM and enabled the Video Subject Cutout layer."
      );
    } catch (err) {
      toast.error(
        "Transparent export failed",
        err instanceof Error ? err.message : "Could not render transparent WebM."
      );
    } finally {
      setIsExportingAlpha(false);
      setProgress(0);
      setProgressLabel("");
    }
  };

  const handleEnableSubjectCutout = async () => {
    if (!videoUrl) {
      toast.warning("Video not ready", "Wait for the clip video to finish loading.");
      return;
    }

    setIsCreatingCutout(true);
    setProgress(4);
    setProgressLabel("Detecting foreground subject for behind-subject layering…");

    try {
      const { maskVideoKey, maskFps } = await ensureMaskUploaded(false);

      setProgress(88);
      setProgressLabel("Rendering transparent subject cutout (VP9 Alpha)…");

      const res = await exportTransparentWebm(doc.clipId, {
        mode,
        feather: Number((feather / 100).toFixed(2)),
        keyColor,
        similarity: Number((similarity / 100).toFixed(2)),
        smoothness: Number((smoothness / 100).toFixed(2)),
        maskVideoKey,
        maskFps,
      });

      mutateDoc((draft) => {
        const nextDraft = {
          ...draft,
          bgRemoval: res.clip.editDoc.bgRemoval,
        };
        return {
          ...nextDraft,
          layerOrder: insertSubjectLayerInOrder(nextDraft),
        };
      });
      onClipUpdated(res.clip);

      toast.success(
        "Subject cutout enabled",
        "Shapes and overlays now appear behind the subject while captions stay on top."
      );
    } catch (err) {
      toast.error(
        "Subject cutout failed",
        err instanceof Error ? err.message : "Could not create subject cutout."
      );
    } finally {
      setIsCreatingCutout(false);
      setProgress(0);
      setProgressLabel("");
    }
  };

  const handleRestoreOriginal = async () => {
    setIsDisabling(true);
    try {
      const updatedClip = await disableClipBackgroundRemoval(doc.clipId);
      mutateDoc((draft) => ({
        ...draft,
        bgRemoval: updatedClip.editDoc.bgRemoval,
        layerOrder: draft.layerOrder?.filter((k) => k !== "sys:subject"),
      }));
      onClipUpdated(updatedClip);
      toast.success("Original background restored", "Your clip is back to the original video.");
    } catch (err) {
      toast.error(
        "Could not restore original",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsDisabling(false);
    }
  };

  const isActive = Boolean(saved?.enabled && saved?.compositedVideoUrl);

  return (
    <div className="space-y-5">
      {/* Header Status Card */}
      <div className="rounded-[14px] border border-rc-border bg-rc-bg/65 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rc-text">
            <Eraser className="h-4 w-4 text-rc-accent-start" aria-hidden="true" />
            Video Background Removal
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
              isActive
                ? "border-rc-success/35 bg-rc-success/12 text-rc-success"
                : "border-rc-border bg-rc-surface text-rc-muted"
            )}
          >
            {isActive ? (
              <>
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Active
              </>
            ) : (
              "Original"
            )}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-rc-muted">
          Non-destructive cutout for preview &amp; MP4 export. Use <strong className="text-rc-text">AI Object</strong> for products/bottles, <strong className="text-rc-text">AI Person</strong> for creators, or <strong className="text-rc-text">Chroma Key</strong> for green screens.
        </p>
      </div>

      {/* Mode Selection */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
          Cutout Mode
        </p>
        <div className="grid grid-cols-1 gap-1.5">
          {[
            {
              id: "ai-object" as const,
              label: "AI Object / Product",
              desc: "Bottles, products, hands, pets & people (DeepLabV3)",
              icon: <Box className="h-4 w-4 shrink-0" aria-hidden="true" />,
            },
            {
              id: "ai-person" as const,
              label: "AI Person (Portrait)",
              desc: "Best for talking-head creators & hair edges",
              icon: <User className="h-4 w-4 shrink-0" aria-hidden="true" />,
            },
            {
              id: "chroma-key" as const,
              label: "Chroma Key (Color Screen)",
              desc: "Instant FFmpeg green/blue/solid color removal",
              icon: <Pipette className="h-4 w-4 shrink-0" aria-hidden="true" />,
            },
          ].map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors rc-focus-ring",
                  active
                    ? "border-rc-accent-start/70 bg-rc-accent-start/12 text-white"
                    : "border-rc-border bg-rc-bg/60 text-rc-muted hover:border-white/20 hover:text-rc-text"
                )}
              >
                <span className={active ? "text-rc-accent-start" : "text-rc-muted"}>
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold">{item.label}</p>
                  <p className="truncate text-[10px] opacity-80">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Replacement Background */}
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
          New Background
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: "solid" as const, label: "Solid" },
            { id: "blur" as const, label: "Blur" },
            { id: "gradient" as const, label: "Gradient" },
            { id: "image" as const, label: "Image" },
            { id: "transparent" as const, label: "Transparent" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setReplaceType(opt.id)}
              className={cn(
                "rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors rc-focus-ring",
                replaceType === opt.id
                  ? "border-rc-accent-start/70 bg-rc-accent-start/12 text-white"
                  : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Transparent Mode Explanation */}
        {replaceType === "transparent" && (
          <div className="rounded-xl border border-rc-accent-start/30 bg-rc-accent-start/8 p-3 text-[11px] leading-relaxed text-rc-muted">
            Standard MP4 cannot hold alpha transparency (uses dark <code className="text-rc-text">#0B0B0F</code> matte in preview/MP4). Click <strong className="text-rc-text">Download Transparent WebM</strong> below for a real <code className="text-rc-text">yuva420p</code> alpha-channel cutout!
          </div>
        )}

        {/* Solid Color Picker */}
        {replaceType === "solid" && (
          <div className="space-y-2 rounded-xl border border-rc-border bg-rc-bg/60 p-3">
            <div className="flex flex-wrap gap-2">
              {SOLID_SWATCHES.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  title={swatch.label}
                  onClick={() => setSolidColor(swatch.value)}
                  className={cn(
                    "h-7 w-7 rounded-full border-2 transition-transform rc-focus-ring",
                    solidColor.toUpperCase() === swatch.value
                      ? "scale-110 border-rc-accent-start"
                      : "border-white/20"
                  )}
                  style={{ backgroundColor: swatch.value }}
                />
              ))}
            </div>
            <label className="flex items-center justify-between text-[11px] text-rc-muted">
              <span>Custom Color</span>
              <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-rc-surface px-2 py-1 font-mono text-rc-text">
                <input
                  type="color"
                  value={solidColor}
                  onChange={(e) => setSolidColor(e.target.value)}
                  className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                />
                {solidColor.toUpperCase()}
              </span>
            </label>
          </div>
        )}

        {/* Gradient Picker */}
        {replaceType === "gradient" && (
          <div className="space-y-2.5 rounded-xl border border-rc-border bg-rc-bg/60 p-3">
            <div className="grid grid-cols-2 gap-1.5">
              {GRADIENT_PRESETS.map((g) => (
                <button
                  key={g.label}
                  type="button"
                  onClick={() => {
                    setGradientFrom(g.from);
                    setGradientTo(g.to);
                  }}
                  className="flex items-center gap-2 rounded-lg border border-white/10 bg-rc-surface px-2 py-1.5 text-[11px] text-rc-text hover:border-white/25"
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full"
                    style={{ background: `linear-gradient(180deg, ${g.from}, ${g.to})` }}
                  />
                  {g.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-rc-surface px-2 py-1 text-[10px] text-rc-muted">
                Top
                <input
                  type="color"
                  value={gradientFrom}
                  onChange={(e) => setGradientFrom(e.target.value)}
                  className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-rc-surface px-2 py-1 text-[10px] text-rc-muted">
                Bottom
                <input
                  type="color"
                  value={gradientTo}
                  onChange={(e) => setGradientTo(e.target.value)}
                  className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </div>
        )}

        {/* Blur Amount */}
        {replaceType === "blur" && (
          <div className="rounded-xl border border-rc-border bg-rc-bg/60 p-3">
            <Slider
              label="Background Blur"
              value={blurAmount}
              min={4}
              max={45}
              unit="px"
              onChange={setBlurAmount}
            />
          </div>
        )}

        {/* Image Backdrop Picker */}
        {replaceType === "image" && (
          <div className="space-y-2 rounded-xl border border-rc-border bg-rc-bg/60 p-3">
            {loadingAssets ? (
              <div className="flex items-center justify-center py-4 text-xs text-rc-muted">
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                Loading Media Library images…
              </div>
            ) : imageAssets.length === 0 ? (
              <p className="text-[11px] leading-relaxed text-rc-muted">
                <ImageIcon className="mr-1 inline h-3.5 w-3.5" />
                No uploaded images yet. Upload a background image in the <strong className="text-rc-text">Media</strong> tab first.
              </p>
            ) : (
              <div className="grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto">
                {imageAssets.map((asset) => {
                  const selected = backgroundAssetId === asset._id;
                  return (
                    <button
                      key={asset._id}
                      type="button"
                      onClick={() => setBackgroundAssetId(asset._id)}
                      className={cn(
                        "relative aspect-9/16 overflow-hidden rounded-lg border-2 transition-all",
                        selected ? "border-rc-accent-start" : "border-white/10 hover:border-white/30"
                      )}
                    >
                      {asset.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={asset.url}
                          alt={asset.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-rc-surface text-[9px] text-rc-muted">
                          {asset.name}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edge / Key Tuning */}
      <div className="space-y-3 rounded-xl border border-rc-border bg-rc-bg/60 p-3">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          Edge Controls
        </p>

        {mode === "chroma-key" ? (
          <>
            <label className="flex items-center justify-between text-[11px] text-rc-muted">
              <span>Key Screen Color</span>
              <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-rc-surface px-2 py-1 font-mono text-rc-text">
                <input
                  type="color"
                  value={keyColor}
                  onChange={(e) => setKeyColor(e.target.value)}
                  className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                />
                {keyColor.toUpperCase()}
              </span>
            </label>
            <Slider
              label="Color Similarity"
              value={similarity}
              min={5}
              max={80}
              unit="%"
              onChange={setSimilarity}
            />
            <Slider
              label="Edge Smoothness"
              value={smoothness}
              min={0}
              max={50}
              unit="%"
              onChange={setSmoothness}
            />
          </>
        ) : (
          <Slider
            label="Edge Feather (Softness)"
            value={feather}
            min={0}
            max={100}
            unit="%"
            onChange={setFeather}
          />
        )}
      </div>

      {/* Progress */}
      {(isProcessing || isExportingAlpha || isCreatingCutout) && (
        <ProgressBar value={progress} label={progressLabel} showValue size="sm" />
      )}

      {/* Actions */}
      <div className="space-y-2">
        <Button
          size="sm"
          variant="primary"
          fullWidth
          isLoading={isProcessing}
          disabled={isExportingAlpha || isCreatingCutout}
          loadingText="Processing…"
          leftIcon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void handleApply(false)}
        >
          {hasCachedMaskForMode ? "Update Background (Fast)" : "Remove Background"}
        </Button>

        <Button
          size="sm"
          variant="secondary"
          fullWidth
          isLoading={isCreatingCutout}
          disabled={isProcessing || isExportingAlpha}
          loadingText="Creating cutout…"
          leftIcon={<Layers className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void handleEnableSubjectCutout()}
        >
          {saved?.transparentVideoUrl
            ? "Update Subject Cutout (Behind Subject)"
            : "Enable Subject Cutout (Place Shapes Behind)"}
        </Button>

        <Button
          size="sm"
          variant="secondary"
          fullWidth
          isLoading={isExportingAlpha}
          disabled={isProcessing || isCreatingCutout}
          loadingText="Exporting WebM…"
          leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void handleExportTransparentWebm()}
        >
          Download Transparent WebM (Alpha)
        </Button>

        {hasCachedMaskForMode && (
          <Button
            size="sm"
            variant="ghost"
            fullWidth
            disabled={isProcessing || isExportingAlpha || isCreatingCutout}
            leftIcon={<Eraser className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleApply(true)}
          >
            Re-scan AI Mask
          </Button>
        )}

        {isActive && (
          <Button
            size="sm"
            variant="outline"
            fullWidth
            isLoading={isDisabling}
            loadingText="Restoring…"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleRestoreOriginal()}
          >
            Restore Original Background
          </Button>
        )}
      </div>
    </div>
  );
}
