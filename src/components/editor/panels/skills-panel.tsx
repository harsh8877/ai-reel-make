"use client";

import * as React from "react";
import { BookmarkPlus, Check, Loader2, RotateCcw, Search, Share2, Sparkles, Trash2 } from "lucide-react";
import { Button, toast } from "@/components/ui";
import { SkillCard } from "@/components/skills/skill-card";
import {
  SKILL_CATEGORIES,
  SKILLS_REGISTRY,
  type SkillCategory,
} from "@/lib/skills-registry";
import {
  createCustomSkill,
  deleteCustomSkill,
  listCustomSkills,
  shareCustomSkill,
  type ApiCustomSkill,
} from "@/lib/api";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { cn } from "@/lib/cn";

interface SkillsPanelProps {
  thumbnailUrl?: string | null;
}

export function SkillsPanel({ thumbnailUrl }: SkillsPanelProps) {
  const doc = useEditDocStore((s) => s.doc);
  const applySkill = useEditDocStore((s) => s.applySkill);
  const applyCustomSkill = useEditDocStore((s) => s.applyCustomSkill);
  const clearSkill = useEditDocStore((s) => s.clearSkill);

  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<SkillCategory>("All");

  // Custom "My Skills" state
  const [mySkills, setMySkills] = React.useState<ApiCustomSkill[]>([]);
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [newSkillName, setNewSkillName] = React.useState("");
  const [newSkillCategory, setNewSkillCategory] =
    React.useState<ApiCustomSkill["category"]>("Cinematic");
  const [isSavingSkill, setIsSavingSkill] = React.useState(false);
  const [sharingId, setSharingId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    listCustomSkills()
      .then((skills) => {
        if (active) setMySkills(skills);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!doc) return null;

  const activeSkillId = doc.skillOverlay ?? null;
  const activeSkill = SKILLS_REGISTRY.find((s) => s.id === activeSkillId) ?? null;

  const handleSaveCustomSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;
    setIsSavingSkill(true);
    try {
      const created = await createCustomSkill({
        name: newSkillName.trim(),
        category: newSkillCategory,
        description: `${doc.subtitleStyle.preset} · ${doc.colour.preset} · ${doc.effects.length} fx`,
        baseSkillId: doc.skillOverlay ?? null,
        thumbnailUrl: thumbnailUrl ?? null,
        effects: doc.effects,
        colour: doc.colour,
        subtitleStyle: doc.subtitleStyle,
        audioMix: doc.audioMix,
      });
      setMySkills((prev) => [created, ...prev]);
      setNewSkillName("");
      setSaveOpen(false);
      toast.success(`Saved "${created.name}"`, "Available inside My Skills & /skills gallery.");
    } catch (err) {
      toast.error(
        "Could not save skill",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsSavingSkill(false);
    }
  };

  const handleShareSkill = async (skill: ApiCustomSkill) => {
    setSharingId(skill._id);
    try {
      const res = await shareCustomSkill(skill._id);
      const url = `${window.location.origin}${res.sharePath}`;
      await navigator.clipboard?.writeText(url);
      setCopiedId(skill._id);
      setMySkills((prev) =>
        prev.map((s) => (s._id === skill._id ? { ...s, isPublic: true, shareToken: res.shareToken } : s))
      );
      toast.success("Share link copied", url);
      setTimeout(() => setCopiedId((prev) => (prev === skill._id ? null : prev)), 2000);
    } catch (err) {
      toast.error("Share failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSharingId(null);
    }
  };

  const handleDeleteCustomSkill = async (skill: ApiCustomSkill) => {
    try {
      await deleteCustomSkill(skill._id);
      setMySkills((prev) => prev.filter((s) => s._id !== skill._id));
      toast.success("Skill deleted", skill.name);
    } catch (err) {
      toast.error("Delete failed", err instanceof Error ? err.message : undefined);
    }
  };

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

      {/* Save Current Look as Custom "My Skill" */}
      <div className="space-y-2.5 rounded-rc-md border border-rc-border bg-rc-bg/65 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            My Skills ({mySkills.length})
          </span>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<BookmarkPlus className="h-3 w-3" aria-hidden="true" />}
            onClick={() => setSaveOpen((o) => !o)}
            className="h-7 px-2.5 text-[11px]"
          >
            {saveOpen ? "Cancel" : "Save Look"}
          </Button>
        </div>

        {saveOpen && (
          <form onSubmit={handleSaveCustomSkill} className="space-y-2 border-t border-rc-border/70 pt-2">
            <input
              type="text"
              required
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              placeholder="Skill name (e.g. Podcast Gold)"
              className="h-8 w-full rounded-lg border border-rc-border bg-rc-surface px-2.5 text-xs text-rc-text outline-none focus:border-rc-accent-start"
            />
            <div className="flex gap-2">
              <select
                value={newSkillCategory}
                onChange={(e) =>
                  setNewSkillCategory(e.target.value as ApiCustomSkill["category"])
                }
                className="h-8 flex-1 rounded-lg border border-rc-border bg-rc-surface px-2 text-[11px] text-rc-text outline-none"
              >
                <option value="Cinematic">Cinematic</option>
                <option value="Artistic">Artistic</option>
                <option value="Motion">Motion</option>
                <option value="Retro">Retro</option>
                <option value="Typography">Typography</option>
              </select>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={isSavingSkill || !newSkillName.trim()}
                leftIcon={
                  isSavingSkill ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : undefined
                }
                className="h-8 px-3 text-[11px]"
              >
                Save
              </Button>
            </div>
          </form>
        )}

        {mySkills.length > 0 && (
          <div className="space-y-1.5">
            {mySkills.map((sk) => (
              <div
                key={sk._id}
                className="flex items-center justify-between gap-2 rounded-lg border border-rc-border bg-rc-surface/90 px-2.5 py-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    applyCustomSkill({
                      baseSkillId: sk.baseSkillId ?? null,
                      effects: sk.effects,
                      colour: sk.colour,
                      subtitleStyle: sk.subtitleStyle,
                      audioMix: sk.audioMix,
                    });
                    toast.success(`Applied "${sk.name}"`, "Colour, subtitles, effects & audio loaded.");
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-semibold text-rc-text">{sk.name}</p>
                  <p className="truncate text-[10px] text-rc-muted">{sk.description}</p>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Share ${sk.name}`}
                    disabled={sharingId === sk._id}
                    onClick={() => void handleShareSkill(sk)}
                    className="rounded p-1 text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text"
                  >
                    {copiedId === sk._id ? (
                      <Check className="h-3.5 w-3.5 text-rc-success" aria-hidden="true" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${sk.name}`}
                    onClick={() => void handleDeleteCustomSkill(sk)}
                    className="rounded p-1 text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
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
