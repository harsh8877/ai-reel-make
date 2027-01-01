import mongoose from "mongoose";
import { createPresignedReadUrl } from "../config/r2.js";
import { Asset } from "../models/Asset.js";
import {
  ensureBuiltinMusicUrl,
  extractBuiltinTrackId,
  isBuiltinMusicAssetId,
} from "./builtin-music.js";
import {
  ensureBuiltinSfxUrl,
  extractBuiltinSfxId,
  isBuiltinSfxAssetId,
} from "./builtin-sfx.js";
import type { EditDoc } from "../types/edit-doc.js";

/**
 * Resolves fresh signed R2 GET URLs for every `effect.params.maskKey`,
 * `audioTrack.assetId`, and `imageOverlay.assetId` inside an EditDoc.
 * Shared by both clip reads and `@remotion/renderer` export worker for 1:1 parity.
 */
export async function signEditDocMediaUrls(
  editDoc: EditDoc,
  userId: string
): Promise<EditDoc> {
  const signedEffects = await Promise.all(
    (editDoc.effects ?? []).map(async (fx) => {
      const maskKey = fx.params?.maskKey;
      if (typeof maskKey === "string" && maskKey.length > 0) {
        const maskUrl = await createPresignedReadUrl(maskKey, 3600).catch(() => null);
        return maskUrl ? { ...fx, params: { ...fx.params, maskUrl } } : fx;
      }
      return fx;
    })
  );

  const allIds = Array.from(
    new Set([
      ...(editDoc.audioTracks ?? []).map((t) => t.assetId),
      ...(editDoc.imageOverlays ?? []).map((i) => i.assetId),
      ...(editDoc.elements ?? [])
        .map((e) => e.assetId)
        .filter((id): id is string => Boolean(id)),
      ...(editDoc.brandOverlay?.logoAssetId ? [editDoc.brandOverlay.logoAssetId] : []),
      ...(editDoc.bgRemoval?.backgroundAssetId ? [editDoc.bgRemoval.backgroundAssetId] : []),
    ])
  ).filter(Boolean);

  const builtinMusicIds = allIds.filter((id) => isBuiltinMusicAssetId(id));
  const builtinSfxIds = allIds.filter((id) => isBuiltinSfxAssetId(id));
  const assetIds = allIds.filter(
    (id) =>
      !isBuiltinMusicAssetId(id) &&
      !isBuiltinSfxAssetId(id) &&
      mongoose.Types.ObjectId.isValid(id)
  );

  const urlMap = new Map<string, string>();
  if (builtinMusicIds.length > 0) {
    await Promise.all(
      builtinMusicIds.map(async (assetId) => {
        const trackId = extractBuiltinTrackId(assetId);
        const prepared = await ensureBuiltinMusicUrl(trackId).catch(() => null);
        if (prepared?.url) urlMap.set(assetId, prepared.url);
      })
    );
  }

  if (builtinSfxIds.length > 0) {
    await Promise.all(
      builtinSfxIds.map(async (assetId) => {
        const sfxId = extractBuiltinSfxId(assetId);
        const prepared = await ensureBuiltinSfxUrl(sfxId).catch(() => null);
        if (prepared?.url) urlMap.set(assetId, prepared.url);
      })
    );
  }

  if (assetIds.length > 0) {
    const assets = await Asset.find({
      _id: { $in: assetIds },
      userId,
      uploaded: true,
    }).lean();

    await Promise.all(
      assets.map(async (asset) => {
        const url = await createPresignedReadUrl(asset.r2Key, 3600).catch(() => null);
        if (url) urlMap.set(asset._id.toString(), url);
      })
    );
  }

  const audioTracks = editDoc.audioTracks?.map((track) => ({
    ...track,
    url: urlMap.get(track.assetId) ?? track.url,
  }));

  const imageOverlays = editDoc.imageOverlays?.map((overlay) => ({
    ...overlay,
    url: urlMap.get(overlay.assetId) ?? overlay.url,
  }));

  const elements = editDoc.elements?.map((el) =>
    el.assetId
      ? { ...el, url: urlMap.get(el.assetId) ?? el.url }
      : el
  );

  const brandOverlay = editDoc.brandOverlay
    ? {
        ...editDoc.brandOverlay,
        logoUrl: editDoc.brandOverlay.logoAssetId
          ? urlMap.get(editDoc.brandOverlay.logoAssetId) ?? editDoc.brandOverlay.logoUrl
          : editDoc.brandOverlay.logoUrl,
      }
    : undefined;

  const [compositedVideoUrl, transparentVideoUrl] = await Promise.all([
    editDoc.bgRemoval?.compositedVideoKey
      ? createPresignedReadUrl(editDoc.bgRemoval.compositedVideoKey, 3600).catch(() => null)
      : Promise.resolve(null),
    editDoc.bgRemoval?.transparentVideoKey
      ? createPresignedReadUrl(editDoc.bgRemoval.transparentVideoKey, 3600).catch(() => null)
      : Promise.resolve(null),
  ]);

  const bgRemoval = editDoc.bgRemoval
    ? {
        ...editDoc.bgRemoval,
        compositedVideoUrl: compositedVideoUrl ?? editDoc.bgRemoval.compositedVideoUrl,
        transparentVideoUrl: transparentVideoUrl ?? editDoc.bgRemoval.transparentVideoUrl,
        backgroundImageUrl: editDoc.bgRemoval.backgroundAssetId
          ? urlMap.get(editDoc.bgRemoval.backgroundAssetId) ?? editDoc.bgRemoval.backgroundImageUrl
          : editDoc.bgRemoval.backgroundImageUrl,
      }
    : undefined;

  return {
    ...editDoc,
    effects: signedEffects,
    ...(audioTracks ? { audioTracks } : {}),
    ...(imageOverlays ? { imageOverlays } : {}),
    ...(elements ? { elements } : {}),
    ...(brandOverlay ? { brandOverlay } : {}),
    ...(bgRemoval ? { bgRemoval } : {}),
  };
}
