"use client";

import * as React from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Button } from "@/components/ui";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { clamp } from "@/lib/format";
import { cn } from "@/lib/cn";

interface EditorTimelineProps {
  onSeek: (frame: number) => void;
  onTogglePlay: () => void;
}

function formatTimecode(frame: number, fps: number): string {
  const safeFrame = Math.max(0, Math.floor(frame));
  const totalSec = Math.floor(safeFrame / fps);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const remFrames = safeFrame % fps;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}:${String(remFrames).padStart(2, "0")}`;
}

export function EditorTimeline({ onSeek, onTogglePlay }: EditorTimelineProps) {
  const doc = useEditDocStore((s) => s.doc);
  const totalFrames = useEditDocStore((s) => s.totalFrames);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const isPlaying = useEditDocStore((s) => s.isPlaying);
  const setTrim = useEditDocStore((s) => s.setTrim);

  const trackRef = React.useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = React.useState<"playhead" | "trim-start" | "trim-end" | null>(null);

  const fps = doc?.fps ?? 30;
  const safeTotal = Math.max(1, totalFrames);

  const frameFromClientX = React.useCallback(
    (clientX: number): number => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return 0;
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      return Math.round(ratio * (safeTotal - 1));
    },
    [safeTotal]
  );

  React.useEffect(() => {
    if (!dragging || !doc) return;

    const handleMove = (e: PointerEvent) => {
      const targetFrame = frameFromClientX(e.clientX);
      if (dragging === "playhead") {
        onSeek(targetFrame);
      } else if (dragging === "trim-start") {
        setTrim(targetFrame, doc.trim.to);
      } else if (dragging === "trim-end") {
        setTrim(doc.trim.from, targetFrame);
      }
    };

    const handleUp = () => setDragging(null);

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [dragging, doc, frameFromClientX, onSeek, setTrim]);

  if (!doc) return null;

  const playheadPct = (currentFrame / safeTotal) * 100;
  const trimStartPct = (doc.trim.from / safeTotal) * 100;
  const trimEndPct = (doc.trim.to / safeTotal) * 100;

  // Build clean ruler ticks (~6 to 10 major ticks across timeline width)
  const totalSeconds = Math.ceil(safeTotal / fps);
  const stepSeconds = Math.max(1, Math.ceil(totalSeconds / 8));
  const majorTicks: number[] = [];
  for (let s = 0; s <= totalSeconds; s += stepSeconds) {
    majorTicks.push(s * fps);
  }

  return (
    <div className="flex shrink-0 flex-col border-t border-rc-border bg-[#0F0F15] select-none">
      {/* Transport controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rc-border px-3 py-2 sm:px-4">
        <div className="flex items-center gap-1.5">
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
            <span className="font-semibold text-rc-text">{formatTimecode(currentFrame, fps)}</span>
            <span className="hidden text-rc-muted sm:inline">
              Frame {currentFrame} / {safeTotal} ({fps} fps)
            </span>
          </div>
        </div>

        <div className="hidden items-center gap-3 font-mono text-[11px] tabular-nums text-rc-muted md:flex">
          <span>Trim: {doc.trim.from}f → {doc.trim.to}f</span>
          <span className="text-rc-border">|</span>
          <span>{doc.effects.length} fx</span>
          <span>{doc.words.length} words</span>
        </div>
      </div>

      {/* Ruler + Multi-track lane */}
      <div className="overflow-x-auto px-3 py-2.5 sm:px-4">
        <div
          ref={trackRef}
          className="relative min-w-[320px] space-y-1.5"
        >
          {/* Time ruler (clickable/draggable to scrub playhead) */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Timeline playhead"
            aria-valuemin={0}
            aria-valuemax={safeTotal - 1}
            aria-valuenow={currentFrame}
            onPointerDown={(e) => {
              setDragging("playhead");
              onSeek(frameFromClientX(e.clientX));
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") onSeek(Math.min(safeTotal - 1, currentFrame + 1));
              if (e.key === "ArrowLeft") onSeek(Math.max(0, currentFrame - 1));
            }}
            className="relative h-6 cursor-ew-resize rounded-t-[6px] border-b border-white/10 bg-rc-surface/60 rc-focus-ring"
          >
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
          </div>

          {/* Trim Track */}
          <div className="relative h-7 rounded-[8px] border border-white/[0.06] bg-rc-bg/80">
            <div
              style={{
                left: `${trimStartPct}%`,
                width: `${Math.max(1, trimEndPct - trimStartPct)}%`,
              }}
              className="absolute inset-y-0 rounded-[8px] border border-[#FF7A45]/60 bg-[#FF7A45]/15"
            >
              {/* Trim start handle */}
              <button
                type="button"
                aria-label="Drag trim start"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragging("trim-start");
                }}
                className="absolute -left-1 inset-y-0 w-2.5 cursor-ew-resize rounded-l-[6px] bg-[#FF7A45] transition-transform hover:scale-x-125"
              />
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-medium uppercase tracking-wider text-white/85">
                Video Trim
              </span>
              {/* Trim end handle */}
              <button
                type="button"
                aria-label="Drag trim end"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragging("trim-end");
                }}
                className="absolute -right-1 inset-y-0 w-2.5 cursor-ew-resize rounded-r-[6px] bg-[#FF3D77] transition-transform hover:scale-x-125"
              />
            </div>
          </div>

          {/* Words / Subtitles Track */}
          <div className="relative h-6 rounded-[6px] border border-white/[0.05] bg-rc-bg/60">
            {doc.words.map((word, idx) => {
              const left = (word.from / safeTotal) * 100;
              const width = Math.max(0.8, ((word.to - word.from) / safeTotal) * 100);
              const isCurrent = currentFrame >= word.from && currentFrame <= word.to;
              return (
                <button
                  key={`${idx}-${word.from}`}
                  type="button"
                  onClick={() => onSeek(word.from)}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${word.text} (${word.from}–${word.to}f)`}
                  className={cn(
                    "absolute inset-y-0.5 overflow-hidden truncate rounded-[4px] border px-1 text-[9px] font-medium transition-colors",
                    isCurrent
                      ? "border-white/50 bg-rc-gradient text-white"
                      : "border-white/10 bg-white/[0.09] text-rc-text/80 hover:bg-white/[0.16]"
                  )}
                >
                  {word.text}
                </button>
              );
            })}
          </div>

          {/* Effects Track */}
          <div className="relative h-5 rounded-[6px] border border-white/[0.05] bg-rc-bg/60">
            {doc.effects.map((fx) => {
              const left = (fx.from / safeTotal) * 100;
              const width = Math.max(1.2, ((fx.to - fx.from) / safeTotal) * 100);
              return (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => onSeek(fx.from)}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${fx.type} (${fx.from}–${fx.to}f)`}
                  className="absolute inset-y-0.5 overflow-hidden truncate rounded-[4px] border border-[#FF3D77]/45 bg-[#FF3D77]/20 px-1.5 text-[9px] font-mono text-[#FF9EC0] hover:bg-[#FF3D77]/35"
                >
                  {fx.type}
                </button>
              );
            })}
          </div>

          {/* Vertical Playhead Needle */}
          <div
            aria-hidden="true"
            style={{ left: `${playheadPct}%` }}
            className="pointer-events-none absolute bottom-0 top-0 z-20 -translate-x-1/2"
          >
            <div className="mx-auto h-2.5 w-2.5 rounded-full bg-[#FF7A45] shadow-[0_0_10px_rgba(255,122,69,0.9)]" />
            <div className="mx-auto h-[calc(100%-10px)] w-[2px] bg-rc-gradient shadow-[0_0_8px_rgba(255,61,119,0.65)]" />
          </div>
        </div>
      </div>
    </div>
  );
}
