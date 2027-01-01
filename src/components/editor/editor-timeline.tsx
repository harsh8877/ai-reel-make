"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  Flag,
  ImagePlus,
  Layers,
  Loader2,
  Pause,
  Play,
  Repeat,
  Scissors,
  SkipBack,
  SkipForward,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button, Tooltip, toast } from "@/components/ui";
import { getEffectDefinition } from "@/components/editor/remotion/effects/registry";
import { getOrderedLayers } from "@/lib/layer-order";
import { getEffectiveSegments, useEditDocStore } from "@/stores/edit-doc-store";
import { clamp } from "@/lib/format";
import { cn } from "@/lib/cn";

interface EditorTimelineProps {
  filmstripUrls: string[];
  isGeneratingThumbnails: boolean;
  onGenerateThumbnails: () => void;
  onSeek: (frame: number) => void;
  onTogglePlay: () => void;
}

type DragState =
  | { kind: "playhead" }
  | {
      kind: "effect-move" | "effect-start" | "effect-end";
      effectId: string;
      originFrame: number;
      initialFrom: number;
      initialTo: number;
    }
  | {
      kind: "audio-move";
      trackId: string;
      originFrame: number;
      initialFrom: number;
      initialTo: number;
    }
  | {
      kind: "image-move";
      overlayId: string;
      originFrame: number;
      initialFrom: number;
      initialTo: number;
    };

const TIMELINE_HEIGHT_STORAGE_KEY = "reelcraft_timeline_height";
const MIN_TIMELINE_HEIGHT = 110;

function getMaxTimelineHeight(): number {
  if (typeof window === "undefined") return 560;
  return Math.max(240, Math.round(window.innerHeight * 0.65));
}

function formatTimecode(frame: number, fps: number): string {
  const safeFrame = Math.max(0, Math.floor(frame));
  const totalSec = Math.floor(safeFrame / fps);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const remFrames = safeFrame % fps;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}:${String(remFrames).padStart(2, "0")}`;
}

export function EditorTimeline({
  filmstripUrls,
  isGeneratingThumbnails,
  onGenerateThumbnails,
  onSeek,
  onTogglePlay,
}: EditorTimelineProps) {
  const doc = useEditDocStore((s) => s.doc);
  const totalFrames = useEditDocStore((s) => s.totalFrames);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const isPlaying = useEditDocStore((s) => s.isPlaying);
  const selectedSegmentId = useEditDocStore((s) => s.selectedSegmentId);
  const timelineZoom = useEditDocStore((s) => s.timelineZoom);
  const loopEnabled = useEditDocStore((s) => s.loopEnabled);
  const loopSelection = useEditDocStore((s) => s.loopSelection);

  const setSelectedSegmentId = useEditDocStore((s) => s.setSelectedSegmentId);
  const setTimelineZoom = useEditDocStore((s) => s.setTimelineZoom);
  const setLoopEnabled = useEditDocStore((s) => s.setLoopEnabled);
  const setLoopSelection = useEditDocStore((s) => s.setLoopSelection);
  const splitAtFrame = useEditDocStore((s) => s.splitAtFrame);
  const deleteSegment = useEditDocStore((s) => s.deleteSegment);
  const addMarker = useEditDocStore((s) => s.addMarker);
  const removeMarker = useEditDocStore((s) => s.removeMarker);
  const updateEffect = useEditDocStore((s) => s.updateEffect);
  const updateAudioTrack = useEditDocStore((s) => s.updateAudioTrack);
  const updateImageOverlay = useEditDocStore((s) => s.updateImageOverlay);
  const moveCanvasLayer = useEditDocStore((s) => s.moveCanvasLayer);
  const [layersOpen, setLayersOpen] = React.useState(false);

  // Real lazy audio waveform cache (music track -> normalized peak array)
  const [waveforms, setWaveforms] = React.useState<Record<string, number[]>>(
    {},
  );

  // Vertical resize state for dragging the bottom timeline panel up/down
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [panelHeight, setPanelHeight] = React.useState<number | null>(null);
  const [isResizingPanel, setIsResizingPanel] = React.useState(false);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(TIMELINE_HEIGHT_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= MIN_TIMELINE_HEIGHT) {
          setPanelHeight(
            clamp(
              Math.round(parsed),
              MIN_TIMELINE_HEIGHT,
              getMaxTimelineHeight(),
            ),
          );
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    const onWindowResize = () => {
      setPanelHeight((cur) =>
        cur === null
          ? null
          : clamp(cur, MIN_TIMELINE_HEIGHT, getMaxTimelineHeight()),
      );
    };
    window.addEventListener("resize", onWindowResize);
    return () => window.removeEventListener("resize", onWindowResize);
  }, []);

  const persistPanelHeight = React.useCallback((next: number | null) => {
    try {
      if (next === null) {
        window.localStorage.removeItem(TIMELINE_HEIGHT_STORAGE_KEY);
      } else {
        window.localStorage.setItem(
          TIMELINE_HEIGHT_STORAGE_KEY,
          String(Math.round(next)),
        );
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    const startY = e.clientY;
    const startHeight =
      panelHeight ?? panelRef.current?.getBoundingClientRect().height ?? 210;
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = "ns-resize";
    setIsResizingPanel(true);

    let latestHeight = startHeight;

    const handleMove = (ev: PointerEvent) => {
      const deltaY = startY - ev.clientY;
      latestHeight = clamp(
        Math.round(startHeight + deltaY),
        MIN_TIMELINE_HEIGHT,
        getMaxTimelineHeight(),
      );
      setPanelHeight(latestHeight);
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      document.body.style.cursor = prevCursor;
      setIsResizingPanel(false);
      persistPanelHeight(latestHeight);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const base =
      panelHeight ??
      Math.round(panelRef.current?.getBoundingClientRect().height ?? 210);
    const step = e.shiftKey ? 48 : 20;
    const next = clamp(
      e.key === "ArrowUp" ? base + step : base - step,
      MIN_TIMELINE_HEIGHT,
      getMaxTimelineHeight(),
    );
    setPanelHeight(next);
    persistPanelHeight(next);
  };

  const handleResizeReset = () => {
    setPanelHeight(null);
    persistPanelHeight(null);
  };

  React.useEffect(() => {
    const tracks = doc?.audioTracks ?? [];
    for (const tr of tracks) {
      if (!tr.url || waveforms[tr.id]) continue;
      let cancelled = false;
      fetch(tr.url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then(async (buf) => {
          if (!buf || cancelled) return;
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          const ctx = new AudioCtx();
          const decoded = await ctx.decodeAudioData(buf);
          await ctx.close().catch(() => undefined);
          const ch = decoded.getChannelData(0);
          const buckets = 48;
          const step = Math.max(1, Math.floor(ch.length / buckets));
          const peaks: number[] = [];
          let max = 0.001;
          for (let i = 0; i < buckets; i++) {
            let sum = 0;
            const start = i * step;
            for (let j = start; j < Math.min(ch.length, start + step); j += 8) {
              sum += Math.abs(ch[j] ?? 0);
            }
            const avg = sum / Math.max(1, step / 8);
            peaks.push(avg);
            if (avg > max) max = avg;
          }
          if (!cancelled) {
            setWaveforms((prev) => ({
              ...prev,
              [tr.id]: peaks.map((p) => Math.max(0.14, p / max)),
            }));
          }
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.audioTracks?.length]);

  const trackRef = React.useRef<HTMLDivElement>(null);
  const [drag, setDrag] = React.useState<DragState | null>(null);
  const [effectPreview, setEffectPreview] = React.useState<{
    id: string;
    from: number;
    to: number;
  } | null>(null);
  const previewRef = React.useRef<{
    id: string;
    from: number;
    to: number;
  } | null>(null);
  const [markerInputOpen, setMarkerInputOpen] = React.useState(false);
  const [markerLabel, setMarkerLabel] = React.useState("");

  const fps = doc?.fps ?? 30;
  const safeTotal = Math.max(1, totalFrames);

  const frameFromClientX = React.useCallback(
    (clientX: number): number => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return 0;
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      return Math.round(ratio * (safeTotal - 1));
    },
    [safeTotal],
  );

  React.useEffect(() => {
    if (!drag || !doc) return;

    const handleMove = (e: PointerEvent) => {
      const targetFrame = frameFromClientX(e.clientX);

      if (drag.kind === "playhead") {
        onSeek(targetFrame);
      } else if (drag.kind === "audio-move" || drag.kind === "image-move") {
        const delta = targetFrame - drag.originFrame;
        const duration = Math.max(8, drag.initialTo - drag.initialFrom);
        let nextFrom = clamp(
          drag.initialFrom + delta,
          0,
          Math.max(0, safeTotal - duration),
        );
        // Magnetic snap to nearby beat markers
        const beatMarkers = (doc.markers ?? []).filter((m) =>
          m.id.startsWith("beat-"),
        );
        for (const bm of beatMarkers) {
          if (Math.abs(bm.frame - nextFrom) <= 4) {
            nextFrom = bm.frame;
            break;
          }
        }
        const nextTo = clamp(nextFrom + duration, nextFrom + 4, safeTotal);
        if (drag.kind === "audio-move") {
          updateAudioTrack(drag.trackId, { from: nextFrom, to: nextTo });
        } else {
          updateImageOverlay(drag.overlayId, { from: nextFrom, to: nextTo });
        }
      } else {
        const delta = targetFrame - drag.originFrame;
        const duration = Math.max(10, drag.initialTo - drag.initialFrom);
        let nextFrom = drag.initialFrom;
        let nextTo = drag.initialTo;

        if (drag.kind === "effect-move") {
          nextFrom = clamp(
            drag.initialFrom + delta,
            0,
            Math.max(0, safeTotal - duration),
          );
          nextTo = nextFrom + duration;
        } else if (drag.kind === "effect-start") {
          nextFrom = clamp(drag.initialFrom + delta, 0, drag.initialTo - 10);
        } else if (drag.kind === "effect-end") {
          nextTo = clamp(
            drag.initialTo + delta,
            drag.initialFrom + 10,
            safeTotal,
          );
        }

        const nextPreview = { id: drag.effectId, from: nextFrom, to: nextTo };
        previewRef.current = nextPreview;
        setEffectPreview(nextPreview);
      }
    };

    const handleUp = () => {
      if (
        (drag.kind === "effect-move" ||
          drag.kind === "effect-start" ||
          drag.kind === "effect-end") &&
        previewRef.current
      ) {
        updateEffect(previewRef.current.id, {
          from: previewRef.current.from,
          to: previewRef.current.to,
        });
      }
      previewRef.current = null;
      setEffectPreview(null);
      setDrag(null);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [drag, doc, frameFromClientX, onSeek, updateEffect, safeTotal]);

  if (!doc) return null;

  const segments = getEffectiveSegments(doc);
  const markers = doc.markers ?? [];
  const playheadPct = (currentFrame / safeTotal) * 100;

  const totalSeconds = Math.ceil(safeTotal / fps);
  const stepSeconds = Math.max(
    1,
    Math.ceil(totalSeconds / Math.round(8 * timelineZoom)),
  );
  const majorTicks: number[] = [];
  for (let s = 0; s <= totalSeconds; s += stepSeconds) {
    majorTicks.push(s * fps);
  }

  const handleSplit = () => {
    const ok = splitAtFrame(currentFrame);
    if (!ok) {
      toast.warning(
        "Cannot split here",
        "Move the playhead inside a segment (≥6 frames from edges).",
      );
    } else {
      toast({
        title: "Split segment",
        description: `Cut at frame ${currentFrame}.`,
      });
    }
  };

  const handleDeleteSelected = () => {
    if (!selectedSegmentId) return;
    const ok = deleteSegment(selectedSegmentId);
    if (!ok) {
      toast.warning(
        "Cannot delete",
        "At least one playback segment must remain.",
      );
    } else {
      toast({ title: "Segment deleted", description: "Press Ctrl+Z to undo." });
    }
  };

  const handleToggleLoop = () => {
    if (loopEnabled) {
      setLoopEnabled(false);
      return;
    }
    const targetSeg =
      segments.find((s) => s.id === selectedSegmentId) ?? segments[0];
    if (targetSeg) {
      setLoopSelection({ from: targetSeg.from, to: targetSeg.to });
      setLoopEnabled(true);
      onSeek(targetSeg.from);
      toast({
        title: "Loop selection enabled",
        description: `Looping frames ${targetSeg.from}–${targetSeg.to}.`,
      });
    }
  };

  const handleSubmitMarker = (e: React.FormEvent) => {
    e.preventDefault();
    addMarker(
      currentFrame,
      markerLabel || `Marker ${formatTimecode(currentFrame, fps)}`,
    );
    setMarkerLabel("");
    setMarkerInputOpen(false);
  };

  return (
    <div
      ref={panelRef}
      style={panelHeight !== null ? { height: panelHeight } : undefined}
      className="relative flex shrink-0 flex-col border-t border-rc-border bg-[#0F0F15] select-none"
    >
      {/* Vertical Resize Handle (drag up/down, double-click to reset) */}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="horizontal"
        aria-label="Resize timeline panel vertically"
        aria-valuemin={MIN_TIMELINE_HEIGHT}
        aria-valuemax={getMaxTimelineHeight()}
        aria-valuenow={panelHeight ?? undefined}
        title="Drag up/down to resize timeline (double-click to reset)"
        onPointerDown={handleResizePointerDown}
        onDoubleClick={handleResizeReset}
        onKeyDown={handleResizeKeyDown}
        className="group absolute -top-1.25 inset-x-0 z-30 flex h-2.5 cursor-ns-resize touch-none items-center justify-center rc-focus-ring"
      >
        <div
          className={cn(
            "h-0.5 w-full transition-colors",
            isResizingPanel
              ? "bg-rc-accent-start/80"
              : "bg-transparent group-hover:bg-rc-accent-start/50",
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute h-1 w-12 rounded-full transition-all",
            isResizingPanel
              ? "w-16 bg-rc-accent-start shadow-[0_0_10px_rgba(255,122,69,0.75)]"
              : "bg-white/25 group-hover:w-14 group-hover:bg-rc-accent-start",
          )}
        />
      </div>

      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-rc-border px-3 py-2 sm:px-4">
        {/* Left: Transport */}
        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            aria-label="Step back 1 frame"
            onClick={() => onSeek(Math.max(0, currentFrame - 1))}
            className="h-8 w-8"
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            size="icon"
            variant="primary"
            aria-label={isPlaying ? "Pause timeline" : "Play timeline"}
            onClick={onTogglePlay}
            className="h-8 w-8"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Step forward 1 frame"
            onClick={() => onSeek(Math.min(safeTotal - 1, currentFrame + 1))}
            className="h-8 w-8"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>

          <div className="ml-2 flex items-center gap-2 font-mono text-xs tabular-nums">
            <span className="font-semibold text-rc-text">
              {formatTimecode(currentFrame, fps)}
            </span>
            <span className="hidden text-rc-muted md:inline">
              {currentFrame}f / {safeTotal}f
            </span>
            <span className="hidden rounded-md border border-white/10 bg-rc-raised/80 px-2 py-0.5 text-[10px] text-rc-muted xl:inline">
              Space Play · ←/→ Seek · Ctrl+Z Undo
            </span>
          </div>
        </div>

        {/* Center/Right: NLE Tools */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Tooltip content="Split segment at playhead (S)" placement="top">
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Scissors className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={handleSplit}
              className="h-8 px-2.5 text-xs"
            >
              <span className="hidden sm:inline">Split</span>
            </Button>
          </Tooltip>

          <Tooltip content="Delete selected segment (Del)" placement="top">
            <Button
              size="sm"
              variant="secondary"
              disabled={!selectedSegmentId || segments.length <= 1}
              leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={handleDeleteSelected}
              className="h-8 px-2.5 text-xs"
            >
              <span className="hidden sm:inline">Delete</span>
            </Button>
          </Tooltip>

          <Tooltip content="Loop selected segment (L)" placement="top">
            <Button
              size="sm"
              variant={loopEnabled ? "primary" : "secondary"}
              leftIcon={<Repeat className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={handleToggleLoop}
              className="h-8 px-2.5 text-xs"
            >
              <span className="hidden sm:inline">Loop</span>
            </Button>
          </Tooltip>

          <Tooltip content="Add marker at playhead (M)" placement="top">
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Flag className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setMarkerInputOpen((o) => !o)}
              className="h-8 px-2.5 text-xs"
            >
              <span className="hidden sm:inline">Marker</span>
            </Button>
          </Tooltip>

          <Tooltip content="Reorder all canvas layers (#1 Top → Back)" placement="top">
            <Button
              size="sm"
              variant={layersOpen ? "primary" : "secondary"}
              onClick={() => setLayersOpen((o) => !o)}
              leftIcon={<Layers className="h-3.5 w-3.5" aria-hidden="true" />}
              className="h-8 px-2.5 text-xs"
            >
              <span className="hidden sm:inline">Layers</span>
            </Button>
          </Tooltip>

          <Tooltip
            content="Generate FFmpeg filmstrip thumbnails"
            placement="top"
          >
            <Button
              size="sm"
              variant="ghost"
              disabled={isGeneratingThumbnails}
              onClick={onGenerateThumbnails}
              leftIcon={
                isGeneratingThumbnails ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-rc-accent-start"
                    aria-hidden="true"
                  />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
              className="h-8 px-2 text-xs"
            >
              <span className="hidden xl:inline">Thumbs</span>
            </Button>
          </Tooltip>

          {/* Zoom controls */}
          <div className="ml-1 flex items-center gap-1 rounded-[10px] border border-rc-border bg-rc-surface px-1 py-0.5">
            <button
              type="button"
              aria-label="Zoom out timeline"
              onClick={() => setTimelineZoom(timelineZoom - 0.5)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-rc-muted hover:bg-white/6 hover:text-rc-text rc-focus-ring"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-7.5 text-center font-mono text-[10px] tabular-nums text-rc-text">
              {timelineZoom.toFixed(1)}×
            </span>
            <button
              type="button"
              aria-label="Zoom in timeline"
              onClick={() => setTimelineZoom(timelineZoom + 0.5)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-rc-muted hover:bg-white/6 hover:text-rc-text rc-focus-ring"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Inline Marker Creator */}
      {markerInputOpen && (
        <form
          onSubmit={handleSubmitMarker}
          className="flex shrink-0 items-center gap-2 border-b border-rc-border bg-rc-surface/90 px-4 py-2"
        >
          <Flag className="h-3.5 w-3.5 text-rc-warning" aria-hidden="true" />
          <span className="font-mono text-[11px] tabular-nums text-rc-muted">
            {currentFrame}f:
          </span>
          <input
            type="text"
            autoFocus
            value={markerLabel}
            onChange={(e) => setMarkerLabel(e.target.value)}
            placeholder="Marker label (e.g. Great hook)…"
            className="h-7 min-w-0 flex-1 max-w-xs rounded-lg border border-rc-border bg-rc-bg px-2.5 text-xs text-rc-text outline-none focus:border-rc-accent-start"
          />
          <Button
            type="submit"
            size="sm"
            variant="primary"
            className="h-7 px-3 text-xs"
          >
            Add
          </Button>
          <button
            type="button"
            aria-label="Cancel marker"
            onClick={() => setMarkerInputOpen(false)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-rc-muted hover:text-rc-text"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>
      )}

      {/* Unified Global Layer Order Strip (all overlays: Subs, Elements, Images, B-Roll, FX, HUD, Skill) */}
      {layersOpen && (() => {
        const orderedLayers = getOrderedLayers(doc);
        return (
          <div className="shrink-0 border-b border-rc-border bg-rc-surface/95 px-3 py-2 sm:px-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                <Layers className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
                All Layers ({orderedLayers.length})
              </span>
              <span className="text-[10px] text-rc-muted">
                #1 Front → #{orderedLayers.length} Back (applies to preview &amp; MP4 export)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {orderedLayers.map((layer, index) => (
                <div
                  key={layer.key}
                  className="flex items-center gap-1 rounded-lg border border-rc-border bg-rc-bg/85 px-2 py-1 text-[10.5px]"
                >
                  <span className="font-mono text-[9.5px] font-bold text-[#FF9566]">
                    #{index + 1}
                  </span>
                  <span className="rounded bg-rc-raised px-1 py-0.5 text-[8.5px] font-semibold uppercase text-rc-muted">
                    {layer.badge}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (layer.from !== undefined) onSeek(layer.from);
                    }}
                    className="max-w-30 truncate text-left font-medium text-rc-text hover:text-[#FF9566]"
                    title={layer.label}
                  >
                    {layer.label}
                  </button>
                  <button
                    type="button"
                    disabled={index === 0}
                    aria-label={`Move ${layer.label} forward`}
                    onClick={() => moveCanvasLayer(layer.key, "up")}
                    className="inline-flex h-5 w-5 items-center justify-center rounded text-rc-muted hover:bg-white/10 hover:text-rc-text disabled:opacity-25"
                  >
                    <ArrowUp className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === orderedLayers.length - 1}
                    aria-label={`Move ${layer.label} backward`}
                    onClick={() => moveCanvasLayer(layer.key, "down")}
                    className="inline-flex h-5 w-5 items-center justify-center rounded text-rc-muted hover:bg-white/10 hover:text-rc-text disabled:opacity-25"
                  >
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Unified Global Layer Order Strip (all overlays: Subs, Elements, Images, B-Roll, FX, HUD, Skill) */}
      {layersOpen && (() => {
        const orderedLayers = getOrderedLayers(doc);
        return (
          <div className="shrink-0 border-b border-rc-border bg-rc-surface/95 px-3 py-2 sm:px-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                <Layers className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
                All Layers ({orderedLayers.length})
              </span>
              <span className="text-[10px] text-rc-muted">
                #1 Front → #{orderedLayers.length} Back (applies to preview &amp; MP4 export)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {orderedLayers.map((layer, index) => (
                <div
                  key={layer.key}
                  className="flex items-center gap-1 rounded-lg border border-rc-border bg-rc-bg/85 px-2 py-1 text-[10.5px]"
                >
                  <span className="font-mono text-[9.5px] font-bold text-[#FF9566]">
                    #{index + 1}
                  </span>
                  <span className="rounded bg-rc-raised px-1 py-0.5 text-[8.5px] font-semibold uppercase text-rc-muted">
                    {layer.badge}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (layer.from !== undefined) onSeek(layer.from);
                    }}
                    className="max-w-30 truncate text-left font-medium text-rc-text hover:text-[#FF9566]"
                    title={layer.label}
                  >
                    {layer.label}
                  </button>
                  <button
                    type="button"
                    disabled={index === 0}
                    aria-label={`Move ${layer.label} forward`}
                    onClick={() => moveCanvasLayer(layer.key, "up")}
                    className="inline-flex h-5 w-5 items-center justify-center rounded text-rc-muted hover:bg-white/10 hover:text-rc-text disabled:opacity-25"
                  >
                    <ArrowUp className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === orderedLayers.length - 1}
                    aria-label={`Move ${layer.label} backward`}
                    onClick={() => moveCanvasLayer(layer.key, "down")}
                    className="inline-flex h-5 w-5 items-center justify-center rounded text-rc-muted hover:bg-white/10 hover:text-rc-text disabled:opacity-25"
                  >
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Zoomable scrollable tracks */}
      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto px-3 py-2.5 sm:px-4">
        <div
          ref={trackRef}
          style={{ width: `${Math.max(100, timelineZoom * 100)}%` }}
          className="relative min-w-80 space-y-1.5"
        >
          {/* Time Ruler + Loop Band + Markers */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Timeline playhead"
            aria-valuemin={0}
            aria-valuemax={safeTotal - 1}
            aria-valuenow={currentFrame}
            onPointerDown={(e) => {
              setDrag({ kind: "playhead" });
              onSeek(frameFromClientX(e.clientX));
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight")
                onSeek(Math.min(safeTotal - 1, currentFrame + 1));
              if (e.key === "ArrowLeft") onSeek(Math.max(0, currentFrame - 1));
            }}
            className="relative h-7 cursor-ew-resize rounded-t-md border-b border-white/10 bg-rc-surface/70 rc-focus-ring"
          >
            {/* Active Loop Selection Overlay */}
            {loopEnabled && loopSelection && (
              <div
                aria-hidden="true"
                style={{
                  left: `${(loopSelection.from / safeTotal) * 100}%`,
                  width: `${Math.max(1, ((loopSelection.to - loopSelection.from) / safeTotal) * 100)}%`,
                }}
                className="pointer-events-none absolute inset-y-0 border-x-2 border-rc-info bg-rc-info/20"
              />
            )}

            {majorTicks.map((tickFrame) => {
              const pct = (tickFrame / safeTotal) * 100;
              if (pct > 100) return null;
              return (
                <div
                  key={tickFrame}
                  style={{ left: `${pct}%` }}
                  className="pointer-events-none absolute top-0 flex h-full -translate-x-px flex-col justify-between"
                >
                  <span className="pl-1 font-mono text-[10px] leading-none tabular-nums text-rc-muted">
                    {tickFrame / fps}s
                  </span>
                  <span className="h-2 w-px bg-white/25" />
                </div>
              );
            })}

            {/* Markers */}
            {markers.map((marker) => {
              const pct = (marker.frame / safeTotal) * 100;
              return (
                <div
                  key={marker.id}
                  style={{ left: `${pct}%` }}
                  className="group absolute bottom-0 z-10 -translate-x-1/2"
                >
                  <button
                    type="button"
                    title={`${marker.label} (${marker.frame}f)`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSeek(marker.frame);
                    }}
                    className="flex h-3.5 w-3.5 rotate-45 items-center justify-center rounded-xs border border-rc-bg shadow-md transition-transform hover:scale-125"
                    style={{ backgroundColor: marker.color }}
                    aria-label={`Jump to marker ${marker.label}`}
                  />
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeMarker(marker.id);
                    }}
                    aria-label={`Delete marker ${marker.label}`}
                    className="absolute -top-5 left-1/2 hidden -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded bg-rc-raised px-1.5 py-0.5 text-[9px] text-white shadow group-hover:flex"
                  >
                    <span>{marker.label}</span>
                    <X className="h-2.5 w-2.5 text-rc-danger" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Kept Segments Track with REAL FFmpeg Filmstrip Thumbnails */}
          <div className="relative h-11 overflow-hidden rounded-lg border border-white/7 bg-[#09090D]">
            {/* Background filmstrip frames */}
            {filmstripUrls.length > 0 && (
              <div className="pointer-events-none absolute inset-0 flex opacity-45">
                {filmstripUrls.map((url, idx) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${url}-${idx}`}
                    src={url}
                    alt=""
                    className="h-full flex-1 object-cover border-r border-black/30"
                  />
                ))}
              </div>
            )}

            {/* Interactive Segment Blocks */}
            {segments.map((seg, idx) => {
              const left = (seg.from / safeTotal) * 100;
              const width = Math.max(
                1.5,
                ((seg.to - seg.from) / safeTotal) * 100,
              );
              const isSelected = seg.id === selectedSegmentId;

              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => {
                    setSelectedSegmentId(seg.id);
                    if (loopEnabled) {
                      setLoopSelection({ from: seg.from, to: seg.to });
                    }
                  }}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  className={cn(
                    "absolute inset-y-0.5 overflow-hidden rounded-md border-2 px-2 text-left transition-colors rc-focus-ring",
                    isSelected
                      ? "border-rc-accent-start bg-rc-accent-start/15 shadow-[0_0_12px_rgba(255,122,69,0.28)]"
                      : "border-white/25 bg-white/6 hover:border-white/45",
                  )}
                >
                  <span className="inline-flex rounded bg-rc-bg/75 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white backdrop-blur-sm">
                    S{idx + 1} · {seg.from}–{seg.to}f
                  </span>
                </button>
              );
            })}
          </div>

          {/* Words Track */}
          <div className="relative h-5 rounded-md border border-white/5 bg-rc-bg/60">
            {doc.words.map((word, idx) => {
              const left = (word.from / safeTotal) * 100;
              const width = Math.max(
                0.8,
                ((word.to - word.from) / safeTotal) * 100,
              );
              const isCurrent =
                currentFrame >= word.from && currentFrame <= word.to;
              return (
                <button
                  key={`${idx}-${word.from}`}
                  type="button"
                  onClick={() => onSeek(word.from)}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${word.text} (${word.from}–${word.to}f)`}
                  className={cn(
                    "absolute inset-y-0.5 overflow-hidden truncate rounded-sm border px-1 text-[9px] font-medium transition-colors",
                    isCurrent
                      ? "border-white/50 bg-rc-gradient text-white"
                      : "border-white/10 bg-white/9 text-rc-text/80 hover:bg-white/16",
                  )}
                >
                  {word.text}
                </button>
              );
            })}
          </div>

          {/* Draggable & Resizable Effects Tracks (stacked cleanly when overlapping) */}
          {(() => {
            const lanes: Array<typeof doc.effects> = [];
            for (const fx of doc.effects) {
              let placed = false;
              for (const lane of lanes) {
                const overlaps = lane.some((other) => fx.from < other.to && fx.to > other.from);
                if (!overlaps) {
                  lane.push(fx);
                  placed = true;
                  break;
                }
              }
              if (!placed) lanes.push([fx]);
            }
            if (lanes.length === 0) lanes.push([]);

            return lanes.map((lane, laneIdx) => (
              <div
                key={`fx-lane-${laneIdx}`}
                className="relative h-6 rounded-md border border-white/6 bg-rc-bg/70"
              >
                {lane.map((fx) => {
                  const def = getEffectDefinition(fx.type);
                  const live = effectPreview?.id === fx.id ? effectPreview : fx;
                  const left = (live.from / safeTotal) * 100;
                  const width = Math.max(
                    2,
                    ((live.to - live.from) / safeTotal) * 100,
                  );

                  return (
                    <div
                      key={fx.id}
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        borderColor: `${def.color}AA`,
                        backgroundColor: `${def.color}2E`,
                      }}
                      title={`${def.label}: ${live.from}f → ${live.to}f (drag to move, edges to resize)`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const originFrame = frameFromClientX(e.clientX);
                        setDrag({
                          kind: "effect-move",
                          effectId: fx.id,
                          originFrame,
                          initialFrom: fx.from,
                          initialTo: fx.to,
                        });
                      }}
                      className="absolute inset-y-0.5 flex cursor-grab items-center justify-center overflow-hidden rounded-[5px] border px-2 active:cursor-grabbing"
                    >
                      <button
                        type="button"
                        aria-label={`Resize start of ${def.label}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const originFrame = frameFromClientX(e.clientX);
                          setDrag({
                            kind: "effect-start",
                            effectId: fx.id,
                            originFrame,
                            initialFrom: fx.from,
                            initialTo: fx.to,
                          });
                        }}
                        style={{ backgroundColor: def.color }}
                        className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize opacity-75 hover:opacity-100"
                      />
                      <span className="pointer-events-none truncate font-mono text-[9px] font-semibold text-white/95">
                        {def.label}
                      </span>
                      <button
                        type="button"
                        aria-label={`Resize end of ${def.label}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const originFrame = frameFromClientX(e.clientX);
                          setDrag({
                            kind: "effect-end",
                            effectId: fx.id,
                            originFrame,
                            initialFrom: fx.from,
                            initialTo: fx.to,
                          });
                        }}
                        style={{ backgroundColor: def.color }}
                        className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize opacity-75 hover:opacity-100"
                      />
                    </div>
                  );
                })}
              </div>
            ));
          })()}

          {/* Audio (Music & SFX) Tracks with Real Waveform & Auto-Stacked Lanes */}
          {(doc.audioTracks ?? []).length > 0 && (() => {
            const audioLanes: Array<NonNullable<typeof doc.audioTracks>> = [];
            for (const track of doc.audioTracks ?? []) {
              let placed = false;
              for (const lane of audioLanes) {
                const overlaps = lane.some((other) => track.from < other.to && track.to > other.from);
                if (!overlaps) {
                  lane.push(track);
                  placed = true;
                  break;
                }
              }
              if (!placed) audioLanes.push([track]);
            }

            return audioLanes.map((lane, laneIdx) => (
              <div
                key={`aud-lane-${laneIdx}`}
                className="relative h-7 rounded-md border border-white/5 bg-rc-bg/60"
              >
                {lane.map((track) => {
                  const left = (track.from / safeTotal) * 100;
                  const width = Math.max(
                    1.5,
                    ((track.to - track.from) / safeTotal) * 100,
                  );
                  const peaks = waveforms[track.id];
                  return (
                    <div
                      key={track.id}
                      onClick={() => onSeek(track.from)}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const originFrame = frameFromClientX(e.clientX);
                        setDrag({
                          kind: "audio-move",
                          trackId: track.id,
                          originFrame,
                          initialFrom: track.from,
                          initialTo: track.to,
                        });
                      }}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${track.name} (${track.from}–${track.to}f · drag to move & snap to beats)`}
                      className={cn(
                        "absolute inset-y-0.5 flex cursor-grab items-center overflow-hidden rounded-sm border px-1.5 text-[9px] font-medium active:cursor-grabbing",
                        track.kind === "music"
                          ? "border-rc-success/50 bg-rc-success/16 text-rc-success"
                          : "border-rc-warning/50 bg-rc-warning/16 text-rc-warning",
                      )}
                    >
                      {peaks && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 flex items-center gap-px px-0.5 opacity-45"
                        >
                          {peaks.map((amp, i) => (
                            <span
                              key={i}
                              style={{ height: `${Math.round(amp * 88)}%` }}
                              className={cn(
                                "flex-1 rounded-full",
                                track.kind === "music"
                                  ? "bg-rc-success"
                                  : "bg-rc-warning",
                              )}
                            />
                          ))}
                        </div>
                      )}
                      <span className="relative z-10 truncate drop-shadow">
                        {track.kind === "music" ? "♪ " : "⚡ "}
                        {track.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            ));
          })()}

          {/* Draggable Image / B-Roll Overlays (each in its own row, with global layer #) */}
          {(doc.imageOverlays ?? []).length > 0 && (() => {
            const globalOrder = getOrderedLayers(doc).map((l) => l.key);
            return (doc.imageOverlays ?? []).map((img) => {
              const left = (img.from / safeTotal) * 100;
              const width = Math.max(
                1.5,
                ((img.to - img.from) / safeTotal) * 100,
              );
              const layerNum = globalOrder.indexOf(`img:${img.id}`) + 1;
              return (
                <div
                  key={img.id}
                  className="relative h-6 rounded-md border border-white/5 bg-rc-bg/60"
                >
                  <div
                    onClick={() => onSeek(img.from)}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const originFrame = frameFromClientX(e.clientX);
                      setDrag({
                        kind: "image-move",
                        overlayId: img.id,
                        originFrame,
                        initialFrom: img.from,
                        initialTo: img.to,
                      });
                    }}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`Layer #${layerNum || "?"}: ${img.name} (${img.from}–${img.to}f · drag to move)`}
                    className="absolute inset-y-0.5 flex cursor-grab items-center gap-1 overflow-hidden truncate rounded-sm border border-[#A78BFA]/55 bg-[#A78BFA]/20 px-1.5 text-[9px] font-medium text-[#DDD6FE] active:cursor-grabbing"
                  >
                    {layerNum > 0 && (
                      <span className="shrink-0 font-mono text-[8.5px] font-bold text-white/90">
                        #{layerNum}
                      </span>
                    )}
                    <span className="truncate">
                      {img.brollLabel ? "🎬 " : "🖼 "}
                      {img.name}
                    </span>
                  </div>
                </div>
              );
            });
          })()}

          {/* Canva-style Stacked Element Layers (with global layer #) */}
          {(doc.elements ?? []).length > 0 && (() => {
            const globalOrder = getOrderedLayers(doc).map((l) => l.key);
            return (doc.elements ?? []).map((el) => {
              const left = (el.from / safeTotal) * 100;
              const width = Math.max(
                1.5,
                ((el.to - el.from) / safeTotal) * 100,
              );
              const layerNum = globalOrder.indexOf(`el:${el.id}`) + 1;
              return (
                <div
                  key={el.id}
                  className="relative h-6 rounded-md border border-white/5 bg-rc-bg/60"
                >
                  <button
                    type="button"
                    onClick={() => onSeek(el.from)}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`Layer #${layerNum || "?"}: ${el.name} (${el.kind} · ${el.from}–${el.to}f)`}
                    className="absolute inset-y-0.5 flex items-center gap-1 overflow-hidden truncate rounded-sm border border-rc-warning/55 bg-rc-warning/18 px-1.5 text-[9px] font-medium text-[#FEF3C7] hover:bg-rc-warning/30"
                  >
                    <span className="shrink-0 font-mono text-[8.5px] font-bold text-[#FDE68A]">
                      #{layerNum || "?"}
                    </span>
                    <span className="truncate">
                      {el.kind === "video"
                        ? "▶ "
                        : el.kind === "photo"
                          ? "▣ "
                          : el.kind === "graphic"
                            ? "✦ "
                            : "◆ "}
                      {el.name}
                    </span>
                  </button>
                </div>
              );
            });
          })()}

          {/* Vertical Playhead Needle */}
          <div
            aria-hidden="true"
            style={{ left: `${playheadPct}%` }}
            className="pointer-events-none absolute bottom-0 top-0 z-20 -translate-x-1/2"
          >
            <div className="mx-auto h-2.5 w-2.5 rounded-full bg-rc-accent-start shadow-[0_0_10px_rgba(255,122,69,0.9)]" />
            <div className="mx-auto h-[calc(100%-10px)] w-0.5 bg-rc-gradient shadow-[0_0_8px_rgba(255,61,119,0.65)]" />
          </div>
        </div>
      </div>
    </div>
  );
}
