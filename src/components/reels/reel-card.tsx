"use client";

import Link from "next/link";
import { ArrowUpRight, Flame, Play } from "lucide-react";
import { Card, Tooltip } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import type { ApiClip } from "@/types/reel";
import { cn } from "@/lib/cn";

const statusBadgeStyles: Record<ApiClip["status"], string> = {
  ready: "border-rc-success/30 bg-rc-success/10 text-rc-success",
  exported: "border-rc-info/30 bg-rc-info/10 text-rc-info",
  draft: "border-white/15 bg-white/[0.06] text-rc-muted",
};

interface ReelCardProps {
  clip: ApiClip;
}

export function ReelCard({ clip }: ReelCardProps) {
  return (
    <Link href={`/editor/${clip._id}`} className="group block rounded-[20px] rc-focus-ring">
      <Card variant="interactive" padding="none" className="h-full overflow-hidden">
        {/* 9:16 Preview Stage */}
        <div className="relative flex aspect-[9/16] w-full flex-col justify-between overflow-hidden bg-gradient-to-b from-[#FF7A45]/25 via-[#1C1C26] to-[#0B0B0F] p-4">
          {clip.coverUrl || clip.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={clip.coverUrl ?? clip.thumbnailUrl ?? ""}
              alt={`Thumbnail for ${clip.title}`}
              className="absolute inset-0 h-full w-full object-cover opacity-80 transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-50" />
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0B0B0F] via-[#0B0B0F]/70 to-transparent" />

          {/* Top row */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <Tooltip content="Clip hook score">
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0B0B0F]/75 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-md">
                <Flame className="h-3 w-3 text-[#FF7A45]" aria-hidden="true" />
                {clip.viralScore}
              </span>
            </Tooltip>

            <span className="rounded-full border border-white/10 bg-[#0B0B0F]/75 px-2.5 py-1 font-mono text-[11px] tabular-nums text-rc-text backdrop-blur-md">
              {formatDuration(clip.durationSec)}
            </span>
          </div>

          {/* Center play affordance */}
          <div className="relative z-10 flex items-center justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-[#0B0B0F]/65 text-white backdrop-blur-md transition-all duration-200 group-hover:scale-110 group-hover:border-[#FF7A45]/60 group-hover:bg-rc-gradient group-hover:shadow-[var(--shadow-rc-glow)]">
              <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
            </span>
          </div>

          {/* Bottom caption preset info */}
          <div className="relative z-10 space-y-2">
            <div className="rounded-[12px] border border-white/10 bg-[#0B0B0F]/70 p-2.5 text-center backdrop-blur-md">
              <p className="line-clamp-2 font-heading text-xs font-semibold leading-snug text-white">
                {clip.whyThisMoment || clip.title}
              </p>
            </div>
            <div className="flex items-center justify-between text-[11px] text-rc-muted">
              <span className="capitalize">
                {clip.editDoc?.subtitleStyle?.preset?.replace("-", " ") ?? "gradient"} captions
              </span>
              <span>9:16</span>
            </div>
          </div>
        </div>

        {/* Metadata footer */}
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-heading text-[15px] font-semibold leading-snug text-rc-text transition-colors group-hover:text-white">
              {clip.title}
            </h3>
            <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-rc-muted transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#FF7A45]" aria-hidden="true" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize",
                statusBadgeStyles[clip.status]
              )}
            >
              {clip.status}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-rc-muted">
              {formatDuration(clip.startSec)} – {formatDuration(clip.endSec)}
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
