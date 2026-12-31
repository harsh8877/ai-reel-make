"use client";

import * as React from "react";
import { Loader2, Palette, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button, Card, toast } from "@/components/ui";
import {
  createBrandKit,
  deleteBrandKit,
  listAssets,
  listBrandKits,
  type ApiAsset,
  type ApiBrandKit,
  type WatermarkPosition,
} from "@/lib/api";
import { COLOUR_PRESETS_MAP } from "@/lib/colour-registry";
import { SKILLS_REGISTRY } from "@/lib/skills-registry";
import { SUBTITLE_STYLE_REGISTRY } from "@/components/editor/remotion/subtitles";
import type { LoudnessTargetLufs } from "@/types/edit-doc";

interface BrandKitSectionProps {
  plan: "free" | "pro";
}

const POSITIONS: Array<{ value: WatermarkPosition; label: string }> = [
  { value: "top-left", label: "Top Left" },
  { value: "top-right", label: "Top Right" },
  { value: "bottom-left", label: "Bottom Left" },
  { value: "bottom-right", label: "Bottom Right" },
];

export function BrandKitSection({ plan }: BrandKitSectionProps) {
  const [kits, setKits] = React.useState<ApiBrandKit[]>([]);
  const [imageAssets, setImageAssets] = React.useState<ApiAsset[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [creating, setCreating] = React.useState(false);

  const [name, setName] = React.useState("");
  const [primaryColor, setPrimaryColor] = React.useState("#FF7A45");
  const [accentColor, setAccentColor] = React.useState("#FF3D77");
  const [subtitlePreset, setSubtitlePreset] = React.useState("gradient");
  const [colourPreset, setColourPreset] = React.useState("natural");
  const [defaultSkillId, setDefaultSkillId] = React.useState("");
  const [logoAssetId, setLogoAssetId] = React.useState("");
  const [watermarkPosition, setWatermarkPosition] = React.useState<WatermarkPosition>("top-right");
  const [introText, setIntroText] = React.useState("");
  const [outroText, setOutroText] = React.useState("");
  const [targetLufs, setTargetLufs] = React.useState<LoudnessTargetLufs>(-14);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [fetchedKits, assets] = await Promise.all([
        listBrandKits(),
        listAssets().catch(() => [] as ApiAsset[]),
      ]);
      setKits(fetchedKits);
      setImageAssets(assets.filter((a) => a.kind === "image"));
    } catch (err) {
      toast.error("Could not load Brand Kits", err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const created = await createBrandKit({
        name: name.trim(),
        isDefault: kits.length === 0,
        logoAssetId: logoAssetId || null,
        primaryColor,
        accentColor,
        subtitlePreset,
        subtitleFontSize: 64,
        subtitleTextColor: "#F4F4F6",
        subtitleUppercase: subtitlePreset === "bold-pop",
        defaultSkillId: defaultSkillId || null,
        colourPreset,
        introText: introText.trim(),
        outroText: outroText.trim(),
        targetLufs,
        watermarkPosition,
        watermarkOpacity: 0.85,
        watermarkScale: 0.16,
      });
      setKits((prev) => [created, ...prev]);
      setName("");
      setIntroText("");
      setOutroText("");
      toast.success("Brand Kit saved", `Apply "${created.name}" to any project in 1 click.`);
    } catch (err) {
      toast.error(
        "Could not save Brand Kit",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (kit: ApiBrandKit) => {
    try {
      await deleteBrandKit(kit._id);
      setKits((prev) => prev.filter((k) => k._id !== kit._id));
      toast.success("Brand Kit deleted", kit.name);
    } catch (err) {
      toast.error("Delete failed", err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-rc-text">
              <Palette className="h-4.5 w-4.5 text-rc-accent-start" aria-hidden="true" />
              My Brand Kits
            </h2>
            <p className="mt-1 text-xs text-rc-muted">
              Save logo watermark, colours, subtitle preset, default Skill, intro/outro text, and loudness target — then apply across an entire project in 1 click.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-rc-accent-start/40 bg-rc-accent-start/10 px-2.5 py-1 text-[10.5px] font-semibold text-[#FF9566]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {plan === "pro" ? "Pro · Unlimited Kits" : "Free · 1 Kit"}
          </span>
        </div>

        <form onSubmit={handleCreate} className="grid gap-4 border-t border-rc-border pt-4 sm:grid-cols-2">
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-rc-muted">Brand Kit Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Studio Minimal, Client XYZ Reels"
              className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-3 text-sm text-rc-text outline-none focus:border-rc-accent-start"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Primary &amp; Accent Colours</span>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                aria-label="Primary brand colour"
                className="h-10 w-14 cursor-pointer rounded-rc-md border border-rc-border bg-rc-bg p-1"
              />
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                aria-label="Accent brand colour"
                className="h-10 w-14 cursor-pointer rounded-rc-md border border-rc-border bg-rc-bg p-1"
              />
              <span className="font-mono text-[11px] text-rc-muted">
                {primaryColor} · {accentColor}
              </span>
            </div>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Logo Watermark (from Assets)</span>
            <select
              value={logoAssetId}
              onChange={(e) => setLogoAssetId(e.target.value)}
              className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-3 text-sm text-rc-text outline-none focus:border-rc-accent-start"
            >
              <option value="">No logo watermark</option>
              {imageAssets.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Subtitle Preset</span>
            <select
              value={subtitlePreset}
              onChange={(e) => setSubtitlePreset(e.target.value)}
              className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-3 text-sm text-rc-text outline-none focus:border-rc-accent-start"
            >
              {SUBTITLE_STYLE_REGISTRY.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Colour Grade</span>
            <select
              value={colourPreset}
              onChange={(e) => setColourPreset(e.target.value)}
              className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-3 text-sm text-rc-text outline-none focus:border-rc-accent-start"
            >
              {Object.values(COLOUR_PRESETS_MAP).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Default Skill</span>
            <select
              value={defaultSkillId}
              onChange={(e) => setDefaultSkillId(e.target.value)}
              className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-3 text-sm text-rc-text outline-none focus:border-rc-accent-start"
            >
              <option value="">None</option>
              {SKILLS_REGISTRY.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  {sk.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Watermark Position &amp; Audio</span>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={watermarkPosition}
                onChange={(e) => setWatermarkPosition(e.target.value as WatermarkPosition)}
                className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-2 text-xs text-rc-text outline-none"
              >
                {POSITIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                value={targetLufs}
                onChange={(e) => setTargetLufs(Number(e.target.value) as LoudnessTargetLufs)}
                className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-2 text-xs text-rc-text outline-none"
              >
                <option value={-14}>-14 LUFS</option>
                <option value={-16}>-16 LUFS</option>
                <option value={-23}>-23 LUFS</option>
              </select>
            </div>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Intro Card Text (optional)</span>
            <input
              type="text"
              value={introText}
              onChange={(e) => setIntroText(e.target.value)}
              placeholder="e.g. Watch Till The End"
              className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-3 text-sm text-rc-text outline-none focus:border-rc-accent-start"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Outro CTA Text (optional)</span>
            <input
              type="text"
              value={outroText}
              onChange={(e) => setOutroText(e.target.value)}
              placeholder="e.g. Follow @yourhandle"
              className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg px-3 text-sm text-rc-text outline-none focus:border-rc-accent-start"
            />
          </label>

          <div className="sm:col-span-2">
            <Button
              type="submit"
              variant="primary"
              disabled={creating || !name.trim()}
              leftIcon={
                creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden="true" />
                )
              }
            >
              {creating ? "Saving Brand Kit…" : "Save Brand Kit"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Saved Brand Kits list */}
      <Card padding="lg" className="space-y-4">
        <h3 className="font-heading text-base font-semibold text-rc-text">
          Saved Brand Kits ({kits.length})
        </h3>

        {loading ? (
          <p className="text-xs text-rc-muted">Loading Brand Kits…</p>
        ) : kits.length === 0 ? (
          <p className="text-xs text-rc-muted">
            No Brand Kits saved yet. Create one above and apply it to all clips from any Project page.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {kits.map((kit) => (
              <div
                key={kit._id}
                className="flex flex-col justify-between gap-3 rounded-rc-md border border-rc-border bg-rc-bg/70 p-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {kit.logoUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={kit.logoUrl}
                          alt={kit.name}
                          className="h-8 w-8 rounded-md object-cover border border-white/10"
                        />
                      )}
                      <div>
                        <p className="font-heading text-sm font-semibold text-rc-text">
                          {kit.name}
                        </p>
                        <p className="text-[11px] text-rc-muted">
                          {kit.subtitlePreset} · {kit.colourPreset} · {kit.targetLufs} LUFS
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${kit.name}`}
                      onClick={() => void handleDelete(kit)}
                      className="rounded-md p-1.5 text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: kit.primaryColor }}
                    />
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: kit.accentColor }}
                    />
                    {kit.defaultSkillId && (
                      <span className="rounded-full border border-rc-border bg-rc-surface px-2 py-0.5 text-rc-muted">
                        Skill: {kit.defaultSkillId}
                      </span>
                    )}
                    {kit.introText && (
                      <span className="rounded-full border border-rc-border bg-rc-surface px-2 py-0.5 text-rc-muted">
                        Intro: {kit.introText}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
