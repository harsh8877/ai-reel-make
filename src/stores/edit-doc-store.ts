"use client";

import { create } from "zustand";
import type {
  AudioMixConfig,
  AudioTrackItem,
  ColourGrading,
  ColourPresetId,
  CoverConfig,
  CropConfig,
  EditDoc,
  EffectItem,
  EffectType,
  ElementOverlayItem,
  ImageOverlayItem,
  MarkerItem,
  SegmentItem,
  SubtitleStyleConfig,
  WordCue,
} from "@/types/edit-doc";

export const DEFAULT_COVER_CONFIG: CoverConfig = {
  frame: 0,
  headline: "",
  textColor: "#FFFFFF",
  accentColor: "#FF7A45",
  positionY: 72,
  scrimOpacity: 0.45,
};
import { DEFAULT_CROP_CONFIG } from "@/lib/crop-math";
import {
  appendLayersToOrder,
  getOrderedLayers,
  moveElementLayerRelativeToImages,
  removeLayersFromOrder,
} from "@/lib/layer-order";
import { clamp } from "@/lib/format";

/**
 * Returns the ordered kept playback segments for an EditDoc (falls back to `[doc.trim]`).
 */
export function getEffectiveSegments(doc: EditDoc): SegmentItem[] {
  if (doc.segments && doc.segments.length > 0) {
    return [...doc.segments].sort((a, b) => a.from - b.from);
  }
  return [{ id: `seg-${doc.clipId}-0`, from: doc.trim.from, to: doc.trim.to }];
}

/**
 * Subtracts a list of `[from, to]` cut intervals from existing kept segments.
 */
function subtractRanges(
  segments: SegmentItem[],
  cuts: Array<{ from: number; to: number }>
): SegmentItem[] {
  let current = segments.map((s) => ({ ...s })).sort((a, b) => a.from - b.from);
  const sortedCuts = [...cuts].sort((a, b) => a.from - b.from);

  for (const cut of sortedCuts) {
    const next: SegmentItem[] = [];
    for (const seg of current) {
      // No overlap
      if (cut.to <= seg.from || cut.from >= seg.to) {
        next.push(seg);
        continue;
      }
      // Left remainder
      if (cut.from - seg.from >= 4) {
        next.push({ id: `${seg.id}-l-${cut.from}`, from: seg.from, to: cut.from });
      }
      // Right remainder
      if (seg.to - cut.to >= 4) {
        next.push({ id: `${seg.id}-r-${cut.to}`, from: cut.to, to: seg.to });
      }
    }
    current = next;
  }

  return current.length > 0 ? current : segments;
}

export const EDITOR_FPS = 30 as const;
const MAX_HISTORY = 50;

import { COLOUR_PRESETS_MAP } from "@/lib/colour-registry";

export const COLOUR_PRESETS = COLOUR_PRESETS_MAP;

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
  selectedSegmentId: string | null;
  timelineZoom: number;
  loopEnabled: boolean;
  loopSelection: { from: number; to: number } | null;

  initDoc: (doc: EditDoc) => void;
  setCurrentFrame: (frame: number) => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setSelectedSegmentId: (id: string | null) => void;
  setTimelineZoom: (zoom: number) => void;
  setLoopEnabled: (enabled: boolean) => void;
  setLoopSelection: (range: { from: number; to: number } | null) => void;

  /** Core history-aware updater */
  mutateDoc: (updater: (draft: EditDoc) => EditDoc) => void;

  setTrim: (from: number, to: number) => void;
  splitAtFrame: (frame: number) => boolean;
  deleteSegment: (segmentId: string) => boolean;
  applyDetectedCuts: (cuts: Array<{ from: number; to: number; kind: "pause" | "filler" }>) => void;
  addMarker: (frame: number, label: string, color?: string) => void;
  removeMarker: (id: string) => void;
  updateCrop: (patch: Partial<CropConfig>) => void;
  addAudioTrack: (track: AudioTrackItem) => void;
  updateAudioTrack: (id: string, patch: Partial<AudioTrackItem>) => void;
  removeAudioTrack: (id: string) => void;
  addImageOverlay: (overlay: ImageOverlayItem) => void;
  updateImageOverlay: (id: string, patch: Partial<ImageOverlayItem>) => void;
  removeImageOverlay: (id: string) => void;
  addElement: (element: ElementOverlayItem) => void;
  updateElement: (id: string, patch: Partial<ElementOverlayItem>) => void;
  removeElement: (id: string) => void;
  moveElementLayer: (id: string, direction: "up" | "down") => void;
  moveCanvasLayer: (layerKey: string, direction: "up" | "down") => void;
  updateAudioMix: (patch: Partial<AudioMixConfig>) => void;
  updateCover: (patch: Partial<CoverConfig>) => void;
  updateWord: (index: number, patch: Partial<WordCue>) => void;
  addWord: (text: string) => void;
  removeWord: (index: number) => void;
  updateSubtitleStyle: (patch: Partial<SubtitleStyleConfig>) => void;
  addEffect: (effect: EffectItem) => void;
  updateEffect: (id: string, patch: Partial<EffectItem>) => void;
  removeEffect: (id: string) => void;
  updateColour: (patch: Partial<ColourGrading>) => void;
  applyColourPreset: (preset: ColourPresetId) => void;
  applySkill: (skill: {
    id: string;
    colourPreset: ColourPresetId;
    effects: EffectType[];
  }) => void;
  clearSkill: () => void;
  applyCustomSkill: (skill: {
    baseSkillId?: string | null;
    effects?: EffectItem[];
    colour?: Partial<ColourGrading>;
    subtitleStyle?: Partial<SubtitleStyleConfig>;
    audioMix?: Partial<AudioMixConfig>;
  }) => void;
  applyTransliteration: (params: {
    words: WordCue[];
    bilingualWords?: WordCue[];
    scriptMode: "original" | "hinglish" | "gujlish";
    emphasisWords?: string[];
  }) => void;
  addBrollOverlays: (items: ImageOverlayItem[]) => void;
  addAudioTracks: (tracks: AudioTrackItem[]) => void;
  snapEffectsToBeats: (beatFrames: number[]) => number;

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
  selectedSegmentId: null,
  timelineZoom: 1,
  loopEnabled: false,
  loopSelection: null,

  initDoc: (doc) => {
    const segments = getEffectiveSegments(doc);
    set({
      doc: { ...cloneDoc(doc), segments, markers: doc.markers ?? [] },
      totalFrames: Math.max(90, doc.trim.to),
      past: [],
      future: [],
      currentFrame: doc.trim.from,
      isPlaying: false,
      selectedSegmentId: segments[0]?.id ?? null,
      timelineZoom: 1,
      loopEnabled: false,
      loopSelection: null,
    });
  },

  setCurrentFrame: (frame) => {
    const total = get().totalFrames;
    set({ currentFrame: clamp(Math.round(frame), 0, Math.max(0, total - 1)) });
  },

  setIsPlaying: (playing) => set({ isPlaying: playing }),

  togglePlaying: () => set((s) => ({ isPlaying: !s.isPlaying })),

  setSelectedSegmentId: (id) => set({ selectedSegmentId: id }),

  setTimelineZoom: (zoom) => set({ timelineZoom: clamp(zoom, 1, 6) }),

  setLoopEnabled: (enabled) => set({ loopEnabled: enabled }),

  setLoopSelection: (range) => set({ loopSelection: range }),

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

  splitAtFrame: (frame) => {
    const doc = get().doc;
    if (!doc) return false;
    const segments = getEffectiveSegments(doc);
    const targetIdx = segments.findIndex((s) => frame >= s.from + 6 && frame <= s.to - 6);
    if (targetIdx === -1) return false;

    const target = segments[targetIdx]!;
    const left: SegmentItem = { id: `seg-${Date.now()}-a`, from: target.from, to: frame };
    const right: SegmentItem = { id: `seg-${Date.now()}-b`, from: frame, to: target.to };

    get().mutateDoc((draft) => {
      const nextSegments = [...getEffectiveSegments(draft)];
      nextSegments.splice(targetIdx, 1, left, right);
      return { ...draft, segments: nextSegments };
    });

    set({ selectedSegmentId: right.id });
    return true;
  },

  deleteSegment: (segmentId) => {
    const doc = get().doc;
    if (!doc) return false;
    const segments = getEffectiveSegments(doc);
    if (segments.length <= 1) return false;

    const nextSegments = segments.filter((s) => s.id !== segmentId);
    if (nextSegments.length === segments.length) return false;

    get().mutateDoc((draft) => ({
      ...draft,
      segments: nextSegments,
      trim: {
        from: nextSegments[0]!.from,
        to: nextSegments[nextSegments.length - 1]!.to,
      },
    }));

    set({ selectedSegmentId: nextSegments[0]?.id ?? null });
    return true;
  },

  applyDetectedCuts: (cuts) => {
    if (cuts.length === 0) return;
    get().mutateDoc((draft) => {
      const currentSegments = getEffectiveSegments(draft);
      const nextSegments = subtractRanges(currentSegments, cuts);

      // Remove word cues overlapping removed filler ranges
      const fillerCuts = cuts.filter((c) => c.kind === "filler");
      const nextWords = draft.words.filter(
        (w) => !fillerCuts.some((c) => w.from >= c.from && w.to <= c.to)
      );

      return {
        ...draft,
        segments: nextSegments,
        trim: {
          from: nextSegments[0]!.from,
          to: nextSegments[nextSegments.length - 1]!.to,
        },
        words: nextWords,
      };
    });
  },

  addMarker: (frame, label, color = "#FBBF24") => {
    const cleanLabel = label.trim() || `Marker ${frame}f`;
    const total = get().totalFrames;
    const marker: MarkerItem = {
      id: `m-${Date.now()}`,
      frame: clamp(Math.round(frame), 0, Math.max(0, total - 1)),
      label: cleanLabel.slice(0, 60),
      color,
    };
    get().mutateDoc((draft) => ({
      ...draft,
      markers: [...(draft.markers ?? []), marker].sort((a, b) => a.frame - b.frame),
    }));
  },

  removeMarker: (id) => {
    get().mutateDoc((draft) => ({
      ...draft,
      markers: (draft.markers ?? []).filter((m) => m.id !== id),
    }));
  },

  updateCrop: (patch) => {
    get().mutateDoc((draft) => ({
      ...draft,
      crop: {
        ...DEFAULT_CROP_CONFIG,
        ...(draft.crop ?? {}),
        ...patch,
      },
    }));
  },

  addAudioTrack: (track) => {
    const total = get().totalFrames;
    const from = clamp(Math.round(track.from), 0, Math.max(0, total - 10));
    const to = clamp(Math.round(track.to), from + 10, total);
    get().mutateDoc((draft) => ({
      ...draft,
      audioTracks: [...(draft.audioTracks ?? []), { ...track, from, to }],
    }));
  },

  updateAudioTrack: (id, patch) => {
    const total = get().totalFrames;
    get().mutateDoc((draft) => ({
      ...draft,
      audioTracks: (draft.audioTracks ?? []).map((t) => {
        if (t.id !== id) return t;
        const from = patch.from !== undefined ? clamp(Math.round(patch.from), 0, total - 10) : t.from;
        const to = patch.to !== undefined ? clamp(Math.round(patch.to), from + 10, total) : t.to;
        return { ...t, ...patch, from, to };
      }),
    }));
  },

  removeAudioTrack: (id) => {
    get().mutateDoc((draft) => ({
      ...draft,
      audioTracks: (draft.audioTracks ?? []).filter((t) => t.id !== id),
    }));
  },

  addImageOverlay: (overlay) => {
    const total = get().totalFrames;
    const from = clamp(Math.round(overlay.from), 0, Math.max(0, total - 10));
    const to = clamp(Math.round(overlay.to), from + 10, total);
    get().mutateDoc((draft) => {
      const layerOrder = appendLayersToOrder(draft, [`img:${overlay.id}`]);
      return {
        ...draft,
        imageOverlays: [...(draft.imageOverlays ?? []), { ...overlay, from, to }],
        layerOrder,
      };
    });
  },

  updateImageOverlay: (id, patch) => {
    const total = get().totalFrames;
    get().mutateDoc((draft) => ({
      ...draft,
      imageOverlays: (draft.imageOverlays ?? []).map((img) => {
        if (img.id !== id) return img;
        const from = patch.from !== undefined ? clamp(Math.round(patch.from), 0, total - 10) : img.from;
        const to = patch.to !== undefined ? clamp(Math.round(patch.to), from + 10, total) : img.to;
        return { ...img, ...patch, from, to };
      }),
    }));
  },

  removeImageOverlay: (id) => {
    get().mutateDoc((draft) => ({
      ...draft,
      imageOverlays: (draft.imageOverlays ?? []).filter((img) => img.id !== id),
      layerOrder: removeLayersFromOrder(draft, [`img:${id}`]),
    }));
  },

  addElement: (element) => {
    const total = get().totalFrames;
    const from = clamp(Math.round(element.from), 0, Math.max(0, total - 10));
    const to = clamp(Math.round(element.to), from + 10, total);
    get().mutateDoc((draft) => {
      const layerOrder = appendLayersToOrder(draft, [`el:${element.id}`]);
      return {
        ...draft,
        elements: [...(draft.elements ?? []), { ...element, from, to }],
        layerOrder,
      };
    });
  },

  updateElement: (id, patch) => {
    const total = get().totalFrames;
    get().mutateDoc((draft) => {
      const nextElements = (draft.elements ?? []).map((el) => {
        if (el.id !== id) return el;
        const from = patch.from !== undefined ? clamp(Math.round(patch.from), 0, total - 10) : el.from;
        const to = patch.to !== undefined ? clamp(Math.round(patch.to), from + 10, total) : el.to;
        return { ...el, ...patch, from, to };
      });
      const layerOrder = patch.layer
        ? moveElementLayerRelativeToImages(draft, id, patch.layer)
        : draft.layerOrder;
      return {
        ...draft,
        elements: nextElements,
        layerOrder,
      };
    });
  },

  removeElement: (id) => {
    get().mutateDoc((draft) => ({
      ...draft,
      elements: (draft.elements ?? []).filter((el) => el.id !== id),
      layerOrder: removeLayersFromOrder(draft, [`el:${id}`]),
    }));
  },

  moveElementLayer: (id, direction) => {
    get().moveCanvasLayer(`el:${id}`, direction);
  },

  moveCanvasLayer: (layerKey, direction) => {
    get().mutateDoc((draft) => {
      const ordered = getOrderedLayers(draft).map((item) => item.key);
      const idx = ordered.indexOf(layerKey);
      if (idx === -1) return draft;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= ordered.length) return draft;
      const [moved] = ordered.splice(idx, 1);
      if (!moved) return draft;
      ordered.splice(targetIdx, 0, moved);
      return { ...draft, layerOrder: ordered };
    });
  },

  updateAudioMix: (patch) => {
    get().mutateDoc((draft) => ({
      ...draft,
      audioMix: {
        speechVolume: draft.audioMix?.speechVolume ?? 1,
        targetLufs: draft.audioMix?.targetLufs ?? -14,
        ...patch,
      },
    }));
  },

  updateCover: (patch) => {
    get().mutateDoc((draft) => ({
      ...draft,
      cover: {
        ...DEFAULT_COVER_CONFIG,
        ...(draft.cover ?? {}),
        ...patch,
      },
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
    get().mutateDoc((draft) => {
      const layerOrder = appendLayersToOrder(draft, [`fx:${effect.id}`]);
      return {
        ...draft,
        effects: [...draft.effects, { ...effect, from, to }],
        layerOrder,
      };
    });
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
      layerOrder: removeLayersFromOrder(draft, [`fx:${id}`]),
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

  applySkill: (skill) => {
    const total = get().totalFrames;
    const spec = COLOUR_PRESETS[skill.colourPreset] ?? COLOUR_PRESETS.natural;
    get().mutateDoc((draft) => {
      // Remove any previously applied skill-scoped effects so switching skills stays clean
      const removedSkillKeys = draft.effects
        .filter((fx) => fx.id.startsWith("fx-skill-"))
        .map((fx) => `fx:${fx.id}`);
      const nonSkillEffects = draft.effects.filter((fx) => !fx.id.startsWith("fx-skill-"));
      const skillEffects: EffectItem[] = skill.effects.map((type, idx) => ({
        id: `fx-skill-${skill.id}-${type}-${idx}`,
        type,
        from: draft.trim.from,
        to: Math.max(draft.trim.from + 10, Math.min(draft.trim.to, total)),
        params: {},
      }));
      const baseDraft = {
        ...draft,
        effects: nonSkillEffects,
        layerOrder: removeLayersFromOrder(draft, removedSkillKeys),
      };
      const layerOrder = appendLayersToOrder(
        baseDraft,
        skillEffects.map((fx) => `fx:${fx.id}`)
      );
      return {
        ...draft,
        skillOverlay: skill.id,
        colour: {
          ...spec.values,
          strength: 85,
          preset: skill.colourPreset,
        },
        effects: [...nonSkillEffects, ...skillEffects],
        layerOrder,
      };
    });
  },

  clearSkill: () => {
    get().mutateDoc((draft) => {
      const removedKeys = [
        ...draft.effects
          .filter((fx) => fx.id.startsWith("fx-skill-"))
          .map((fx) => `fx:${fx.id}`),
        "sys:skill",
      ];
      return {
        ...draft,
        skillOverlay: null,
        effects: draft.effects.filter((fx) => !fx.id.startsWith("fx-skill-")),
        layerOrder: removeLayersFromOrder(draft, removedKeys),
        colour: {
          ...COLOUR_PRESETS.natural.values,
          strength: 100,
          preset: "natural",
        },
      };
    });
  },

  applyCustomSkill: (skill) => {
    get().mutateDoc((draft) => {
      const nextEffects = Array.isArray(skill.effects)
        ? skill.effects.map((fx, idx) => ({
            ...fx,
            id: `fx-custom-${Date.now()}-${idx}`,
            from: clamp(fx.from, 0, Math.max(0, draft.trim.to - 10)),
            to: clamp(fx.to, 10, draft.trim.to),
          }))
        : null;
      let nextLayerOrder = draft.layerOrder;
      if (nextEffects) {
        const cleaned = {
          ...draft,
          effects: [],
          layerOrder: removeLayersFromOrder(
            draft,
            draft.effects.map((fx) => `fx:${fx.id}`)
          ),
        };
        nextLayerOrder = appendLayersToOrder(
          cleaned,
          nextEffects.map((fx) => `fx:${fx.id}`)
        );
      }
      return {
        ...draft,
        skillOverlay: skill.baseSkillId ?? null,
        ...(skill.colour
          ? {
              colour: {
                ...draft.colour,
                ...skill.colour,
              },
            }
          : {}),
        ...(skill.subtitleStyle
          ? {
              subtitleStyle: {
                ...draft.subtitleStyle,
                ...skill.subtitleStyle,
              },
            }
          : {}),
        ...(skill.audioMix
          ? {
              audioMix: {
                speechVolume: draft.audioMix?.speechVolume ?? 1,
                targetLufs: draft.audioMix?.targetLufs ?? -14,
                ...skill.audioMix,
              },
            }
          : {}),
        ...(nextEffects
          ? {
              effects: nextEffects,
              layerOrder: nextLayerOrder,
            }
          : {}),
      };
    });
  },

  applyTransliteration: ({ words, bilingualWords, scriptMode, emphasisWords }) => {
    get().mutateDoc((draft) => ({
      ...draft,
      words,
      ...(bilingualWords ? { bilingualWords } : {}),
      subtitleStyle: {
        ...draft.subtitleStyle,
        scriptMode,
        ...(bilingualWords?.length ? { bilingualEnabled: true } : {}),
        ...(emphasisWords ? { emphasisWords } : {}),
      },
    }));
  },

  addBrollOverlays: (items) => {
    get().mutateDoc((draft) => {
      const layerOrder = appendLayersToOrder(
        draft,
        items.map((item) => `img:${item.id}`)
      );
      return {
        ...draft,
        imageOverlays: [...(draft.imageOverlays ?? []), ...items],
        layerOrder,
      };
    });
  },

  addAudioTracks: (tracks) => {
    get().mutateDoc((draft) => ({
      ...draft,
      audioTracks: [...(draft.audioTracks ?? []), ...tracks],
    }));
  },

  snapEffectsToBeats: (beatFrames) => {
    if (beatFrames.length === 0) return 0;
    let snappedCount = 0;
    const findNearest = (target: number) => {
      let best = beatFrames[0]!;
      let bestDist = Math.abs(target - best);
      for (const b of beatFrames) {
        const d = Math.abs(target - b);
        if (d < bestDist) {
          best = b;
          bestDist = d;
        }
      }
      return best;
    };

    get().mutateDoc((draft) => {
      const nextEffects = draft.effects.map((fx) => {
        if (
          fx.type === "punch-zoom" ||
          fx.type === "flash-transition" ||
          fx.type === "shake-impact" ||
          fx.type === "whip-pan-left" ||
          fx.type === "whip-pan-right"
        ) {
          const dur = Math.max(8, fx.to - fx.from);
          const snappedFrom = findNearest(fx.from);
          snappedCount += 1;
          return {
            ...fx,
            from: clamp(snappedFrom, 0, Math.max(0, draft.trim.to - 8)),
            to: clamp(snappedFrom + dur, 8, draft.trim.to),
          };
        }
        return fx;
      });

      // Add subtle beat markers for visual snapping on timeline (max 16)
      const nonBeatMarkers = (draft.markers ?? []).filter((m) => !m.id.startsWith("beat-"));
      const beatMarkers: MarkerItem[] = beatFrames.slice(0, 16).map((frame, idx) => ({
        id: `beat-${idx}-${frame}`,
        frame,
        label: `Beat ${idx + 1}`,
        color: "#60A5FA",
      }));

      return {
        ...draft,
        effects: nextEffects,
        markers: [...nonBeatMarkers, ...beatMarkers],
      };
    });

    return snappedCount;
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
