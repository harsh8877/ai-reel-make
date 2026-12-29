"use client";

import * as React from "react";
import { Heart, RotateCcw } from "lucide-react";
import { Button, Slider } from "@/components/ui";
import { LibraryToolbar } from "./library-toolbar";
import {
  COLOUR_CATEGORIES,
  COLOUR_PRESET_REGISTRY,
  colourValuesToCssFilter,
} from "@/lib/colour-registry";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { useFavouritesStore } from "@/stores/favourites-store";
import { cn } from "@/lib/cn";

export function ColourPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const updateColour = useEditDocStore((s) => s.updateColour);
  const applyColourPreset = useEditDocStore((s) => s.applyColourPreset);

  const favList = useFavouritesStore((s) => s.favourites.colours);
  const toggleFav = useFavouritesStore((s) => s.toggle);

  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("All");
  const [onlyFavs, setOnlyFavs] = React.useState(false);
  const [hoveredId, setHoveredId] = React.useState<string | null>(null);

  if (!doc) return null;
  const { colour } = doc;

  const filtered = COLOUR_PRESET_REGISTRY.filter((meta) => {
    if (onlyFavs && !favList.includes(meta.id)) return false;
    if (!onlyFavs && category !== "All" && meta.category !== category) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        meta.label.toLowerCase().includes(q) ||
        meta.description.toLowerCase().includes(q) ||
        meta.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Colour Grades ({COLOUR_PRESET_REGISTRY.length})
          </p>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw className="h-3 w-3" aria-hidden="true" />}
            onClick={() => applyColourPreset("natural")}
            className="h-7 px-2 text-xs"
          >
            Reset
          </Button>
        </div>

        <LibraryToolbar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search 16 colour grades…"
          categories={COLOUR_CATEGORIES}
          activeCategory={category}
          onCategoryChange={setCategory}
          onlyFavourites={onlyFavs}
          onToggleFavourites={() => setOnlyFavs((v) => !v)}
          favouritesCount={favList.length}
        />

        {filtered.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-rc-border p-4 text-center text-xs text-rc-muted">
            No matching colour grades.
          </div>
        ) : (
          <div className="grid max-h-[296px] grid-cols-2 gap-2 overflow-y-auto pr-1">
            {filtered.map((meta) => {
              const active = colour.preset === meta.id;
              const isFav = favList.includes(meta.id);
              const isHovered = hoveredId === meta.id;

              return (
                <div
                  key={meta.id}
                  onMouseEnter={() => setHoveredId(meta.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={cn(
                    "relative overflow-hidden rounded-[12px] border transition-all",
                    active
                      ? "border-[#FF7A45] bg-[#FF7A45]/[0.1] shadow-[var(--shadow-rc-glow)]"
                      : "border-rc-border bg-rc-bg/65 hover:border-white/25"
                  )}
                >
                  <button
                    type="button"
                    aria-label={`Favourite ${meta.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleFav("colours", meta.id);
                    }}
                    className={cn(
                      "absolute right-1.5 top-1.5 z-10 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0B0B0F]/70 backdrop-blur-sm transition-colors rc-focus-ring",
                      isFav ? "text-[#FF3D77]" : "text-white/55 hover:text-white"
                    )}
                  >
                    <Heart className={cn("h-3 w-3", isFav && "fill-current")} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => applyColourPreset(meta.id)}
                    className="flex w-full flex-col text-left rc-focus-ring"
                  >
                    {/* Hover live filtered gradient preview bar */}
                    <div
                      className="h-11 w-full transition-all duration-200"
                      style={{
                        backgroundImage: meta.swatch,
                        filter: isHovered
                          ? `${colourValuesToCssFilter(meta.values)} brightness(1.06)`
                          : colourValuesToCssFilter(meta.values),
                      }}
                    />
                    <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                      <span className={cn("truncate text-[10px] font-semibold", active ? "text-white" : "text-rc-text/90")}>
                        {meta.label}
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

      {/* Strength slider */}
      <div className="rounded-[12px] border border-rc-border bg-rc-bg/65 p-3">
        <Slider
          label="Preset Strength"
          value={colour.strength}
          min={0}
          max={100}
          unit="%"
          onChange={(strength) => updateColour({ strength })}
        />
      </div>

      {/* Fine-tune sliders */}
      <div className="space-y-3.5 border-t border-rc-border pt-4">
        <Slider label="Brightness" value={colour.brightness} min={50} max={150} unit="%" onChange={(brightness) => updateColour({ brightness })} />
        <Slider label="Contrast" value={colour.contrast} min={50} max={150} unit="%" onChange={(contrast) => updateColour({ contrast })} />
        <Slider label="Saturation" value={colour.saturation} min={0} max={200} unit="%" onChange={(saturation) => updateColour({ saturation })} />
        <Slider label="Temperature" value={colour.temperature} min={-50} max={50} formatValue={(v) => (v > 0 ? `+${v}` : `${v}`)} onChange={(temperature) => updateColour({ temperature })} />
        <Slider label="Exposure" value={colour.exposure} min={-50} max={50} formatValue={(v) => (v > 0 ? `+${v}` : `${v}`)} onChange={(exposure) => updateColour({ exposure })} />
      </div>
    </div>
  );
}
