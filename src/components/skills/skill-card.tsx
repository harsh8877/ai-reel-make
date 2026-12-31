"use client";

import * as React from "react";
import { Check, Sparkles } from "lucide-react";
import { SkillArtwork, getSkillImageFilter } from "./skill-artwork";
import { cn } from "@/lib/cn";
import type { SkillDefinition } from "@/lib/skills-registry";

const PORTRAIT_SRC = "/images/skills-demo-portrait.jpg";

interface SkillCardProps {
  skill: SkillDefinition;
  selected?: boolean;
  onClick?: () => void;
  size?: "sm" | "md" | "lg";
  badgeText?: string;
  /** Optional custom preview image URL (e.g. clip thumbnail inside the editor). */
  previewSrc?: string | null;
  className?: string;
}

export function SkillCard({
  skill,
  selected = false,
  onClick,
  size = "md",
  badgeText,
  previewSrc,
  className,
}: SkillCardProps) {
  const [hovered, setHovered] = React.useState(false);
  const [frame, setFrame] = React.useState(0);

  // Subtle live motion preview while hovered or selected (respects reduced motion via matchMedia)
  React.useEffect(() => {
    if (!hovered && !selected) {
      setFrame(0);
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsedSec = (now - start) / 1000;
      setFrame(Math.floor(elapsedSec * 30));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hovered, selected]);

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={cn(
        "group relative flex w-full flex-col overflow-hidden rounded-rc-lg border bg-rc-surface text-left transition-all duration-200 rc-focus-ring",
        selected
          ? "border-rc-accent-start/90 shadow-[0_0_0_1px_rgba(255,122,69,0.55),0_18px_46px_rgba(255,61,119,0.22)]"
          : "border-rc-border hover:-translate-y-1 hover:border-white/22 hover:bg-rc-raised hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)]",
        className
      )}
    >
      {/* Vertical 9:16 live preview stage */}
      <div className="relative aspect-9/16 w-full overflow-hidden bg-rc-bg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={previewSrc || PORTRAIT_SRC}
          alt={`${skill.label} editing skill preview`}
          style={{ filter: getSkillImageFilter(skill.id) }}
          className={cn(
            "h-full w-full object-cover object-[50%_30%] transition-transform duration-500 ease-out",
            skill.id === "punch-breathe"
              ? "group-hover:scale-110"
              : "group-hover:scale-[1.04]"
          )}
        />
        <SkillArtwork skillId={skill.id} frame={frame} />

        {/* Subtle luxury glass corner badge */}
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1.5">
          {selected ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rc-gradient px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-rc-glow">
              <Check className="h-3 w-3" aria-hidden="true" />
              Active
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white/90 backdrop-blur-md transition-opacity duration-200",
                size === "sm" ? "opacity-90" : "opacity-0 group-hover:opacity-100"
              )}
            >
              <Sparkles className="h-2.5 w-2.5 text-rc-accent-start" aria-hidden="true" />
              {badgeText ?? "Live look"}
            </span>
          )}
        </div>

        {/* Bottom scrim for smooth visual transition into label footer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-black/55 to-transparent"
        />
      </div>

      {/* Footer label bar */}
      <div
        className={cn(
          "flex items-center justify-between gap-2 transition-colors",
          size === "sm" ? "px-3 py-2.5" : "px-4 py-3.5",
          selected ? "bg-rc-accent-start/12" : "bg-rc-surface group-hover:bg-rc-raised"
        )}
      >
        <span
          className={cn(
            "truncate font-heading font-semibold text-rc-text",
            size === "lg" ? "text-base" : size === "sm" ? "text-xs" : "text-sm"
          )}
        >
          {skill.label}
        </span>
        {size !== "sm" && (
          <span className="shrink-0 rounded-full border border-white/10 bg-rc-bg/70 px-2 py-0.5 text-[10px] font-medium text-rc-muted">
            {skill.category}
          </span>
        )}
      </div>
    </button>
  );
}
