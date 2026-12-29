"use client";

import Link from "next/link";
import { Clock, Eye, Flame, Pencil, Play, Sparkles, Trash2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import type { ReelClip } from "@/types/reel";
import { cn } from "@/lib/cn";

const statusStyles: Record<ReelClip["status"], string> = {
  ready: "border-rc-success/30 bg-rc-success/10 text-rc-success",
  processing: "border-[#FF7A45]/30 bg-[#FF7A45]/10 text-[#FF8866]",
  exported: "border-rc-info/30 bg-rc-info/10 text-rc-info",
  draft: "border-white/15 bg-white/[0.06] text-rc-muted",
};

interface ProjectReelCardProps {
  reel: ReelClip;
  onPreview: (reel: ReelClip) => void;
  onDelete: (reel: ReelClip) => void;
}

export function ProjectReelCard({ reel, onPreview, onDelete }: ProjectReelCardProps) {
  return (
    <Card
      padding="none"
      className="group flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-white/15 hover:shadow-[var(--shadow-rc-md)]"
    >
      {/* 9:16 Thumbnail Stage */}
      <button
        type="button"
        onClick={() => onPreview(reel)}
        aria-label={`Preview ${reel.title}`}
        className={cn(
          "relative aspect-[9/16] w-full overflow-hidden bg-gradient-to-b text-left rc-focus-ring",
          reel.accentGradient
        )}
      >
        {reel.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={reel.thumbnailUrl}
            alt={`Thumbnail for ${reel.title}`}
            className="absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-50" />
        )}

        {/* Scrim for crisp contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0B0F] via-[#0B0B0F]/35 to-[#0B0B0F]/40"
        />

        {/* Top badges */}
        <div className="absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0B0B0F]/80 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-md">
            <Flame className="h-3 w-3 text-[#FF7A45]" aria-hidden="true" />
            {reel.viralScore}
          </span>
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] backdrop-blur-md",
              statusStyles[reel.status]
            )}
          >
            {reel.status}
          </span>
        </div>

        {/* Center play icon */}
        <span className="absolute left-1/2 top-1/2 z-10 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#0B0B0F]/65 text-white backdrop-blur-md transition-all duration-200 group-hover:scale-110 group-hover:border-[#FF7A45]/60 group-hover:bg-rc-gradient group-hover:shadow-[var(--shadow-rc-glow)]">
          <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
        </span>

        {/* Bottom hook preview + duration */}
        <div className="absolute inset-x-3 bottom-3 z-10 space-y-2">
          <p className="line-clamp-2 rounded-[10px] border border-white/12 bg-[#0B0B0F]/75 px-3 py-2 text-center font-heading text-xs font-semibold leading-snug text-white backdrop-blur-md">
            “{reel.hookQuote}”
          </p>
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-white/90">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0B0B0F]/75 px-2 py-0.5 backdrop-blur-md">
              <Clock className="h-3 w-3 text-[#FF8866]" aria-hidden="true" />
              {formatDuration(reel.durationSec)}
            </span>
            <span className="rounded-full bg-[#0B0B0F]/75 px-2 py-0.5 text-rc-muted backdrop-blur-md">
              {formatDuration(reel.startSec)} – {formatDuration(reel.endSec)}
            </span>
          </div>
        </div>
      </button>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-4">
        <div className="space-y-2">
          <h3 className="font-heading text-[16px] font-semibold leading-snug text-rc-text">
            {reel.title}
          </h3>
          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-rc-muted">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF7A45]" aria-hidden="true" />
            <span>
              <span className="font-medium text-rc-text/90">Why this moment: </span>
              {reel.whyThisMoment}
            </span>
          </p>
        </div>

        {/* Actions: Preview, Edit, Delete */}
        <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 border-t border-rc-border pt-3">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => onPreview(reel)}
            className="px-2.5"
          >
            Preview
          </Button>
          <Link href={`/editor/${reel.id}`} className="block rounded-[12px] rc-focus-ring">
            <Button
              size="sm"
              variant="primary"
              fullWidth
              leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
              className="px-2.5"
            >
              Edit
            </Button>
          </Link>
          <Button
            size="sm"
            variant="danger"
            aria-label={`Delete ${reel.title}`}
            onClick={() => onDelete(reel)}
            className="w-9 px-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
