"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { SkillCard } from "@/components/skills/skill-card";
import { FEATURED_SKILLS } from "@/lib/skills-registry";

export function SkillsShowcase() {
  const [selectedId, setSelectedId] = React.useState(FEATURED_SKILLS[2]?.id ?? FEATURED_SKILLS[0]!.id);
  const selected =
    FEATURED_SKILLS.find((s) => s.id === selectedId) ?? FEATURED_SKILLS[0]!;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURED_SKILLS.map((skill) => (
          <SkillCard
            key={skill.id}
            skill={skill}
            selected={skill.id === selectedId}
            onClick={() => setSelectedId(skill.id)}
          />
        ))}
      </div>

      {/* Selected recipe bar + Gallery link */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-rc-border bg-rc-surface px-4 py-2 text-xs text-rc-muted">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-rc-accent-start" aria-hidden="true" />
          <span className="font-semibold text-rc-text">{selected.label}:</span>
          <span className="line-clamp-1">{selected.description}</span>
        </div>

        <Link
          href="/skills"
          className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-[#FF8866] transition-colors hover:text-white rc-focus-ring rounded-full py-1"
        >
          <span>Browse the Skills gallery</span>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-rc-accent-start/35 bg-rc-accent-start/12">
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </Link>
      </div>
    </div>
  );
}
