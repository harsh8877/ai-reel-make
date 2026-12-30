"use client";

import * as React from "react";
import { Check, Loader2, Scissors, Search, Undo2 } from "lucide-react";
import { Button, Slider, toast } from "@/components/ui";
import { detectClipCuts, type DetectedCut } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { cn } from "@/lib/cn";

export function CleanupPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const pastCount = useEditDocStore((s) => s.past.length);
  const applyDetectedCuts = useEditDocStore((s) => s.applyDetectedCuts);
  const setCurrentFrame = useEditDocStore((s) => s.setCurrentFrame);
  const undo = useEditDocStore((s) => s.undo);

  const [minPauseSec, setMinPauseSec] = React.useState(0.65);
  const [includePauses, setIncludePauses] = React.useState(true);
  const [includeFillers, setIncludeFillers] = React.useState(true);
  const [customFillersText, setCustomFillersText] = React.useState("");

  const [scanning, setScanning] = React.useState(false);
  const [hasScanned, setHasScanned] = React.useState(false);
  const [suggestions, setSuggestions] = React.useState<DetectedCut[]>([]);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [lastAppliedCount, setLastAppliedCount] = React.useState(0);

  if (!doc) return null;

  const handleScan = async () => {
    setScanning(true);
    setLastAppliedCount(0);
    try {
      const customFillers = customFillersText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await detectClipCuts(doc.clipId, {
        minPauseSec,
        includePauses,
        includeFillers,
        customFillers,
        editDoc: doc,
      });

      setSuggestions(res.suggestions);
      setSelectedIds(new Set(res.suggestions.map((s) => s.id)));
      setHasScanned(true);
    } catch (err) {
      toast.error(
        "Scan failed",
        err instanceof Error ? err.message : "Could not analyze word timestamps."
      );
    } finally {
      setScanning(false);
    }
  };

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedItems = suggestions.filter((s) => selectedIds.has(s.id));
  const selectedSavedSec = selectedItems.reduce((sum, s) => sum + s.durationSec, 0);

  const handleRemoveSelected = () => {
    if (selectedItems.length === 0) return;
    applyDetectedCuts(
      selectedItems.map((item) => ({
        from: item.from,
        to: item.to,
        kind: item.kind,
      }))
    );
    setLastAppliedCount(selectedItems.length);
    setSuggestions((prev) => prev.filter((item) => !selectedIds.has(item.id)));
    setSelectedIds(new Set());
    toast.success(
      `Removed ${selectedItems.length} cut${selectedItems.length > 1 ? "s" : ""}`,
      `Saved ${selectedSavedSec.toFixed(1)}s. Click Undo anytime to revert.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Detection settings */}
      <div className="space-y-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
          Auto-Remove Pauses & Fillers
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={includePauses}
            onClick={() => setIncludePauses((v) => !v)}
            className={cn(
              "rounded-[10px] border px-3 py-2 text-xs font-medium transition-colors rc-focus-ring",
              includePauses
                ? "border-rc-accent-start/70 bg-rc-accent-start/12 text-white"
                : "border-rc-border bg-rc-bg/60 text-rc-muted"
            )}
          >
            Long Pauses
          </button>
          <button
            type="button"
            aria-pressed={includeFillers}
            onClick={() => setIncludeFillers((v) => !v)}
            className={cn(
              "rounded-[10px] border px-3 py-2 text-xs font-medium transition-colors rc-focus-ring",
              includeFillers
                ? "border-rc-accent-end/70 bg-rc-accent-end/12 text-white"
                : "border-rc-border bg-rc-bg/60 text-rc-muted"
            )}
          >
            Filler Words
          </button>
        </div>

        {includePauses && (
          <Slider
            label="Minimum Pause Length"
            value={minPauseSec}
            min={0.35}
            max={2.5}
            step={0.05}
            formatValue={(v) => `${v.toFixed(2)}s`}
            onChange={setMinPauseSec}
          />
        )}

        {includeFillers && (
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-rc-muted">
              Custom fillers (comma-separated)
            </span>
            <input
              type="text"
              value={customFillersText}
              onChange={(e) => setCustomFillersText(e.target.value)}
              placeholder="e.g. literally, basically, matlab"
              className="h-9 w-full rounded-[10px] border border-rc-border bg-rc-bg px-3 text-xs text-rc-text placeholder:text-rc-muted outline-none focus:border-rc-accent-start"
            />
          </label>
        )}

        <Button
          size="sm"
          variant="secondary"
          fullWidth
          isLoading={scanning}
          loadingText="Scanning timestamps…"
          disabled={!includePauses && !includeFillers}
          leftIcon={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void handleScan()}
        >
          Scan Word Timestamps
        </Button>
      </div>

      {/* Undo banner after removing cuts */}
      {lastAppliedCount > 0 && pastCount > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-[10px] border border-rc-success/30 bg-rc-success/10 px-3 py-2 text-xs">
          <span className="text-rc-text">
            Removed {lastAppliedCount} cut{lastAppliedCount > 1 ? "s" : ""}.
          </span>
          <button
            type="button"
            onClick={() => {
              undo();
              setLastAppliedCount(0);
              toast({ title: "Cuts undone", description: "Restored previous timeline segments." });
            }}
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-rc-surface px-2 py-1 text-[11px] font-medium text-white hover:bg-rc-raised rc-focus-ring"
          >
            <Undo2 className="h-3 w-3" aria-hidden="true" />
            Undo
          </button>
        </div>
      )}

      {/* Review List */}
      <div className="space-y-3 border-t border-rc-border pt-4">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Review List ({suggestions.length})
          </span>
          {suggestions.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(suggestions.map((s) => s.id)))}
                className="text-[#FF8866] hover:underline"
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-rc-muted hover:text-rc-text"
              >
                None
              </button>
            </div>
          )}
        </div>

        {scanning ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-rc-muted">
            <Loader2 className="h-4 w-4 animate-spin text-rc-accent-start" aria-hidden="true" />
            <span>Analyzing transcript timing…</span>
          </div>
        ) : suggestions.length === 0 ? (
          <div className="rounded-rc-md border border-dashed border-rc-border p-4 text-center text-xs text-rc-muted">
            {hasScanned
              ? "No long pauses or filler words matched your threshold."
              : "Click Scan to detect removable pauses and fillers from real word timestamps."}
          </div>
        ) : (
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {suggestions.map((item) => {
              const checked = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex items-start gap-2.5 rounded-[10px] border p-2.5 transition-colors",
                    checked
                      ? "border-white/15 bg-rc-bg/85"
                      : "border-rc-border bg-rc-bg/40 opacity-65"
                  )}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-label={`Select ${item.label}`}
                    onClick={() => toggleId(item.id)}
                    className={cn(
                      "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors rc-focus-ring",
                      checked
                        ? "border-rc-accent-start bg-rc-accent-start text-rc-bg"
                        : "border-white/25 bg-transparent"
                    )}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrentFrame(item.from)}
                    className="min-w-0 flex-1 text-left rc-focus-ring rounded"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider",
                          item.kind === "pause"
                            ? "bg-rc-warning/15 text-rc-warning"
                            : "bg-rc-accent-end/15 text-[#FF8FB1]"
                        )}
                      >
                        {item.kind}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-rc-muted">
                        {formatDuration(item.from / doc.fps)} ({item.from}–{item.to}f)
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-rc-text">{item.label}</p>
                    <p className="truncate text-[11px] text-rc-muted">{item.detail}</p>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {suggestions.length > 0 && (
          <Button
            size="sm"
            variant="primary"
            fullWidth
            disabled={selectedItems.length === 0}
            leftIcon={<Scissors className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={handleRemoveSelected}
          >
            Remove {selectedItems.length} Selected ({selectedSavedSec.toFixed(1)}s)
          </Button>
        )}
      </div>
    </div>
  );
}
