"use client";

import { Heart, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";

interface LibraryToolbarProps {
  search: string;
  onSearchChange: (val: string) => void;
  placeholder: string;
  categories: string[];
  activeCategory: string;
  onCategoryChange: (cat: string) => void;
  onlyFavourites: boolean;
  onToggleFavourites: () => void;
  favouritesCount: number;
}

/**
 * Shared Search + Category Chips + Favourites Filter bar used across Subtitles (20),
 * Colour Grades (16), and Effects & Transitions (30).
 */
export function LibraryToolbar({
  search,
  onSearchChange,
  placeholder,
  categories,
  activeCategory,
  onCategoryChange,
  onlyFavourites,
  onToggleFavourites,
  favouritesCount,
}: LibraryToolbarProps) {
  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-rc-muted"
          aria-hidden="true"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          className="h-8 w-full rounded-[10px] border border-rc-border bg-rc-bg pl-8 pr-7 text-xs text-rc-text placeholder:text-rc-muted outline-none transition-colors focus:border-rc-accent-start"
        />
        {search && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => onSearchChange("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-rc-muted hover:text-rc-text"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          aria-pressed={onlyFavourites}
          onClick={onToggleFavourites}
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors rc-focus-ring",
            onlyFavourites
              ? "border-rc-accent-end/70 bg-rc-accent-end/15 text-[#FF8FB1]"
              : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
          )}
        >
          <Heart className={cn("h-3 w-3", onlyFavourites && "fill-current")} aria-hidden="true" />
          <span>Favs ({favouritesCount})</span>
        </button>

        {categories.map((cat) => {
          const active = !onlyFavourites && activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                if (onlyFavourites) onToggleFavourites();
                onCategoryChange(cat);
              }}
              className={cn(
                "shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors rc-focus-ring",
                active
                  ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                  : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
              )}
            >
              {cat}
            </button>
          );
        })}
      </div>
    </div>
  );
}
