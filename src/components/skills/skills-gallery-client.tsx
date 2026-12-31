"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, Search, Sparkles } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { Button, Card, Modal, toast } from "@/components/ui";
import { SkillCard } from "@/components/skills/skill-card";
import {
  SKILL_CATEGORIES,
  SKILLS_REGISTRY,
  type SkillCategory,
  type SkillDefinition,
} from "@/lib/skills-registry";
import { COLOUR_PRESETS_MAP } from "@/lib/colour-registry";
import { getSharedCustomSkill, type ApiCustomSkill } from "@/lib/api";
import { cn } from "@/lib/cn";

export function SkillsGalleryClient() {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<SkillCategory>("All");
  const [activeSkill, setActiveSkill] = React.useState<SkillDefinition | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [sharedSkill, setSharedSkill] = React.useState<ApiCustomSkill | null>(null);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const token = new URLSearchParams(window.location.search).get("share");
    if (!token) return;
    getSharedCustomSkill(token)
      .then(setSharedSkill)
      .catch((err) => {
        toast.error(
          "Shared skill unavailable",
          err instanceof Error ? err.message : undefined
        );
      });
  }, []);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return SKILLS_REGISTRY.filter((skill) => {
      if (category !== "All" && skill.category !== category) return false;
      if (!q) return true;
      return (
        skill.label.toLowerCase().includes(q) ||
        skill.description.toLowerCase().includes(q) ||
        skill.category.toLowerCase().includes(q) ||
        skill.effects.some((e) => e.toLowerCase().includes(q))
      );
    });
  }, [query, category]);

  const handleCopyCommand = async (skill: SkillDefinition) => {
    try {
      await navigator.clipboard.writeText(skill.chatCommand);
      setCopiedId(skill.id);
      toast.success("Copied chat command", "Paste it into the AI Editor chat panel.");
      setTimeout(() => setCopiedId((prev) => (prev === skill.id ? null : prev)), 2000);
    } catch {
      toast.error("Copy failed", "Select the command text manually.");
    }
  };

  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        {/* Heading */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-rc-accent-start/30 bg-rc-accent-start/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FF8866]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Editing Skills
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-[-0.03em] text-rc-text sm:text-5xl">
            Browse the{" "}
            <span className="font-serif text-[1.14em] font-normal italic text-rc-gradient">
              Skills gallery.
            </span>
          </h1>
          <p className="max-w-2xl text-sm text-rc-muted sm:text-[15px]">
            Every skill pairs real ReelCraft effects, colour grades, and a ready-to-use AI chat command. Click any card to preview and copy its recipe.
          </p>
        </div>

        {/* Shared Custom Skill Banner (from ?share=<token>) */}
        {sharedSkill && (
          <Card className="flex flex-col gap-3 border-rc-accent-start/40 bg-rc-accent-start/8 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FF9566]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Shared Custom Skill
              </p>
              <h2 className="font-heading text-lg font-semibold text-rc-text">
                {sharedSkill.name}{" "}
                <span className="text-xs font-normal text-rc-muted">
                  ({sharedSkill.category})
                </span>
              </h2>
              <p className="text-xs text-rc-muted">
                {sharedSkill.description ||
                  `${sharedSkill.subtitleStyle?.preset} · ${sharedSkill.colour?.preset} · ${sharedSkill.effects?.length ?? 0} effects`}
              </p>
            </div>
            <Link href="/projects">
              <Button size="sm" variant="primary">
                Open a Project to Use
              </Button>
            </Link>
          </Card>
        )}

        {/* Search bar + Count + Categories */}
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-rc-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name"
                aria-label="Search skills by name"
                className="h-11 w-full rounded-full border border-rc-border bg-rc-surface pl-11 pr-4 text-sm text-rc-text placeholder:text-rc-muted/70 rc-focus-ring"
              />
            </div>

            <span className="font-mono text-xs tabular-nums text-rc-muted">
              {filtered.length} {filtered.length === 1 ? "preview" : "previews"}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {SKILL_CATEGORIES.map((cat) => {
              const active = cat === category;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors rc-focus-ring",
                    active
                      ? "border-transparent bg-rc-gradient text-white shadow-rc-glow"
                      : "border-rc-border bg-rc-surface text-rc-muted hover:border-white/20 hover:text-rc-text"
                  )}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4-column responsive vertical gallery */}
        {filtered.length === 0 ? (
          <Card padding="lg" className="space-y-3 text-center">
            <p className="font-heading text-lg font-semibold text-rc-text">
              No matching skills found
            </p>
            <p className="text-xs text-rc-muted">
              Try clearing your search or selecting the &ldquo;All&rdquo; category.
            </p>
            <div className="pt-1">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setCategory("All");
                }}
              >
                Reset filters
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((skill) => (
              <SkillCard
                key={skill.id}
                skill={skill}
                selected={activeSkill?.id === skill.id}
                onClick={() => setActiveSkill(skill)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Skill detail & recipe modal */}
      <Modal
        open={activeSkill !== null}
        onClose={() => setActiveSkill(null)}
        size="lg"
        title={activeSkill?.label}
        description={activeSkill?.description}
      >
        {activeSkill && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <SkillCard skill={activeSkill} size="lg" className="pointer-events-none" />
            </div>

            <div className="flex flex-col justify-between gap-5 sm:col-span-7">
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-rc-muted">
                    Mapped Editor Effects
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {activeSkill.effects.map((fx) => (
                      <span
                        key={fx}
                        className="rounded-full border border-rc-border bg-rc-raised px-3 py-1 font-mono text-xs text-rc-text"
                      >
                        {fx}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-rc-muted">
                    Paired Colour Grade
                  </span>
                  <div className="inline-flex items-center gap-2 rounded-full border border-rc-border bg-rc-raised px-3 py-1.5 text-xs text-rc-text">
                    <span
                      aria-hidden="true"
                      style={{
                        background:
                          COLOUR_PRESETS_MAP[activeSkill.colourPreset]?.swatch ?? "#888",
                      }}
                      className="h-3 w-3 rounded-full"
                    />
                    <span>
                      {COLOUR_PRESETS_MAP[activeSkill.colourPreset]?.label ??
                        activeSkill.colourPreset}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-rc-muted">
                    AI Chat Command (Editor)
                  </span>
                  <div className="flex items-start gap-2 rounded-rc-md border border-rc-border bg-rc-bg p-3">
                    <code className="flex-1 text-xs leading-relaxed text-rc-text">
                      {activeSkill.chatCommand}
                    </code>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleCopyCommand(activeSkill)}
                      leftIcon={
                        copiedId === activeSkill.id ? (
                          <Check className="h-3.5 w-3.5 text-rc-success" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )
                      }
                    >
                      {copiedId === activeSkill.id ? "Copied" : "Copy"}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-rc-border pt-4">
                <Link href="/upload" className="inline-flex flex-1">
                  <Button
                    variant="primary"
                    fullWidth
                    rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  >
                    Try on your video
                  </Button>
                </Link>
                <Button variant="ghost" onClick={() => setActiveSkill(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
