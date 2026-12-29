"use client";

import { create } from "zustand";
import {
  getUserFavourites,
  toggleUserFavourite,
  type FavouriteSection,
  type UserFavourites,
} from "@/lib/api";

interface FavouritesStoreState {
  favourites: UserFavourites;
  loaded: boolean;
  load: () => Promise<void>;
  toggle: (section: FavouriteSection, itemId: string) => Promise<void>;
  isFavourited: (section: FavouriteSection, itemId: string) => boolean;
}

const EMPTY_FAVOURITES: UserFavourites = {
  subtitles: [],
  colours: [],
  effects: [],
};

/**
 * Zustand store synced directly with `GET/PATCH /api/users/me/favourites`.
 * Performs optimistic updates with rollback on API error.
 */
export const useFavouritesStore = create<FavouritesStoreState>((set, get) => ({
  favourites: EMPTY_FAVOURITES,
  loaded: false,

  load: async () => {
    try {
      const favourites = await getUserFavourites();
      set({ favourites, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  isFavourited: (section, itemId) =>
    get().favourites[section].includes(itemId),

  toggle: async (section, itemId) => {
    const prev = get().favourites;
    const exists = prev[section].includes(itemId);
    const nextList = exists
      ? prev[section].filter((id) => id !== itemId)
      : [...prev[section], itemId];

    // Optimistic update
    set({ favourites: { ...prev, [section]: nextList } });

    try {
      const updated = await toggleUserFavourite(section, itemId, !exists);
      set({ favourites: updated });
    } catch {
      // Roll back cleanly on failure
      set({ favourites: prev });
    }
  },
}));
