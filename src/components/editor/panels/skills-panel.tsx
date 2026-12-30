"use client";

import * as React from "react";
import { RotateCcw, Search, Sparkles } from "lucide-react";
import { Button, toast } from "@/components/ui";
import { SkillCard } from "@/components/skills/skill-card";
import {
  SKILL_CATEGORIES,
  SKILLS_REGISTRY,
  type SkillCategory,
} from "@/lib/skills-registry";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { cn } from "@/lib/cn";

interface SkillsPanelProps {
  thumbnailUrl?: string | null;
}

export function SkillsPanel({ thumbnailUrl }: SkillsPanelProps) {
  const doc = useEditDocStore((s) => s.doc);
  const applySkill = useEditDocStore((s) => s.applySkill);
  const clearSkill = useEditDocStore((s) => s.clearSkill);

  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<SkillCategory>("All");

  if (!doc) return null;

  const activeSkillId = doc.skillOverlay ?? null;
  const activeSkill = SKILLS_REGISTRY.find((s) => s.id === activeSkillId) ?? null;

  const filtered = SKILLS_REGISTRY.filter((skill) => {
    if (category !== "All" && skill.category !== category) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      skill.label.toLowerCase().includes(q) ||
      skill.description.toLowerCase().includes(q) ||
      skill.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="flex items-center gap-1.5 font-heading text-sm font-semibold text-rc-text">
            <Sparkles className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
            1-Click Skills
          </h3>
          <p className="text-[11px] leading-relaxed text-rc-muted">
            Instant artwork overlay, colour grade &amp; effects — rendered identically in export.
          </p>
        </div>

        {activeSkill && (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw className="h-3 w-3" aria-hidden="true" />}
            onClick={() => {
              clearSkill();
              toast.success("Skill removed", "Press Ctrl+Z to restore.");
            }}
            className="h-7 shrink-0 px-2 text-[11px]"
          >
            Clear
          </Button>
        )}
      </div>

      {/* Active skill summary */}
      {activeSkill && (
        <div className="rounded-rc-md border border-rc-accent-start/35 bg-rc-accent-start/10 px-3 py-2 text-[11px]">
          <span className="font-semibold text-white">{activeSkill.label}</span>
          <span className="text-rc-muted"> — {activeSkill.description}</span>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-rc-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search skills…"
          aria-label="Search editing skills"
          className="h-9 w-full rounded-full border border-rc-border bg-rc-bg/80 pl-8 pr-3 text-xs text-rc-text placeholder:text-rc-muted/65 rc-focus-ring"
        />
      </div>

      {/* Category pills */}
      <div className="flex flex-wrap gap-1.5">
        {SKILL_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={cn(
              "rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors rc-focus-ring",
              cat === category
                ? "border-transparent bg-rc-gradient text-white"
                : "border-rc-border bg-rc-bg/60 text-rc-muted hover:border-white/20 hover:text-rc-text"
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 2-column vertical live cards */}
      <div className="grid grid-cols-2 gap-2.5">
        {filtered.map((skill) => {
          const isActive = skill.id === activeSkillId;
          return (
            <SkillCard
              key={skill.id}
              skill={skill}
              size="sm"
              selected={isActive}
              badgeText="Apply"
              previewSrc={thumbnailUrl}
              onClick={() => {
                if (isActive) {
                  clearSkill();
                  toast.success(`Removed ${skill.label}`, "Press Ctrl+Z to restore.");
                } else {
                  applySkill({
                    id: skill.id,
                    colourPreset: skill.colourPreset,
                    effects: skill.effects,
                  });
                  toast.success(
                    `Applied ${skill.label}`,
                    "Press Ctrl+Z anytime to undo."
                  );
                }
              }}
            />
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="py-6 text-center text-xs text-rc-muted">
          No matching skills found.
        </p>
      )}
    </div>
  );
}
