import type { EditDoc } from "@/types/edit-doc";

export interface LayerDescriptor {
  key: string;
  label: string;
  badge: string;
  kind: "subtitle" | "brand" | "element" | "image" | "effect" | "hud" | "skill";
  from?: number;
}

/**
 * Returns every active visual layer on the canvas in default front-to-back order.
 * Index 0 is the topmost layer (#1), index 1 is behind #1 (#2), etc.
 */
export function buildDefaultLayerDescriptors(doc: EditDoc): LayerDescriptor[] {
  const list: LayerDescriptor[] = [];

  if (doc.brandOverlay?.logoUrl) {
    list.push({
      key: "sys:brand-logo",
      label: "Brand Logo",
      badge: "Logo",
      kind: "brand",
    });
  }

  if (doc.words.length > 0) {
    list.push({
      key: "sys:subtitles",
      label: "Subtitles",
      badge: "Subs",
      kind: "subtitle",
    });
  }

  for (const el of doc.elements ?? []) {
    list.push({
      key: `el:${el.id}`,
      label: el.name,
      badge: el.kind,
      kind: "element",
      from: el.from,
    });
  }

  for (const img of doc.imageOverlays ?? []) {
    list.push({
      key: `img:${img.id}`,
      label: img.name,
      badge: img.brollLabel ? "B-Roll" : "Image",
      kind: "image",
      from: img.from,
    });
  }

  for (const fx of doc.effects ?? []) {
    list.push({
      key: `fx:${fx.id}`,
      label: fx.type.replace(/-/g, " "),
      badge: "FX",
      kind: "effect",
      from: fx.from,
    });
  }

  list.push({
    key: "sys:hud",
    label: "Title & Timecode HUD",
    badge: "HUD",
    kind: "hud",
  });

  if (doc.skillOverlay) {
    list.push({
      key: "sys:skill",
      label: `Skill: ${doc.skillOverlay}`,
      badge: "Skill",
      kind: "skill",
    });
  }

  return list;
}

/**
 * Merges persisted `doc.layerOrder` with current active canvas layers so
 * existing order is preserved and newly added items appear cleanly.
 */
export function getOrderedLayers(doc: EditDoc): LayerDescriptor[] {
  const defaults = buildDefaultLayerDescriptors(doc);
  const byKey = new Map(defaults.map((d) => [d.key, d]));
  const explicit = doc.layerOrder ?? [];

  if (explicit.length === 0) {
    return defaults;
  }

  const ordered: LayerDescriptor[] = [];
  const seen = new Set<string>();

  for (const key of explicit) {
    const desc = byKey.get(key);
    if (desc && !seen.has(key)) {
      ordered.push(desc);
      seen.add(key);
    }
  }

  for (const desc of defaults) {
    if (!seen.has(desc.key)) {
      ordered.push(desc);
      seen.add(desc.key);
    }
  }

  return ordered;
}

/**
 * Computes exact integer zIndex map for all active layers.
 * Layer #1 (index 0) gets 500, #2 gets 499, #3 gets 498, #4 gets 497...
 * Strictly above main video (0) and below watermark (550).
 */
export function buildLayerZIndexMap(doc: EditDoc): Map<string, number> {
  const ordered = getOrderedLayers(doc);
  const map = new Map<string, number>();
  ordered.forEach((item, index) => {
    map.set(item.key, Math.max(10, 500 - index));
  });
  return map;
}

export function getLayerZIndex(
  zMap: Map<string, number>,
  key: string,
  fallback: number
): number {
  return zMap.get(key) ?? fallback;
}
