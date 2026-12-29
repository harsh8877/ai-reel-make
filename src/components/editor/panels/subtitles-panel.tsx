"use client";

import * as React from "react";
import { Download, Heart, Plus, Trash2 } from "lucide-react";
import { Button, Slider, toast } from "@/components/ui";
import {
  SUBTITLE_CATEGORIES,
  SUBTITLE_STYLE_REGISTRY,
} from "@/components/editor/remotion/subtitles";
import { LibraryToolbar } from "./library-toolbar";
import { buildSrtFromWords, downloadSrtFile } from "@/lib/srt";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { useFavouritesStore } from "@/stores/favourites-store";
import type { WordCue } from "@/types/edit-doc";
import { cn } from "@/lib/cn";

const HIGHLIGHT_SWATCHES = [
  "#FF7A45",
  "#FF3D77",
  "#34D399",
  "#60A5FA",
  "#FBBF24",
  "#C084FC",
  "#FFFFFF",
];

const FALLBACK_PREVIEW_WORDS: WordCue[] = [
  { text: "One", from: 0, to: 10 },
  { text: "sharp", from: 11, to: 22 },
  { text: "hook", from: 23, to: 34 },
];

export function SubtitlesPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const updateSubtitleStyle = useEditDocStore((s) => s.updateSubtitleStyle);
  const updateWord = useEditDocStore((s) => s.updateWord);
  const addWord = useEditDocStore((s) => s.addWord);
  const removeWord = useEditDocStore((s) => s.removeWord);
  const setCurrentFrame = useEditDocStore((s) => s.setCurrentFrame);

  const favList = useFavouritesStore((s) => s.favourites.subtitles);
  const toggleFav = useFavouritesStore((s) => s.toggle);

  const [newWordText, setNewWordText] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("All");
  const [onlyFavs, setOnlyFavs] = React.useState(false);
  const [hoveredId, setHoveredId] = React.useState<string | null>(null);
  const [hoverTick, setHoverTick] = React.useState(0);

  // Live hover preview animation cycle
  React.useEffect(() => {
    if (!hoveredId) return;
    const timer = setInterval(() => {
      setHoverTick((t) => (t + 1) % 3);
    }, 360);
    return () => clearInterval(timer);
  }, [hoveredId]);

  if (!doc) return null;
  const { subtitleStyle, words } = doc;

  const previewWords: WordCue[] =
    words.length >= 2
      ? words.slice(0, 3).map((w, idx) => ({
          text: w.text.slice(0, 8),
          from: idx * 12,
          to: idx * 12 + 10,
        }))
      : FALLBACK_PREVIEW_WORDS;

  const filteredStyles = SUBTITLE_STYLE_REGISTRY.filter((meta) => {
    if (onlyFavs && !favList.includes(meta.id)) return false;
    if (!onlyFavs && category !== "All" && meta.category !== category) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        meta.name.toLowerCase().includes(q) ||
        meta.description.toLowerCase().includes(q) ||
        meta.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExportSrt = () => {
    const srt = buildSrtFromWords(words, doc.fps, 4);
    if (!srt) {
      toast.warning("No subtitles to export", "Add at least one word cue first.");
      return;
    }
    downloadSrtFile(`${doc.clipId}.srt`, srt);
    toast.success("SRT exported", `Downloaded ${doc.clipId}.srt.`);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Subtitle Styles ({SUBTITLE_STYLE_REGISTRY.length})
          </p>
          <span className="font-mono text-[10px] text-rc-muted">Max 4 words/line</span>
        </div>

        <LibraryToolbar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search 20 subtitle styles…"
          categories={SUBTITLE_CATEGORIES}
          activeCategory={category}
          onCategoryChange={setCategory}
          onlyFavourites={onlyFavs}
          onToggleFavourites={() => setOnlyFavs((v) => !v)}
          favouritesCount={favList.length}
        />

        {filteredStyles.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-rc-border p-4 text-center text-xs text-rc-muted">
            No matching subtitle styles.
          </div>
        ) : (
          <div className="grid max-h-[296px] grid-cols-2 gap-2 overflow-y-auto pr-1">
            {filteredStyles.map((meta) => {
              const active = subtitleStyle.preset === meta.id;
              const isFav = favList.includes(meta.id);
              const isHovered = hoveredId === meta.id;
              const StyleComponent = meta.component;
              const activeIdx = isHovered ? hoverTick : 1;
              const frameForThumb = previewWords[Math.min(activeIdx, previewWords.length - 1)]?.from ?? 0;

              return (
                <div
                  key={meta.id}
                  onMouseEnter={() => {
                    setHoveredId(meta.id);
                    setHoverTick(0);
                  }}
                  onMouseLeave={() => setHoveredId(null)}
                  className={cn(
                    "group relative flex flex-col overflow-hidden rounded-[12px] border text-left transition-all",
                    active
                      ? "border-[#FF7A45] bg-[#FF7A45]/[0.08] shadow-[var(--shadow-rc-glow)]"
                      : "border-rc-border bg-rc-bg/70 hover:border-white/25 hover:bg-rc-raised"
                  )}
                >
                  <button
                    type="button"
                    aria-label={`Favourite ${meta.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleFav("subtitles", meta.id);
                    }}
                    className={cn(
                      "absolute right-1.5 top-1.5 z-10 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0B0B0F]/75 backdrop-blur-sm transition-colors rc-focus-ring",
                      isFav ? "text-[#FF3D77]" : "text-white/50 hover:text-white"
                    )}
                  >
                    <Heart className={cn("h-3 w-3", isFav && "fill-current")} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateSubtitleStyle({
                        preset: meta.id,
                        uppercase: meta.defaultUppercase,
                      })
                    }
                    className="flex flex-col text-left rc-focus-ring"
                  >
                    <div className="relative flex h-12 w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_20%,rgba(255,122,69,0.22),transparent_65%),linear-gradient(180deg,#181822_0%,#0B0B0F_100%)] px-1">
                      <div className="pointer-events-none flex scale-[0.72] items-center justify-center">
                        <StyleComponent
                          words={previewWords}
                          frame={frameForThumb}
                          style={{
                            ...subtitleStyle,
                            preset: meta.id,
                            uppercase: meta.defaultUppercase,
                          }}
                          compact
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1 border-t border-rc-border/70 px-2 py-1.5">
                      <span className={cn("truncate text-[10px] font-semibold", active ? "text-white" : "text-rc-text/90")}>
                        {meta.name}
                      </span>
                      <span className="shrink-0 text-[8px] uppercase text-rc-muted">
                        {meta.category}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Size & Position */}
      <div className="space-y-3 border-t border-rc-border pt-4">
        <Slider
          label="Font Size"
          value={subtitleStyle.fontSize}
          min={36}
          max={104}
          unit="px"
          onChange={(fontSize) => updateSubtitleStyle({ fontSize })}
        />
        <Slider
          label="Position (9:16 safe zone)"
          value={subtitleStyle.positionY}
          min={20}
          max={78}
          unit="%"
          onChange={(positionY) => updateSubtitleStyle({ positionY })}
        />
      </div>

      {/* Highlight colour & casing */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Highlight Colour
          </span>
          <button
            type="button"
            onClick={() => updateSubtitleStyle({ uppercase: !subtitleStyle.uppercase })}
            className={cn(
              "rounded-[8px] border px-2 py-1 text-[10px] font-semibold transition-colors rc-focus-ring",
              subtitleStyle.uppercase
                ? "border-[#FF7A45]/60 bg-[#FF7A45]/15 text-[#FF9566]"
                : "border-rc-border bg-rc-bg text-rc-muted"
            )}
          >
            AA Caps
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {HIGHLIGHT_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`Set highlight ${hex}`}
              onClick={() => updateSubtitleStyle({ accentColor: hex })}
              style={{ backgroundColor: hex }}
              className={cn(
                "h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 rc-focus-ring",
                subtitleStyle.accentColor.toLowerCase() === hex.toLowerCase()
                  ? "scale-110 border-white"
                  : "border-white/15"
              )}
            />
          ))}
          <input
            type="color"
            value={subtitleStyle.accentColor}
            onChange={(e) => updateSubtitleStyle({ accentColor: e.target.value })}
            aria-label="Pick custom highlight colour"
            className="h-6 w-6 cursor-pointer rounded-full border border-rc-border bg-transparent p-0"
          />
        </div>
      </div>

      {/* Word cues */}
      <div className="space-y-2.5 border-t border-rc-border pt-4">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Word Cues ({words.length})
          </span>
        </div>

        <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
          {words.map((word, idx) => (
            <div
              key={`${idx}-${word.from}`}
              className="grid grid-cols-[1fr_46px_46px_26px] items-center gap-1 rounded-[8px] border border-rc-border bg-rc-bg/60 p-1"
            >
              <input
                type="text"
                value={word.text}
                aria-label={`Word ${idx + 1}`}
                onFocus={() => setCurrentFrame(word.from)}
                onChange={(e) => updateWord(idx, { text: e.target.value })}
                className="min-w-0 rounded bg-transparent px-1.5 py-0.5 text-xs text-rc-text outline-none focus:bg-rc-raised"
              />
              <input
                type="number"
                value={word.from}
                aria-label={`Word ${idx + 1} from`}
                onChange={(e) => updateWord(idx, { from: Number(e.target.value) })}
                className="w-full rounded border border-white/[0.06] bg-rc-surface px-1 py-0.5 text-center font-mono text-[10px] text-rc-text outline-none"
              />
              <input
                type="number"
                value={word.to}
                aria-label={`Word ${idx + 1} to`}
                onChange={(e) => updateWord(idx, { to: Number(e.target.value) })}
                className="w-full rounded border border-white/[0.06] bg-rc-surface px-1 py-0.5 text-center font-mono text-[10px] text-rc-text outline-none"
              />
              <button
                type="button"
                aria-label={`Remove ${word.text}`}
                onClick={() => removeWord(idx)}
                className="inline-flex h-6 w-6 items-center justify-center rounded text-rc-muted hover:text-rc-danger"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newWordText.trim()) return;
            addWord(newWordText);
            setNewWordText("");
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={newWordText}
            onChange={(e) => setNewWordText(e.target.value)}
            placeholder="Add word cue…"
            className="h-8 min-w-0 flex-1 rounded-[8px] border border-rc-border bg-rc-bg px-2.5 text-xs text-rc-text outline-none focus:border-[#FF7A45]"
          />
          <Button type="submit" size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} className="h-8">
            Add
          </Button>
        </form>
      </div>

      <Button size="sm" variant="outline" fullWidth leftIcon={<Download className="h-3.5 w-3.5" />} onClick={handleExportSrt}>
        Export SRT
      </Button>
    </div>
  );
}
