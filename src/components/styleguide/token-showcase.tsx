"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Card, toast } from "@/components/ui";
import {
  COLOR_TOKENS,
  RADIUS_SCALE,
  SEMANTIC_TOKENS,
  SPACING_SCALE,
  TYPE_SCALE,
  type ColorToken,
} from "@/lib/design-tokens";
import { cn } from "@/lib/cn";

function ColorSwatchCard({ item }: { item: ColorToken }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.value);
      setCopied(true);
      toast.success(`Copied ${item.name}`, item.value);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      toast({ title: item.name, description: item.value });
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="group text-left rounded-[16px] border border-rc-border bg-rc-surface p-3 transition-all duration-150 hover:border-white/20 hover:bg-rc-raised rc-focus-ring"
    >
      <div
        className="relative h-20 w-full rounded-[12px] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
        style={{ backgroundColor: item.value }}
      >
        <span
          className={cn(
            "absolute right-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-[8px] opacity-0 transition-opacity group-hover:opacity-100",
            item.textColor === "dark"
              ? "bg-black/25 text-black"
              : "bg-white/15 text-white"
          )}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </span>
      </div>
      <div className="mt-3 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-heading text-sm font-semibold text-rc-text">{item.name}</span>
          <span className="font-mono text-[11px] text-rc-muted">{item.value}</span>
        </div>
        <p className="text-xs leading-snug text-rc-muted">{item.usage}</p>
      </div>
    </button>
  );
}

export function TokenShowcase() {
  return (
    <div className="space-y-16">
      {/* Colors */}
      <section id="tokens-colors" className="scroll-mt-24 space-y-6">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF8866]">
            Foundation · 01
          </p>
          <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text sm:text-3xl">
            Color System & Accent Gradient
          </h2>
          <p className="max-w-2xl text-sm text-rc-muted">
            Click any swatch to copy its exact hex or rgba value. Designed for deep studio contrast with restrained hairline borders.
          </p>
        </div>

        {/* Accent Gradient Hero Bar */}
        <div className="overflow-hidden rounded-[20px] border border-white/10 shadow-[var(--shadow-rc-md)]">
          <div className="flex flex-col justify-between gap-6 bg-rc-gradient p-6 sm:flex-row sm:items-end sm:p-8">
            <div className="space-y-1">
              <span className="inline-flex rounded-full bg-black/25 px-3 py-1 font-mono text-xs font-medium text-white backdrop-blur-sm">
                linear-gradient(135deg, #FF7A45 0%, #FF3D77 100%)
              </span>
              <h3 className="font-heading text-2xl font-bold tracking-[-0.02em] text-white">
                Primary Accent Gradient
              </h3>
              <p className="max-w-md text-sm text-white/90">
                Reserved for primary actions, active progress tracks, viral score emphasis, and brand marks.
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs font-semibold text-white">
              <span className="rounded-[10px] bg-black/25 px-3 py-1.5">#FF7A45</span>
              <span>→</span>
              <span className="rounded-[10px] bg-black/25 px-3 py-1.5">#FF3D77</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {COLOR_TOKENS.map((token) => (
            <ColorSwatchCard key={token.token} item={token} />
          ))}
        </div>

        <div className="space-y-3 pt-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Semantic Status Tokens
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SEMANTIC_TOKENS.map((token) => (
              <ColorSwatchCard key={token.token} item={token} />
            ))}
          </div>
        </div>
      </section>

      {/* Typography */}
      <section id="tokens-typography" className="scroll-mt-24 space-y-6">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF8866]">
            Foundation · 02
          </p>
          <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text sm:text-3xl">
            Typography
          </h2>
          <p className="max-w-2xl text-sm text-rc-muted">
            <span className="font-medium text-rc-text">Space Grotesk</span> drives expressive headings while{" "}
            <span className="font-medium text-rc-text">Inter</span> handles crisp UI controls, metadata, and dense editing panels. Loaded via{" "}
            <code className="rounded bg-rc-raised px-1.5 py-0.5 font-mono text-xs text-rc-text">next/font/google</code>.
          </p>
        </div>

        <Card padding="none" className="divide-y divide-rc-border">
          {TYPE_SCALE.map((row) => (
            <div
              key={row.role}
              className="grid grid-cols-1 gap-4 p-6 lg:grid-cols-[220px_1fr] lg:items-center"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-rc-text">{row.role}</p>
                <p className="font-mono text-[11px] text-rc-muted">
                  {row.font} · {row.weight}
                </p>
                <p className="font-mono text-[11px] text-rc-muted">
                  {row.size} · {row.tracking}
                </p>
              </div>
              <p className={cn("text-rc-text", row.className)}>{row.sample}</p>
            </div>
          ))}
        </Card>
      </section>

      {/* Spacing, Radii, Shadows, Focus Rings */}
      <section id="tokens-layout" className="scroll-mt-24 space-y-6">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF8866]">
            Foundation · 03
          </p>
          <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-rc-text sm:text-3xl">
            8px Spacing Grid, Radii, Shadows & Focus Rings
          </h2>
          <p className="max-w-2xl text-sm text-rc-muted">
            Every margin, padding, and layout gap snaps to an 8px baseline rhythm. Surfaces use 12px for controls and 20px for containers.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Spacing Grid */}
          <Card>
            <h3 className="font-heading text-lg font-semibold text-rc-text">8px Spacing Scale</h3>
            <p className="mt-1 text-xs text-rc-muted">Proportional visual scale from 8px to 64px</p>
            <div className="mt-6 space-y-4">
              {SPACING_SCALE.map((s) => (
                <div key={s.px} className="grid grid-cols-[64px_1fr] items-center gap-4">
                  <span className="font-mono text-xs tabular-nums text-rc-text">{s.px}px</span>
                  <div className="flex items-center gap-3">
                    <div
                      className="h-4 rounded-[4px] bg-rc-gradient"
                      style={{ width: `${Math.min(s.px * 3.5, 240)}px` }}
                    />
                    <span className="text-xs text-rc-muted">{s.label}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Radii + Shadows + Focus */}
          <div className="space-y-6">
            <Card>
              <h3 className="font-heading text-lg font-semibold text-rc-text">Border Radii</h3>
              <div className="mt-4 grid grid-cols-3 gap-4">
                {RADIUS_SCALE.map((r) => (
                  <div key={r.name} className="space-y-2 text-center">
                    <div
                      className={cn(
                        "mx-auto h-16 w-full border border-white/15 bg-rc-raised shadow-[var(--shadow-rc-sm)]",
                        r.className
                      )}
                    />
                    <p className="font-mono text-xs font-semibold text-rc-text">{r.value}</p>
                    <p className="text-[11px] leading-snug text-rc-muted">{r.usage}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h3 className="font-heading text-lg font-semibold text-rc-text">
                Soft Shadows & Focus Ring
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[12px] border border-rc-border bg-rc-raised p-3 text-center text-xs text-rc-muted shadow-[var(--shadow-rc-sm)]">
                  sm
                </div>
                <div className="rounded-[12px] border border-rc-border bg-rc-raised p-3 text-center text-xs text-rc-muted shadow-[var(--shadow-rc-md)]">
                  md
                </div>
                <div className="rounded-[12px] border border-white/10 bg-rc-raised p-3 text-center text-xs text-rc-text shadow-[var(--shadow-rc-glow)]">
                  glow
                </div>
                <button
                  type="button"
                  className="rounded-[12px] border border-[#FF7A45] bg-rc-raised p-3 text-center text-xs font-medium text-white shadow-[0_0_0_2px_#0B0B0F,0_0_0_4px_#FF7A45,0_0_18px_rgba(255,61,119,0.35)] rc-focus-ring"
                >
                  focus
                </button>
              </div>
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
