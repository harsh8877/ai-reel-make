"use client";

import * as React from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { Button, Slider, toast } from "@/components/ui";
import { SUBTITLE_STYLE_REGISTRY } from "@/components/editor/remotion/subtitles";
import { buildSrtFromWords, downloadSrtFile } from "@/lib/srt";
import { useEditDocStore } from "@/stores/edit-doc-store";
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

const THUMBNAIL_SAMPLE_WORDS: WordCue[] = [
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

  const [newWordText, setNewWordText] = React.useState("");

  if (!doc) return null;
  const { subtitleStyle, words } = doc;

  // Use the user's first 3 short words for crisp live thumbnails (fallback to default sample)
  const previewWords: WordCue[] =
    words.length >= 2
      ? words.slice(0, 3).map((w, idx) => ({
          text: w.text.slice(0, 8),
          from: idx * 12,
          to: idx * 12 + 10,
        }))
      : THUMBNAIL_SAMPLE_WORDS;
  const previewActiveFrame = previewWords[1]?.from ?? 0;

  const handleExportSrt = () => {
    const srt = buildSrtFromWords(words, doc.fps, 4);
    if (!srt) {
      toast.warning("No subtitles to export", "Add at least one word cue first.");
      return;
    }
    downloadSrtFile(`${doc.clipId}.srt`, srt);
    toast.success("SRT exported", `Downloaded ${doc.clipId}.srt (${words.length} word cues).`);
  };

  return (
    <div className="space-y-6">
      {/* Live 6-style thumbnail selector */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Subtitle Styles (6)
          </p>
          <span className="font-mono text-[10px] text-rc-muted">Max 4 words/line</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {SUBTITLE_STYLE_REGISTRY.map((meta) => {
            const active = subtitleStyle.preset === meta.id;
            const StyleComponent = meta.component;

            return (
              <button
                key={meta.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  updateSubtitleStyle({
                    preset: meta.id,
                    uppercase: meta.defaultUppercase,
                  })
                }
                className={cn(
                  "group flex flex-col overflow-hidden rounded-[12px] border text-left transition-all rc-focus-ring",
                  active
                    ? "border-[#FF7A45] bg-[#FF7A45]/[0.08] shadow-[var(--shadow-rc-glow)]"
                    : "border-rc-border bg-rc-bg/70 hover:border-white/25 hover:bg-rc-raised"
                )}
              >
                {/* Live thumbnail preview stage */}
                <div className="relative flex h-14 w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_20%,rgba(255,122,69,0.22),transparent_65%),linear-gradient(180deg,#181822_0%,#0B0B0F_100%)] px-1.5">
                  <div className="pointer-events-none flex items-center justify-center scale-[0.76]">
                    <StyleComponent
                      words={previewWords}
                      frame={previewActiveFrame}
                      style={{
                        ...subtitleStyle,
                        preset: meta.id,
                        uppercase: meta.defaultUppercase,
                      }}
                      compact
                    />
                  </div>
                </div>

                {/* Label row */}
                <div className="flex items-center justify-between gap-1 border-t border-rc-border/70 px-2.5 py-2">
                  <span
                    className={cn(
                      "truncate text-[11px] font-semibold",
                      active ? "text-white" : "text-rc-text/90"
                    )}
                  >
                    {meta.name}
                  </span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-rc-gradient"
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Size & Position sliders */}
      <div className="space-y-4 border-t border-rc-border pt-5">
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
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Highlight Colour
          </span>
          <button
            type="button"
            onClick={() => updateSubtitleStyle({ uppercase: !subtitleStyle.uppercase })}
            className={cn(
              "rounded-[8px] border px-2.5 py-1 text-[11px] font-semibold transition-colors rc-focus-ring",
              subtitleStyle.uppercase
                ? "border-[#FF7A45]/60 bg-[#FF7A45]/15 text-[#FF9566]"
                : "border-rc-border bg-rc-bg text-rc-muted hover:text-rc-text"
            )}
          >
            AA Uppercase
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {HIGHLIGHT_SWATCHES.map((hex) => {
            const selected = subtitleStyle.accentColor.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                aria-label={`Set highlight colour ${hex}`}
                onClick={() => updateSubtitleStyle({ accentColor: hex })}
                style={{ backgroundColor: hex }}
                className={cn(
                  "h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 rc-focus-ring",
                  selected ? "border-white scale-110" : "border-white/15"
                )}
              />
            );
          })}

          <label
            title="Custom highlight colour"
            className="relative inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-full border border-rc-border bg-rc-bg px-2 text-[10px] font-mono text-rc-muted hover:border-white/25 hover:text-rc-text"
          >
            <input
              type="color"
              value={subtitleStyle.accentColor}
              onChange={(e) => updateSubtitleStyle({ accentColor: e.target.value })}
              aria-label="Pick custom highlight colour"
              className="h-3.5 w-3.5 cursor-pointer appearance-none rounded-full border-0 bg-transparent p-0"
            />
            <span>{subtitleStyle.accentColor.toUpperCase()}</span>
          </label>
        </div>
      </div>

      {/* Word cues editor (text + frame timestamps) */}
      <div className="space-y-3 border-t border-rc-border pt-5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Word Cues (frames @ 30fps)
          </p>
          <span className="font-mono text-[11px] tabular-nums text-rc-muted">
            {words.length} words
          </span>
        </div>

        <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
          {words.map((word, idx) => (
            <div
              key={`${idx}-${word.from}`}
              className="grid grid-cols-[1fr_50px_50px_28px] items-center gap-1.5 rounded-[10px] border border-rc-border bg-rc-bg/60 p-1.5"
            >
              <input
                type="text"
                value={word.text}
                aria-label={`Word ${idx + 1} text`}
                onFocus={() => setCurrentFrame(word.from)}
                onChange={(e) => updateWord(idx, { text: e.target.value })}
                className="min-w-0 rounded-[6px] bg-transparent px-2 py-1 text-xs font-medium text-rc-text outline-none focus:bg-rc-raised"
              />
              <input
                type="number"
                value={word.from}
                aria-label={`Word ${idx + 1} start frame`}
                onChange={(e) => updateWord(idx, { from: Number(e.target.value) })}
                className="w-full rounded-[6px] border border-white/[0.06] bg-rc-surface px-1 py-1 text-center font-mono text-[11px] tabular-nums text-rc-text outline-none focus:border-[#FF7A45]"
              />
              <input
                type="number"
                value={word.to}
                aria-label={`Word ${idx + 1} end frame`}
                onChange={(e) => updateWord(idx, { to: Number(e.target.value) })}
                className="w-full rounded-[6px] border border-white/[0.06] bg-rc-surface px-1 py-1 text-center font-mono text-[11px] tabular-nums text-rc-text outline-none focus:border-[#FF7A45]"
              />
              <button
                type="button"
                aria-label={`Remove word ${word.text}`}
                onClick={() => removeWord(idx)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-rc-muted transition-colors hover:bg-rc-danger/15 hover:text-rc-danger rc-focus-ring"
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
            className="h-9 min-w-0 flex-1 rounded-[10px] border border-rc-border bg-rc-bg px-3 text-xs text-rc-text placeholder:text-rc-muted outline-none focus:border-[#FF7A45]"
          />
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Add
          </Button>
        </form>
      </div>

      {/* SRT Export */}
      <div className="border-t border-rc-border pt-4">
        <Button
          size="sm"
          variant="outline"
          fullWidth
          leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={handleExportSrt}
        >
          Export SRT
        </Button>
      </div>
    </div>
  );
}
