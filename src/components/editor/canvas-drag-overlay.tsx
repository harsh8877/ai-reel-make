"use client";

import * as React from "react";
import { Move } from "lucide-react";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { clamp } from "@/lib/format";

interface CanvasDragOverlayProps {
  active: boolean;
}

type ActiveDrag =
  | { kind: "subtitle"; startY: number; initialPosY: number }
  | {
      kind: "image-move";
      id: string;
      startX: number;
      startY: number;
      initX: number;
      initY: number;
    }
  | {
      kind: "image-scale";
      id: string;
      startX: number;
      initScale: number;
    }
  | {
      kind: "brand-move";
      startX: number;
      startY: number;
      initX: number;
      initY: number;
    };

/**
 * Interactive 9:16 canvas drag & resize layer with magnetic snap-to-center guides.
 * Controls Subtitle positionY, active B-Roll/Image overlays (move + resize), and Brand Kit watermark.
 */
export function CanvasDragOverlay({ active }: CanvasDragOverlayProps) {
  const doc = useEditDocStore((s) => s.doc);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const updateSubtitleStyle = useEditDocStore((s) => s.updateSubtitleStyle);
  const updateImageOverlay = useEditDocStore((s) => s.updateImageOverlay);
  const mutateDoc = useEditDocStore((s) => s.mutateDoc);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const [drag, setDrag] = React.useState<ActiveDrag | null>(null);
  const [snapX, setSnapX] = React.useState(false);
  const [snapY, setSnapY] = React.useState(false);

  React.useEffect(() => {
    if (!drag || !active) return;

    const handleMove = (e: PointerEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;

      if (drag.kind === "subtitle") {
        const deltaPct = ((e.clientY - drag.startY) / rect.height) * 100;
        let nextY = clamp(drag.initialPosY + deltaPct, 20, 78);
        if (Math.abs(nextY - 50) < 2.2) {
          nextY = 50;
          setSnapY(true);
        } else {
          setSnapY(false);
        }
        updateSubtitleStyle({ positionY: Math.round(nextY) });
      } else if (drag.kind === "image-move") {
        let nextX = clamp(drag.initX + (e.clientX - drag.startX) / rect.width, 0.08, 0.92);
        let nextY = clamp(drag.initY + (e.clientY - drag.startY) / rect.height, 0.08, 0.92);
        const sX = Math.abs(nextX - 0.5) < 0.025;
        const sY = Math.abs(nextY - 0.5) < 0.025;
        if (sX) nextX = 0.5;
        if (sY) nextY = 0.5;
        setSnapX(sX);
        setSnapY(sY);
        updateImageOverlay(drag.id, {
          x: Number(nextX.toFixed(3)),
          y: Number(nextY.toFixed(3)),
        });
      } else if (drag.kind === "image-scale") {
        const delta = (e.clientX - drag.startX) / rect.width;
        const nextScale = clamp(drag.initScale + delta * 1.6, 0.14, 1.15);
        updateImageOverlay(drag.id, { scale: Number(nextScale.toFixed(3)) });
      } else if (drag.kind === "brand-move") {
        let nextX = clamp(drag.initX + (e.clientX - drag.startX) / rect.width, 0.08, 0.92);
        let nextY = clamp(drag.initY + (e.clientY - drag.startY) / rect.height, 0.06, 0.94);
        const sX = Math.abs(nextX - 0.5) < 0.025;
        const sY = Math.abs(nextY - 0.5) < 0.025;
        if (sX) nextX = 0.5;
        if (sY) nextY = 0.5;
        setSnapX(sX);
        setSnapY(sY);
        mutateDoc((draft) => ({
          ...draft,
          brandOverlay: draft.brandOverlay
            ? {
                ...draft.brandOverlay,
                x: Number(nextX.toFixed(3)),
                y: Number(nextY.toFixed(3)),
              }
            : draft.brandOverlay,
        }));
      }
    };

    const handleUp = () => {
      setDrag(null);
      setSnapX(false);
      setSnapY(false);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [drag, active, updateSubtitleStyle, updateImageOverlay, mutateDoc]);

  if (!active || !doc) return null;

  const visibleImages = (doc.imageOverlays ?? []).filter(
    (img) => currentFrame >= img.from && currentFrame <= img.to
  );

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-30 select-none overflow-hidden"
    >
      {/* Magnetic Snap-to-Center Guides */}
      {snapX && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-rc-accent-start shadow-[0_0_8px_rgba(255,122,69,0.9)]"
        />
      )}
      {snapY && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-rc-accent-start shadow-[0_0_8px_rgba(255,122,69,0.9)]"
        />
      )}

      {/* Draggable Subtitle Box */}
      <button
        type="button"
        title="Drag up/down to reposition subtitles"
        onPointerDown={(e) => {
          e.stopPropagation();
          setDrag({
            kind: "subtitle",
            startY: e.clientY,
            initialPosY: doc.subtitleStyle.positionY,
          });
        }}
        style={{ top: `${doc.subtitleStyle.positionY}%` }}
        className="absolute left-4 right-4 -translate-y-1/2 cursor-ns-resize rounded-xl border-2 border-dashed border-rc-accent-start/85 bg-rc-accent-start/12 py-3 text-center backdrop-blur-[1px]"
      >
        <span className="inline-flex items-center gap-1 rounded-full bg-rc-bg/85 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FF9566]">
          <Move className="h-3 w-3" aria-hidden="true" />
          Subtitles · Y {doc.subtitleStyle.positionY}%
        </span>
      </button>

      {/* Draggable & Resizable Image / B-Roll Overlays */}
      {visibleImages.map((img) => (
        <div
          key={img.id}
          onPointerDown={(e) => {
            e.stopPropagation();
            setDrag({
              kind: "image-move",
              id: img.id,
              startX: e.clientX,
              startY: e.clientY,
              initX: img.x,
              initY: img.y,
            });
          }}
          style={{
            left: `${img.x * 100}%`,
            top: `${img.y * 100}%`,
            width: `${clamp(img.scale * 100, 18, 92)}%`,
          }}
          className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 cursor-move rounded-xl border-2 border-dashed border-[#A78BFA]/90 bg-[#A78BFA]/12"
        >
          <span className="pointer-events-none absolute left-1.5 top-1.5 max-w-[85%] truncate rounded bg-rc-bg/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#DDD6FE]">
            {img.name}
          </span>
          {/* Corner Resize Handle */}
          <button
            type="button"
            aria-label={`Resize ${img.name}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              setDrag({
                kind: "image-scale",
                id: img.id,
                startX: e.clientX,
                initScale: img.scale,
              });
            }}
            className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-[#A78BFA] shadow"
          />
        </div>
      ))}

      {/* Draggable Brand Kit Watermark Logo */}
      {doc.brandOverlay?.logoUrl && (
        <button
          type="button"
          title="Drag Brand Kit watermark"
          onPointerDown={(e) => {
            e.stopPropagation();
            setDrag({
              kind: "brand-move",
              startX: e.clientX,
              startY: e.clientY,
              initX: doc.brandOverlay?.x ?? 0.86,
              initY: doc.brandOverlay?.y ?? 0.08,
            });
          }}
          style={{
            left: `${doc.brandOverlay.x * 100}%`,
            top: `${doc.brandOverlay.y * 100}%`,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 cursor-move rounded-lg border-2 border-dashed border-rc-success bg-rc-success/15 px-2 py-1 font-mono text-[9px] font-bold text-rc-success"
        >
          LOGO
        </button>
      )}
    </div>
  );
}
