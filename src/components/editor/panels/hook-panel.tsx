"use client";

import * as React from "react";
import { Copy, Flame, Loader2, RefreshCw, Sparkles, Zap } from "lucide-react";
import { Button, ProgressBar, toast } from "@/components/ui";
import { analyzeClipHook } from "@/lib/api";
import { useEditDocStore } from "@/stores/edit-doc-store";
import type { ApiClip, HookAnalysis } from "@/types/reel";
import { cn } from "@/lib/cn";

interface HookPanelProps {
  clip: ApiClip;
  onClipUpdated: (clip: ApiClip) => void;
}

function scoreTone(score: number): string {
  if (score >= 82) return "text-rc-success border-rc-success/35 bg-rc-success/10";
  if (score >= 65) return "text-[#FF9566] border-rc-accent-start/40 bg-rc-accent-start/10";
  return "text-rc-danger border-rc-danger/35 bg-rc-danger/10";
}

export function HookPanel({ clip, onClipUpdated }: HookPanelProps) {
  const doc = useEditDocStore((s) => s.doc);
  const [analysis, setAnalysis] = React.useState<HookAnalysis | null>(
    clip.hookAnalysis ?? null
  );
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    setAnalysis(clip.hookAnalysis ?? null);
  }, [clip._id, clip.hookAnalysis]);

  const handleAnalyze = async () => {
    setLoading(true);
    try {
      const result = await analyzeClipHook(clip._id, doc ?? undefined);
      setAnalysis(result);
      onClipUpdated({ ...clip, hookAnalysis: result });
      toast.success(
        `Hook Score: ${result.totalScore}/100`,
        result.verdict
      );
    } catch (err) {
      toast.error(
        "Hook analysis failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyHook = (line: string) => {
    void navigator.clipboard?.writeText(line);
    toast.success("Hook copied", "Ready to record or paste into your script.");
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="flex items-center gap-1.5 font-heading text-sm font-semibold text-rc-text">
          <Flame className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
          Viral Hook Score
        </h3>
        <p className="text-[11px] leading-relaxed text-rc-muted">
          Score the first 3 seconds for retention, pacing, clarity, and filler density — plus 3 AI opening hook rewrites.
        </p>
      </div>

      <Button
        size="sm"
        variant="primary"
        fullWidth
        disabled={loading}
        leftIcon={
          loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : analysis ? (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          )
        }
        onClick={() => void handleAnalyze()}
      >
        {loading
          ? "Analyzing opening hook…"
          : analysis
            ? "Re-score Hook"
            : "Analyze Hook Score"}
      </Button>

      {analysis && (
        <div className="space-y-4">
          {/* Overall score hero card */}
          <div className="rounded-rc-lg border border-rc-border bg-rc-bg/75 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
                  Overall Retention Score
                </p>
                <p className="mt-0.5 font-heading text-sm font-semibold text-rc-text">
                  {analysis.verdict}
                </p>
              </div>
              <div
                className={cn(
                  "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border font-heading text-xl font-bold tabular-nums",
                  scoreTone(analysis.totalScore)
                )}
              >
                {analysis.totalScore}
              </div>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-rc-muted">
              {analysis.summary}
            </p>
          </div>

          {/* 4 breakdown metrics */}
          <div className="space-y-2.5 rounded-rc-md border border-rc-border bg-rc-bg/50 p-3">
            {[
              { label: "Hook Strength (First 3s)", value: analysis.hookStrength },
              { label: "Speaking Pacing", value: analysis.pacing },
              { label: "Clarity & Flow", value: analysis.clarity },
              { label: "Filler-Free Score", value: analysis.fillerDensity },
            ].map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-rc-muted">{item.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-rc-text">
                    {item.value}/100
                  </span>
                </div>
                <ProgressBar value={item.value} size="sm" />
              </div>
            ))}
          </div>

          {/* AI 3-second hook rewrites */}
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
              <Zap className="h-3 w-3 text-rc-accent-start" aria-hidden="true" />
              3 Better Opening Hooks
            </p>
            <div className="space-y-2">
              {analysis.suggestedHooks.map((hookLine, idx) => (
                <div
                  key={`${idx}-${hookLine.slice(0, 12)}`}
                  className="flex items-start justify-between gap-2 rounded-rc-md border border-rc-border bg-rc-surface/90 p-2.5"
                >
                  <p className="text-xs leading-relaxed text-rc-text">
                    <span className="mr-1.5 font-mono text-[10px] font-bold text-rc-accent-start">
                      0{idx + 1}
                    </span>
                    {hookLine}
                  </p>
                  <button
                    type="button"
                    aria-label={`Copy hook ${idx + 1}`}
                    onClick={() => handleCopyHook(hookLine)}
                    className="shrink-0 rounded-md p-1 text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-rc-muted/80">
              Source: {analysis.source === "llm" ? "AI Retention Analyst" : "Timing & pacing heuristic"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
