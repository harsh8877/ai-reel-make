"use client";

import { create } from "zustand";
import type {
  ColourGrading,
  ColourPresetId,
  EditDoc,
  EffectItem,
  SubtitleStyleConfig,
  WordCue,
} from "@/types/edit-doc";
import { clamp } from "@/lib/format";

export const EDITOR_FPS = 30 as const;
const MAX_HISTORY = 50;

export const COLOUR_PRESETS: Record<
  ColourPresetId,
  { label: string; values: Omit<ColourGrading, "preset" | "strength"> }
> = {
  natural: {
    label: "Natural",
    values: { brightness: 100, contrast: 100, saturation: 100, temperature: 0, exposure: 0 },
  },
  warm: {
    label: "Warm",
    values: { brightness: 104, contrast: 108, saturation: 118, temperature: 24, exposure: 4 },
  },
  cool: {
    label: "Cool",
    values: { brightness: 99, contrast: 112, saturation: 104, temperature: -24, exposure: 0 },
  },
  mono: {
    label: "Mono",
    values: { brightness: 102, contrast: 128, saturation: 0, temperature: 0, exposure: 2 },
  },
  cinematic: {
    label: "Cinematic",
    values: { brightness: 96, contrast: 120, saturation: 90, temperature: 10, exposure: -4 },
  },
};

function cloneDoc(doc: EditDoc): EditDoc {
  return structuredClone(doc);
}

/**
 * Generates realistic frame-timed WordCue entries from a hook quote sentence.
 */
export function buildWordsFromQuote(quote: string, startFrame = 15, framesPerWord = 14): WordCue[] {
  const tokens = quote
    .replace(/[“”"]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  return tokens.map((text, idx) => {
    const from = startFrame + idx * framesPerWord;
    return {
      text,
      from,
      to: from + framesPerWord - 1,
    };
  });
}

export function createInitialEditDoc(params: {
  clipId: string;
  durationSec: number;
  hookQuote: string;
  subtitlePreset?: SubtitleStyleConfig["preset"];
}): EditDoc {
  const totalFrames = Math.max(90, Math.round(params.durationSec * EDITOR_FPS));
  // Keep default editable timeline snappy (~12s-15s preview or real duration capped cleanly at 1800 frames / 60s)
  const clampedTotal = Math.min(totalFrames, 1800);
  const words = buildWordsFromQuote(
    params.hookQuote,
    18,
    Math.max(11, Math.min(18, Math.floor((clampedTotal - 60) / Math.max(6, params.hookQuote.split(/\s+/).length))))
  );

  return {
    clipId: params.clipId,
    fps: EDITOR_FPS,
    trim: { from: 0, to: clampedTotal },
    words,
    subtitleStyle: {
      preset: params.subtitlePreset ?? "gradient",
      fontSize: 64,
      accentColor: "#FF7A45",
      textColor: "#F4F4F6",
      positionY: 70,
      uppercase: params.subtitlePreset === "bold-pop",
    },
    effects: [
      {
        id: "fx-punch-intro",
        type: "punch-zoom",
        from: 12,
        to: Math.min(90, clampedTotal),
        params: { scale: 1.18 },
      },
      {
        id: "fx-progress-full",
        type: "progress-bar",
        from: 0,
        to: clampedTotal,
        params: { height: 14, color: "#FF7A45" },
      },
    ],
    colour: {
      ...COLOUR_PRESETS.natural.values,
      strength: 100,
      preset: "natural",
    },
  };
}

interface EditDocStoreState {
  doc: EditDoc | null;
  totalFrames: number;
  past: EditDoc[];
  future: EditDoc[];
  currentFrame: number;
  isPlaying: boolean;

  initDoc: (doc: EditDoc) => void;
  setCurrentFrame: (frame: number) => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlaying: () => void;

  /** Core history-aware updater */
  mutateDoc: (updater: (draft: EditDoc) => EditDoc) => void;

  setTrim: (from: number, to: number) => void;
  updateWord: (index: number, patch: Partial<WordCue>) => void;
  addWord: (text: string) => void;
  removeWord: (index: number) => void;
  updateSubtitleStyle: (patch: Partial<SubtitleStyleConfig>) => void;
  addEffect: (effect: EffectItem) => void;
  updateEffect: (id: string, patch: Partial<EffectItem>) => void;
  removeEffect: (id: string) => void;
  updateColour: (patch: Partial<ColourGrading>) => void;
  applyColourPreset: (preset: ColourPresetId) => void;

  undo: () => void;
  redo: () => void;
  resetAll: (fallbackDoc: EditDoc) => void;
}

export const useEditDocStore = create<EditDocStoreState>((set, get) => ({
  doc: null,
  totalFrames: 300,
  past: [],
  future: [],
  currentFrame: 0,
  isPlaying: false,

  initDoc: (doc) => {
    set({
      doc: cloneDoc(doc),
      totalFrames: Math.max(90, doc.trim.to),
      past: [],
      future: [],
      currentFrame: doc.trim.from,
      isPlaying: false,
    });
  },

  setCurrentFrame: (frame) => {
    const total = get().totalFrames;
    set({ currentFrame: clamp(Math.round(frame), 0, Math.max(0, total - 1)) });
  },

  setIsPlaying: (playing) => set({ isPlaying: playing }),

  togglePlaying: () => set((s) => ({ isPlaying: !s.isPlaying })),

  mutateDoc: (updater) => {
    const current = get().doc;
    if (!current) return;
    const prevSnapshot = cloneDoc(current);
    const nextDoc = updater(cloneDoc(current));
    set((state) => ({
      doc: nextDoc,
      past: [...state.past, prevSnapshot].slice(-MAX_HISTORY),
      future: [],
    }));
  },

  setTrim: (from, to) => {
    const total = get().totalFrames;
    const safeFrom = clamp(Math.round(from), 0, Math.max(0, total - 15));
    const safeTo = clamp(Math.round(to), safeFrom + 15, total);
    get().mutateDoc((draft) => ({
      ...draft,
      trim: { from: safeFrom, to: safeTo },
    }));
  },

  updateWord: (index, patch) => {
    const total = get().totalFrames;
    get().mutateDoc((draft) => ({
      ...draft,
      words: draft.words.map((w, i) => {
        if (i !== index) return w;
        const nextFrom = patch.from !== undefined ? clamp(Math.round(patch.from), 0, total - 2) : w.from;
        const nextTo = patch.to !== undefined ? clamp(Math.round(patch.to), nextFrom + 2, total) : w.to;
        return {
          text: patch.text ?? w.text,
          from: nextFrom,
          to: nextTo,
        };
      }),
    }));
  },

  addWord: (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const total = get().totalFrames;
    get().mutateDoc((draft) => {
      const last = draft.words[draft.words.length - 1];
      const from = last ? Math.min(last.to + 2, total - 16) : 0;
      const to = Math.min(from + 14, total);
      return {
        ...draft,
        words: [...draft.words, { text: trimmed, from, to }],
      };
    });
  },

  removeWord: (index) => {
    get().mutateDoc((draft) => ({
      ...draft,
      words: draft.words.filter((_, i) => i !== index),
    }));
  },

  updateSubtitleStyle: (patch) => {
    get().mutateDoc((draft) => ({
      ...draft,
      subtitleStyle: {
        ...draft.subtitleStyle,
        ...patch,
      },
    }));
  },

  addEffect: (effect) => {
    const total = get().totalFrames;
    const from = clamp(Math.round(effect.from), 0, total - 10);
    const to = clamp(Math.round(effect.to), from + 10, total);
    get().mutateDoc((draft) => ({
      ...draft,
      effects: [...draft.effects, { ...effect, from, to }],
    }));
  },

  updateEffect: (id, patch) => {
    const total = get().totalFrames;
    get().mutateDoc((draft) => ({
      ...draft,
      effects: draft.effects.map((fx) => {
        if (fx.id !== id) return fx;
        const nextFrom = patch.from !== undefined ? clamp(Math.round(patch.from), 0, total - 5) : fx.from;
        const nextTo = patch.to !== undefined ? clamp(Math.round(patch.to), nextFrom + 5, total) : fx.to;
        return {
          ...fx,
          ...patch,
          from: nextFrom,
          to: nextTo,
          params: patch.params ? { ...fx.params, ...patch.params } : fx.params,
        };
      }),
    }));
  },

  removeEffect: (id) => {
    get().mutateDoc((draft) => ({
      ...draft,
      effects: draft.effects.filter((fx) => fx.id !== id),
    }));
  },

  updateColour: (patch) => {
    get().mutateDoc((draft) => ({
      ...draft,
      colour: {
        ...draft.colour,
        ...patch,
      },
    }));
  },

  applyColourPreset: (preset) => {
    const spec = COLOUR_PRESETS[preset];
    get().mutateDoc((draft) => ({
      ...draft,
      colour: {
        ...spec.values,
        strength: preset === "natural" ? 100 : draft.colour.strength > 0 ? draft.colour.strength : 100,
        preset,
      },
    }));
  },

  undo: () => {
    const { past, doc, future } = get();
    if (!doc || past.length === 0) return;
    const previous = past[past.length - 1];
    if (!previous) return;
    set({
      doc: cloneDoc(previous),
      past: past.slice(0, -1),
      future: [cloneDoc(doc), ...future].slice(0, MAX_HISTORY),
    });
  },

  redo: () => {
    const { past, doc, future } = get();
    if (!doc || future.length === 0) return;
    const next = future[0];
    if (!next) return;
    set({
      doc: cloneDoc(next),
      past: [...past, cloneDoc(doc)].slice(-MAX_HISTORY),
      future: future.slice(1),
    });
  },

  resetAll: (fallbackDoc) => {
    get().mutateDoc(() => cloneDoc(fallbackDoc));
  },
}));
