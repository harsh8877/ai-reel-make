import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createPresignedReadUrl, uploadFileToR2 } from "../config/r2.js";
import { Asset } from "../models/Asset.js";
import type { AudioTrackItem, EditDoc } from "../types/edit-doc.js";
import { synthesizeSfxWav } from "../worker/ffmpeg.js";

type SfxKind = "whoosh" | "pop" | "riser";

const SFX_META: Record<SfxKind, { name: string; durationFrames: number; volume: number }> = {
  whoosh: { name: "Smart SFX: Whoosh", durationFrames: 14, volume: 0.55 },
  pop: { name: "Smart SFX: Pop", durationFrames: 6, volume: 0.65 },
  riser: { name: "Smart SFX: Hook Riser", durationFrames: 28, volume: 0.45 },
};

const TRANSITION_EFFECTS = new Set([
  "flash-transition",
  "whip-pan-left",
  "whip-pan-right",
  "dip-to-black",
  "dip-to-white",
  "iris-reveal",
  "slide-up-reveal",
  "rgb-split",
]);

const PUNCH_EFFECTS = new Set([
  "punch-zoom",
  "shake-impact",
  "zoom-out-reveal",
  "freeze-tint",
]);

async function getOrCreateSfxAsset(
  userId: string,
  kind: SfxKind,
  tempDir: string
): Promise<{ assetId: string; url?: string }> {
  const meta = SFX_META[kind];
  const existing = await Asset.findOne({
    userId,
    kind: "sfx",
    name: meta.name,
    uploaded: true,
  }).lean();

  if (existing) {
    const url = await createPresignedReadUrl(existing.r2Key, 3600).catch(() => undefined);
    return { assetId: existing._id.toString(), url };
  }

  const localPath = path.join(tempDir, `${kind}.wav`);
  await synthesizeSfxWav(kind, localPath);
  const stat = await fs.stat(localPath);
  const r2Key = `assets/${userId}/sfx/smart-${kind}-${crypto.randomUUID().slice(0, 8)}.wav`;

  await uploadFileToR2(localPath, r2Key, "audio/wav");

  const created = await Asset.create({
    userId,
    kind: "sfx",
    name: meta.name,
    fileName: `smart-${kind}.wav`,
    mimeType: "audio/wav",
    fileSizeBytes: Math.max(1, stat.size),
    durationSec: Number((meta.durationFrames / 30).toFixed(2)),
    r2Key,
    uploaded: true,
  });

  const url = await createPresignedReadUrl(r2Key, 3600).catch(() => undefined);
  return { assetId: created._id.toString(), url };
}

/**
 * Automatically places synthesized Whoosh / Pop / Riser SFX on hook opening and
 * effect transitions using real EditDoc frame timings. Zero external asset dependencies.
 */
export async function generateSmartSfxTracks(params: {
  userId: string;
  clipId: string;
  editDoc: EditDoc;
}): Promise<{ tracks: AudioTrackItem[]; placedCount: number }> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-sfx-${params.clipId}-`));
  try {
    const doc = params.editDoc;
    const placements: Array<{ kind: SfxKind; from: number }> = [];

    // 1. Opening hook riser
    placements.push({ kind: "riser", from: Math.max(0, doc.trim.from) });

    // 2. Effect transition & punch accents (dedupe close placements within 12 frames)
    const sortedEffects = [...doc.effects].sort((a, b) => a.from - b.from);
    for (const fx of sortedEffects) {
      let kind: SfxKind | null = null;
      if (TRANSITION_EFFECTS.has(fx.type)) kind = "whoosh";
      else if (PUNCH_EFFECTS.has(fx.type)) kind = "pop";
      if (!kind) continue;

      const targetFrom = Math.max(doc.trim.from, Math.min(fx.from, doc.trim.to - 6));
      const tooClose = placements.some(
        (p) => p.kind === kind && Math.abs(p.from - targetFrom) < 12
      );
      if (!tooClose && placements.length < 10) {
        placements.push({ kind, from: targetFrom });
      }
    }

    const assetCache = new Map<SfxKind, { assetId: string; url?: string }>();
    const tracks: AudioTrackItem[] = [];

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i]!;
      let asset = assetCache.get(p.kind);
      if (!asset) {
        asset = await getOrCreateSfxAsset(params.userId, p.kind, tempDir);
        assetCache.set(p.kind, asset);
      }

      const meta = SFX_META[p.kind];
      const to = Math.min(doc.trim.to, p.from + meta.durationFrames);
      if (to <= p.from) continue;

      tracks.push({
        id: `smart-sfx-${p.kind}-${Date.now()}-${i}`,
        assetId: asset.assetId,
        kind: "sfx",
        name: meta.name,
        url: asset.url,
        from: p.from,
        to,
        volume: meta.volume,
        fadeInFrames: 1,
        fadeOutFrames: 2,
        autoDuck: false,
        duckLevel: 0.5,
      });
    }

    return { tracks, placedCount: tracks.length };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
