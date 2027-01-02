import type { EditDoc } from "@/types/edit-doc";

export interface LayerDescriptor {
  key: string;
  label: string;
  badge: string;
  kind: "subtitle" | "brand" | "subject" | "element" | "image" | "effect" | "hud" | "skill";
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

  if (doc.bgRemoval?.transparentVideoUrl) {
    list.push({
      key: "sys:subject",
      label: "Video Subject Cutout",
      badge: "Subject",
      kind: "subject",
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
      if (desc.key === "sys:subject") {
        // When a transparent subject cutout appears on a doc whose saved layerOrder
        // did not list it yet, place it right behind subtitles/logo and strictly IN FRONT
        // of all overlays (el:/img:/fx:) instead of appending behind existing shapes.
        const firstOverlayIdx = ordered.findIndex(
          (item) =>
            isOverlayLayerKey(item.key) ||
            item.key === "sys:hud" ||
            item.key === "sys:skill"
        );
        if (firstOverlayIdx >= 0) {
          ordered.splice(firstOverlayIdx, 0, desc);
        } else {
          ordered.push(desc);
        }
      } else {
        ordered.push(desc);
      }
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

function isOverlayLayerKey(key: string): boolean {
  return key.startsWith("el:") || key.startsWith("img:") || key.startsWith("fx:");
}

/**
 * Locks in current layer order and appends newly added overlay keys strictly
 * BEHIND all existing overlay layers (#1 stays on top, #2 behind #1, #3 behind #1 & #2, etc.),
 * regardless of whether items are elements, images/B-roll, or effects.
 * Call this on `doc` BEFORE pushing the new item(s) into their collection array.
 */
export function appendLayersToOrder(doc: EditDoc, newKeys: string[]): string[] {
  const uniqueNew = Array.from(new Set(newKeys.filter(Boolean)));
  if (uniqueNew.length === 0) {
    return getOrderedLayers(doc).map((l) => l.key);
  }

  const newSet = new Set(uniqueNew);
  const current = getOrderedLayers(doc)
    .map((l) => l.key)
    .filter((k) => !newSet.has(k));

  let lastOverlayIdx = -1;
  for (let i = 0; i < current.length; i++) {
    if (isOverlayLayerKey(current[i]!)) {
      lastOverlayIdx = i;
    }
  }

  let insertIdx: number;
  if (lastOverlayIdx >= 0) {
    insertIdx = lastOverlayIdx + 1;
  } else {
    const hudOrSkillIdx = current.findIndex((k) => k === "sys:hud" || k === "sys:skill");
    insertIdx = hudOrSkillIdx >= 0 ? hudOrSkillIdx : current.length;
  }

  const next = [...current];
  next.splice(insertIdx, 0, ...uniqueNew);
  return next;
}

/**
 * Removes deleted layer keys from an explicit `doc.layerOrder` array.
 */
export function removeLayersFromOrder(
  doc: EditDoc,
  removedKeys: string[]
): string[] | undefined {
  if (!doc.layerOrder || doc.layerOrder.length === 0 || removedKeys.length === 0) {
    return doc.layerOrder;
  }
  const removed = new Set(removedKeys);
  return doc.layerOrder.filter((k) => !removed.has(k));
}

/**
 * Places `sys:subject` (the transparent bottle/person cutout) right behind
 * captions/logo and strictly in front of existing overlays (`el:`, `img:`, `fx:`)
 * so shapes placed behind it appear behind the subject while captions stay on top.
 */
export function insertSubjectLayerInOrder(doc: EditDoc): string[] {
  const current = getOrderedLayers(doc)
    .map((l) => l.key)
    .filter((k) => k !== "sys:subject");

  const firstOverlayIdx = current.findIndex(
    (k) => isOverlayLayerKey(k) || k === "sys:hud" || k === "sys:skill"
  );
  const insertIdx = firstOverlayIdx >= 0 ? firstOverlayIdx : current.length;
  const next = [...current];
  next.splice(insertIdx, 0, "sys:subject");
  return next;
}

/**
 * Moves an element layer behind or in front of image overlays (or other overlays
 * when no image overlays exist) inside the unified global layer order.
 */
export function moveElementLayerRelativeToImages(
  doc: EditDoc,
  elementId: string,
  position: "behind" | "front"
): string[] {
  const key = `el:${elementId}`;
  const current = getOrderedLayers(doc)
    .map((l) => l.key)
    .filter((k) => k !== key);

  if (position === "behind") {
    let targetIdx = -1;
    for (let i = 0; i < current.length; i++) {
      if (current[i]!.startsWith("img:")) targetIdx = i;
    }
    if (targetIdx === -1) {
      for (let i = 0; i < current.length; i++) {
        if (isOverlayLayerKey(current[i]!)) targetIdx = i;
      }
    }
    if (targetIdx >= 0) {
      current.splice(targetIdx + 1, 0, key);
    } else {
      const hudOrSkillIdx = current.findIndex((k) => k === "sys:hud" || k === "sys:skill");
      current.splice(hudOrSkillIdx >= 0 ? hudOrSkillIdx : current.length, 0, key);
    }
    return current;
  }

  let frontIdx = current.findIndex((k) => k.startsWith("img:"));
  if (frontIdx === -1) {
    frontIdx = current.findIndex((k) => isOverlayLayerKey(k));
  }
  if (frontIdx >= 0) {
    current.splice(frontIdx, 0, key);
  } else {
    const hudOrSkillIdx = current.findIndex((k) => k === "sys:hud" || k === "sys:skill");
    current.splice(hudOrSkillIdx >= 0 ? hudOrSkillIdx : current.length, 0, key);
  }
  return current;
}
