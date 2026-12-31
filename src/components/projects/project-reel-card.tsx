"use client";

import Link from "next/link";
import { Clock, Eye, Flame, Pencil, Play, Sparkles, Trash2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import type { ApiClip } from "@/types/reel";
import { cn } from "@/lib/cn";

const statusStyles: Record<ApiClip["status"], string> = {
  ready: "border-rc-success/30 bg-rc-success/10 text-rc-success",
  exported: "border-rc-info/30 bg-rc-info/10 text-rc-info",
  draft: "border-white/15 bg-white/6 text-rc-muted",
};

interface ProjectReelCardProps {
  clip: ApiClip;
  onPreview: (clip: ApiClip) => void;
  onDelete: (clip: ApiClip) => void;
}

export function ProjectReelCard({ clip, onPreview, onDelete }: ProjectReelCardProps) {
  return (
    <Card
      padding="none"
      className="group flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-white/15 hover:shadow-rc-md"
    >
      {/* 9:16 Thumbnail Stage */}
      <button
        type="button"
        onClick={() => onPreview(clip)}
        aria-label={`Preview ${clip.title}`}
        className="relative aspect-9/16 w-full overflow-hidden bg-linear-to-b from-rc-accent-start/25 via-rc-raised to-rc-bg text-left rc-focus-ring"
      >
        {clip.coverUrl || clip.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={clip.coverUrl ?? clip.thumbnailUrl ?? ""}
            alt={`Thumbnail for ${clip.title}`}
            className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-50" />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-rc-bg via-rc-bg/30 to-rc-bg/40"
        />

        {/* Top badges */}
        <div className="absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-rc-bg/80 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-md">
              <Flame className="h-3 w-3 text-rc-accent-start" aria-hidden="true" />
              {clip.hookAnalysis ? `${clip.hookAnalysis.totalScore}/100 Hook` : clip.viralScore}
            </span>
          </div>
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] backdrop-blur-md",
              statusStyles[clip.status]
            )}
          >
            {clip.status}
          </span>
        </div>

        {/* Center play icon */}
        <span className="absolute left-1/2 top-1/2 z-10 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-rc-bg/65 text-white backdrop-blur-md transition-all duration-200 group-hover:scale-110 group-hover:border-rc-accent-start/60 group-hover:bg-rc-gradient group-hover:shadow-rc-glow">
          <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
        </span>

        {/* Bottom duration + range */}
        <div className="absolute inset-x-3 bottom-3 z-10 flex items-center justify-between font-mono text-[11px] tabular-nums text-white/90">
          <span className="inline-flex items-center gap-1 rounded-full bg-rc-bg/75 px-2 py-0.5 backdrop-blur-md">
            <Clock className="h-3 w-3 text-[#FF8866]" aria-hidden="true" />
            {formatDuration(clip.durationSec)}
          </span>
          <span className="rounded-full bg-rc-bg/75 px-2 py-0.5 text-rc-muted backdrop-blur-md">
            {formatDuration(clip.startSec)} – {formatDuration(clip.endSec)}
          </span>
        </div>
      </button>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-4">
        <div className="space-y-2">
          <h3 className="font-heading text-base font-semibold leading-snug text-rc-text">
            {clip.title}
          </h3>
          {clip.whyThisMoment && (
            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-rc-muted">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rc-accent-start" aria-hidden="true" />
              <span>
                <span className="font-medium text-rc-text/90">Why this moment: </span>
                {clip.whyThisMoment}
              </span>
            </p>
          )}
        </div>

        {/* Actions: Preview, Edit, Delete */}
        <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 border-t border-rc-border pt-3">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => onPreview(clip)}
            className="px-2.5"
          >
            Preview
          </Button>
          <Link href={`/editor/${clip._id}`} className="block rounded-rc-md rc-focus-ring">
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
            aria-label={`Delete ${clip.title}`}
            onClick={() => onDelete(clip)}
            className="w-9 px-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
