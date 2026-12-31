"use client";

import * as React from "react";
import { Crop, Heart, Loader2, Plus, ScanFace, Sparkles, Trash2, UserCheck } from "lucide-react";
import { Button, ProgressBar, Slider, toast } from "@/components/ui";
import {
  EFFECT_CATEGORIES,
  EFFECT_LIST,
  getEffectDefinition,
} from "@/components/editor/remotion/effects/registry";
import { LibraryToolbar } from "./library-toolbar";
import { reframeClip, uploadSegmentationMask } from "@/lib/api";
import { DEFAULT_CROP_CONFIG, resolveCropAtFrame } from "@/lib/crop-math";
import {
  generatePersonCutoutPng,
  runMultiSpeakerFraming,
  runSmoothedFaceTracking,
} from "@/lib/mediapipe-vision";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { useFavouritesStore } from "@/stores/favourites-store";
import type { ApiClip } from "@/types/reel";
import { cn } from "@/lib/cn";

interface EffectsPanelProps {
  videoUrl?: string | null;
  onClipRefreshed?: (clip: ApiClip) => void;
}

export function EffectsPanel({ videoUrl, onClipRefreshed }: EffectsPanelProps) {
  const doc = useEditDocStore((s) => s.doc);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const totalFrames = useEditDocStore((s) => s.totalFrames);
  const addEffect = useEditDocStore((s) => s.addEffect);
  const updateEffect = useEditDocStore((s) => s.updateEffect);
  const removeEffect = useEditDocStore((s) => s.removeEffect);
  const updateCrop = useEditDocStore((s) => s.updateCrop);

  const [isTrackingFaces, setIsTrackingFaces] = React.useState(false);
  const [isMultiSpeaker, setIsMultiSpeaker] = React.useState(false);
  const [trackProgress, setTrackProgress] = React.useState(0);
  const [isReframingBackend, setIsReframingBackend] = React.useState(false);
  const [segmentingEffectId, setSegmentingEffectId] = React.useState<string | null>(null);

  const favList = useFavouritesStore((s) => s.favourites.effects);
  const toggleFav = useFavouritesStore((s) => s.toggle);
  const [fxSearch, setFxSearch] = React.useState("");
  const [fxCategory, setFxCategory] = React.useState("All");
  const [fxOnlyFavs, setFxOnlyFavs] = React.useState(false);
  const [hoveredFx, setHoveredFx] = React.useState<string | null>(null);

  if (!doc) return null;

  const filteredEffects = EFFECT_LIST.filter((def) => {
    if (fxOnlyFavs && !favList.includes(def.type)) return false;
    if (!fxOnlyFavs && fxCategory !== "All" && (def.category ?? "Graphics") !== fxCategory) return false;
    if (fxSearch.trim()) {
      const q = fxSearch.toLowerCase();
      return (
        def.label.toLowerCase().includes(q) ||
        def.description.toLowerCase().includes(q) ||
        (def.category ?? "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const crop = doc.crop ?? DEFAULT_CROP_CONFIG;
  const activeCropNow = resolveCropAtFrame(crop, currentFrame);

  const handleTrackFaces = async () => {
    if (!videoUrl) {
      toast.warning("No signed video URL", "Wait for the clip video to finish loading.");
      return;
    }
    setIsTrackingFaces(true);
    setTrackProgress(5);
    try {
      const result = await runSmoothedFaceTracking({
        videoUrl,
        fps: doc.fps,
        smoothing: crop.smoothing,
        onProgress: (pct) => setTrackProgress(pct),
      });

      updateCrop({
        mode: "auto-face",
        keyframes: result.keyframes,
      });

      toast.success(
        "Face tracking saved",
        `Detected ${result.facesFound}/${result.samplesScanned} frames with smoothed keyframes.`
      );
    } catch (err) {
      toast.error(
        "Face tracking failed",
        err instanceof Error ? err.message : "Could not run MediaPipe FaceDetector."
      );
    } finally {
      setIsTrackingFaces(false);
      setTrackProgress(0);
    }
  };

  const handleMultiSpeaker = async () => {
    if (!videoUrl) {
      toast.warning("No signed video URL", "Wait for the clip video to finish loading.");
      return;
    }
    setIsMultiSpeaker(true);
    setTrackProgress(5);
    try {
      const result = await runMultiSpeakerFraming({
        videoUrl,
        fps: doc.fps,
        onProgress: (pct) => setTrackProgress(pct),
      });
      updateCrop({
        mode: "auto-face",
        keyframes: result.keyframes,
      });
      toast.success(
        "Podcast Active Speaker ready",
        `${result.speakerSwitches} speaker cuts · ${result.multiFaceFrames} multi-face frames detected.`
      );
    } catch (err) {
      toast.error(
        "Active speaker scan failed",
        err instanceof Error ? err.message : "Could not analyze speakers."
      );
    } finally {
      setIsMultiSpeaker(false);
      setTrackProgress(0);
    }
  };

  const handleBackendReframe = async () => {
    setIsReframingBackend(true);
    try {
      const refreshed = await reframeClip(doc.clipId, {
        cropCenterX: activeCropNow.centerX,
        cropCenterY: activeCropNow.centerY,
      });
      onClipRefreshed?.(refreshed);
      toast.success(
        "Source re-cut via FFmpeg",
        `Reframed at X ${(activeCropNow.centerX * 100).toFixed(0)}% / Y ${(activeCropNow.centerY * 100).toFixed(0)}%.`
      );
    } catch (err) {
      toast.error(
        "Reframe failed",
        err instanceof Error ? err.message : "Could not re-cut clip on backend."
      );
    } finally {
      setIsReframingBackend(false);
    }
  };

  const handleGeneratePersonMask = async (effectId: string) => {
    if (!videoUrl) {
      toast.warning("No signed video URL", "Load the clip video first.");
      return;
    }
    setSegmentingEffectId(effectId);
    try {
      const timeSec = Math.max(0.1, currentFrame / doc.fps);
      const imageDataUrl = await generatePersonCutoutPng({ videoUrl, timeSec });
      const { maskKey, maskUrl } = await uploadSegmentationMask(doc.clipId, {
        effectId,
        imageDataUrl,
      });

      updateEffect(effectId, {
        params: { maskKey, maskUrl },
      });

      toast.success(
        "Person mask saved to R2",
        "Text-behind-speaker cutout now matches preview & export."
      );
    } catch (err) {
      toast.error(
        "Person segmentation failed",
        err instanceof Error ? err.message : "Could not run MediaPipe ImageSegmenter."
      );
    } finally {
      setSegmentingEffectId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Smoothed Face Tracking & Manual Crop Override */}
      <div className="space-y-3 rounded-[14px] border border-rc-border bg-rc-bg/65 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
            <ScanFace className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
            Reframe & Crop
          </span>
          <span className="font-mono text-[10px] text-rc-muted">
            {crop.keyframes.length} kf
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => updateCrop({ mode: "auto-face" })}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors rc-focus-ring",
              crop.mode === "auto-face"
                ? "border-rc-accent-start/70 bg-rc-accent-start/12 text-white"
                : "border-rc-border bg-rc-surface text-rc-muted"
            )}
          >
            Auto Face Track
          </button>
          <button
            type="button"
            onClick={() => updateCrop({ mode: "manual" })}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors rc-focus-ring",
              crop.mode === "manual"
                ? "border-rc-accent-start/70 bg-rc-accent-start/12 text-white"
                : "border-rc-border bg-rc-surface text-rc-muted"
            )}
          >
            Manual Override
          </button>
        </div>

        {crop.mode === "auto-face" ? (
          <div className="space-y-3">
            <Slider
              label="Tracking Smoothing"
              value={Math.round(crop.smoothing * 100)}
              min={0}
              max={95}
              unit="%"
              onChange={(pct) => updateCrop({ smoothing: Number((pct / 100).toFixed(2)) })}
            />
            {isTrackingFaces && (
              <ProgressBar
                value={trackProgress}
                label="Scanning faces (MediaPipe)…"
                showValue
                size="sm"
              />
            )}
            <Button
              size="sm"
              variant="primary"
              fullWidth
              isLoading={isTrackingFaces}
              loadingText="Tracking faces…"
              leftIcon={<ScanFace className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void handleTrackFaces()}
            >
              Run Face Tracking
            </Button>
            <Button
              size="sm"
              variant="secondary"
              fullWidth
              isLoading={isMultiSpeaker}
              loadingText="Switching speakers…"
              leftIcon={<UserCheck className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void handleMultiSpeaker()}
            >
              Podcast Active Speaker Cut
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <Slider
              label="Crop Horizontal (X)"
              value={Math.round(crop.manualX * 100)}
              min={0}
              max={100}
              unit="%"
              onChange={(pct) => updateCrop({ manualX: Number((pct / 100).toFixed(3)) })}
            />
            <Slider
              label="Crop Vertical (Y)"
              value={Math.round(crop.manualY * 100)}
              min={0}
              max={100}
              unit="%"
              onChange={(pct) => updateCrop({ manualY: Number((pct / 100).toFixed(3)) })}
            />
            <Slider
              label="Manual Zoom"
              value={crop.manualZoom}
              min={1}
              max={2.2}
              step={0.05}
              unit="×"
              onChange={(manualZoom) => updateCrop({ manualZoom })}
            />
          </div>
        )}

        <Button
          size="sm"
          variant="outline"
          fullWidth
          isLoading={isReframingBackend}
          loadingText="Re-cutting via FFmpeg…"
          leftIcon={<Crop className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void handleBackendReframe()}
        >
          Apply Crop on Backend (FFmpeg)
        </Button>
      </div>

      {/* Add Effect Library (30 effects & transitions) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Effects & Transitions ({EFFECT_LIST.length})
          </p>
          <span className="font-mono text-[10px] text-rc-muted">@{currentFrame}f</span>
        </div>

        <LibraryToolbar
          search={fxSearch}
          onSearchChange={setFxSearch}
          placeholder="Search 30 effects & transitions…"
          categories={EFFECT_CATEGORIES}
          activeCategory={fxCategory}
          onCategoryChange={setFxCategory}
          onlyFavourites={fxOnlyFavs}
          onToggleFavourites={() => setFxOnlyFavs((v) => !v)}
          favouritesCount={favList.length}
        />

        {filteredEffects.length === 0 ? (
          <div className="rounded-rc-md border border-dashed border-rc-border p-4 text-center text-xs text-rc-muted">
            No matching effects.
          </div>
        ) : (
          <div className="grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto pr-1">
            {filteredEffects.map((def) => {
              const isFav = favList.includes(def.type);
              const isHovered = hoveredFx === def.type;

              return (
                <div
                  key={def.type}
                  onMouseEnter={() => setHoveredFx(def.type)}
                  onMouseLeave={() => setHoveredFx(null)}
                  className={cn(
                    "flex items-center gap-2 rounded-[10px] border px-2.5 py-2 transition-all",
                    isHovered
                      ? "border-white/25 bg-rc-raised"
                      : "border-rc-border bg-rc-bg/60"
                  )}
                >
                  <button
                    type="button"
                    aria-label={`Favourite ${def.label}`}
                    onClick={() => void toggleFav("effects", def.type)}
                    className={cn(
                      "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors rc-focus-ring",
                      isFav ? "text-rc-accent-end" : "text-rc-muted hover:text-white"
                    )}
                  >
                    <Heart className={cn("h-3 w-3", isFav && "fill-current")} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const start =
                        def.type === "progress-bar"
                          ? 0
                          : Math.min(currentFrame, Math.max(0, totalFrames - 20));
                      const end =
                        def.type === "progress-bar"
                          ? totalFrames
                          : Math.min(start + def.defaultDurationFrames, totalFrames);

                      addEffect({
                        id: `fx-${def.type}-${Date.now()}`,
                        type: def.type,
                        from: start,
                        to: end,
                        params: { ...def.defaultParams },
                      });
                    }}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left rc-focus-ring rounded"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-2.5 w-2.5 shrink-0 rounded-full transition-transform duration-200",
                          isHovered && "scale-150"
                        )}
                        style={{
                          backgroundColor: def.color,
                          boxShadow: isHovered ? `0 0 12px ${def.color}` : "none",
                        }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-rc-text">
                          {def.label}{" "}
                          <span className="font-normal text-[10px] text-rc-muted">
                            · {def.category ?? "FX"}
                          </span>
                        </p>
                        <p className="truncate text-[10px] text-rc-muted">{def.description}</p>
                      </div>
                    </div>
                    <Plus className="h-3.5 w-3.5 shrink-0 text-[#FF8866]" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Active Effects */}
      <div className="space-y-3 border-t border-rc-border pt-5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Active Effects
          </p>
          <span className="font-mono text-[11px] tabular-nums text-rc-muted">
            {doc.effects.length}
          </span>
        </div>

        {doc.effects.length === 0 ? (
          <div className="rounded-rc-md border border-dashed border-rc-border p-5 text-center text-xs text-rc-muted">
            No effects added yet. Choose one above or drag blocks on the timeline.
          </div>
        ) : (
          <div className="space-y-3">
            {doc.effects.map((fx) => {
              const def = getEffectDefinition(fx.type);
              const isTbs = fx.type === "text-behind-speaker";
              const hasMask = Boolean(fx.params.maskUrl || fx.params.maskKey);

              return (
                <div
                  key={fx.id}
                  className="space-y-3 rounded-rc-md border border-rc-border bg-rc-bg/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-rc-text">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: def.color }}
                      />
                      {def.label}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${def.label}`}
                      onClick={() => removeEffect(fx.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-rc-muted hover:bg-rc-danger/15 hover:text-rc-danger rc-focus-ring"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Frame range inputs */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wider text-rc-muted">
                        From (frame)
                      </span>
                      <input
                        type="number"
                        value={fx.from}
                        onChange={(e) => updateEffect(fx.id, { from: Number(e.target.value) })}
                        className="w-full rounded-lg border border-white/8 bg-rc-surface px-2.5 py-1.5 font-mono text-xs tabular-nums text-rc-text outline-none focus:border-rc-accent-start"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] uppercase tracking-wider text-rc-muted">
                        To (frame)
                      </span>
                      <input
                        type="number"
                        value={fx.to}
                        onChange={(e) => updateEffect(fx.id, { to: Number(e.target.value) })}
                        className="w-full rounded-lg border border-white/8 bg-rc-surface px-2.5 py-1.5 font-mono text-xs tabular-nums text-rc-text outline-none focus:border-rc-accent-start"
                      />
                    </label>
                  </div>

                  {/* Real MediaPipe Person Segmentation control for Text Behind Speaker */}
                  {isTbs && (
                    <div className="space-y-2 rounded-[10px] border border-[#A78BFA]/30 bg-[#A78BFA]/[0.08] p-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-rc-text">
                          {hasMask ? (
                            <UserCheck className="h-3.5 w-3.5 text-rc-success" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                          )}
                          {hasMask ? "Cutout mask synced to R2" : "No person mask yet"}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        fullWidth
                        isLoading={segmentingEffectId === fx.id}
                        loadingText="Segmenting person…"
                        leftIcon={
                          segmentingEffectId === fx.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          )
                        }
                        onClick={() => void handleGeneratePersonMask(fx.id)}
                      >
                        {hasMask ? "Regenerate Mask at Playhead" : "Segment Person (MediaPipe)"}
                      </Button>
                    </div>
                  )}

                  {/* Dynamic params */}
                  {def.paramsSchema.map((param) => {
                    if (param.kind === "number") {
                      const val = Number(fx.params[param.key] ?? def.defaultParams[param.key] ?? param.min);
                      return (
                        <Slider
                          key={param.key}
                          label={param.label}
                          value={val}
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          unit={param.unit}
                          onChange={(nextVal) =>
                            updateEffect(fx.id, { params: { [param.key]: nextVal } })
                          }
                        />
                      );
                    }

                    if (param.kind === "text") {
                      const val = String(fx.params[param.key] ?? def.defaultParams[param.key] ?? "");
                      return (
                        <label key={param.key} className="block space-y-1">
                          <span className="text-[11px] font-medium text-rc-muted">
                            {param.label}
                          </span>
                          <input
                            type="text"
                            value={val}
                            placeholder={param.placeholder}
                            onChange={(e) =>
                              updateEffect(fx.id, { params: { [param.key]: e.target.value } })
                            }
                            className="h-9 w-full rounded-lg border border-white/8 bg-rc-surface px-2.5 text-xs text-rc-text outline-none focus:border-rc-accent-start"
                          />
                        </label>
                      );
                    }

                    const colorVal = String(fx.params[param.key] ?? def.defaultParams[param.key] ?? "#FF7A45");
                    return (
                      <div key={param.key} className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-rc-muted">{param.label}</span>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/8 bg-rc-surface px-2 py-1 font-mono text-[11px] text-rc-text">
                          <input
                            type="color"
                            value={colorVal}
                            onChange={(e) =>
                              updateEffect(fx.id, { params: { [param.key]: e.target.value } })
                            }
                            className="h-4 w-4 cursor-pointer appearance-none rounded border-0 bg-transparent p-0"
                          />
                          <span>{colorVal.toUpperCase()}</span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
