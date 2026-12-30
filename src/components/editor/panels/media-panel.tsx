"use client";

import * as React from "react";
import {
  Image as ImageIcon,
  Loader2,
  Music,
  Plus,
  Trash2,
  Upload,
  Volume2,
  Zap,
} from "lucide-react";
import { Button, ProgressBar, Slider, toast } from "@/components/ui";
import {
  confirmAssetUpload,
  createAsset,
  deleteAsset,
  listAssets,
  uploadFileToPresignedUrl,
  type ApiAsset,
} from "@/lib/api";
import { formatFileSize } from "@/lib/format";
import { useEditDocStore } from "@/stores/edit-doc-store";
import type { AssetKind, LoudnessTargetLufs } from "@/types/edit-doc";
import { cn } from "@/lib/cn";

const LUFS_PRESETS: Array<{ value: LoudnessTargetLufs; label: string; hint: string }> = [
  { value: -14, label: "-14 LUFS", hint: "Reels / Shorts" },
  { value: -16, label: "-16 LUFS", hint: "Podcast / Web" },
  { value: -23, label: "-23 LUFS", hint: "Broadcast" },
];

export function MediaPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const totalFrames = useEditDocStore((s) => s.totalFrames);

  const addAudioTrack = useEditDocStore((s) => s.addAudioTrack);
  const updateAudioTrack = useEditDocStore((s) => s.updateAudioTrack);
  const removeAudioTrack = useEditDocStore((s) => s.removeAudioTrack);
  const addImageOverlay = useEditDocStore((s) => s.addImageOverlay);
  const updateImageOverlay = useEditDocStore((s) => s.updateImageOverlay);
  const removeImageOverlay = useEditDocStore((s) => s.removeImageOverlay);
  const updateAudioMix = useEditDocStore((s) => s.updateAudioMix);

  const [kindFilter, setKindFilter] = React.useState<AssetKind>("music");
  const [assets, setAssets] = React.useState<ApiAsset[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [uploading, setUploading] = React.useState(false);
  const [uploadPct, setUploadPct] = React.useState(0);

  const inputRef = React.useRef<HTMLInputElement>(null);

  const loadAssets = React.useCallback(async () => {
    setLoading(true);
    try {
      const fetched = await listAssets();
      setAssets(fetched);
    } catch (err) {
      toast.error("Could not load assets", err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  if (!doc) return null;

  const audioTracks = doc.audioTracks ?? [];
  const imageOverlays = doc.imageOverlays ?? [];
  const speechVolume = doc.audioMix?.speechVolume ?? 1;
  const targetLufs: LoudnessTargetLufs = doc.audioMix?.targetLufs ?? -14;

  const filteredAssets = assets.filter((a) => a.kind === kindFilter);

  const acceptForKind =
    kindFilter === "image"
      ? "image/png,image/jpeg,image/webp"
      : "audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,.mp3,.wav,.m4a,.ogg";

  const handleUploadAsset = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadPct(4);

    try {
      const mimeType =
        file.type ||
        (kindFilter === "image" ? "image/png" : "audio/mpeg");

      const created = await createAsset({
        kind: kindFilter,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
      });

      await uploadFileToPresignedUrl({
        url: created.upload.url,
        file,
        contentType: mimeType,
        onProgress: (pct) => setUploadPct(pct),
      });

      const confirmed = await confirmAssetUpload(created.asset._id);
      setAssets((prev) => [confirmed, ...prev]);
      toast.success("Asset uploaded", `"${confirmed.name}" is ready to place on the timeline.`);
    } catch (err) {
      toast.error("Asset upload failed", err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const handlePlaceAsset = (asset: ApiAsset) => {
    if (asset.kind === "image") {
      addImageOverlay({
        id: `img-${asset._id}-${Date.now()}`,
        assetId: asset._id,
        name: asset.name,
        url: asset.url ?? undefined,
        from: currentFrame,
        to: Math.min(totalFrames, currentFrame + 90),
        x: 0.5,
        y: 0.28,
        scale: 0.36,
        opacity: 1,
        fadeInFrames: 8,
        fadeOutFrames: 8,
      });
      toast({ title: "Image added to timeline", description: asset.name });
    } else {
      const isMusic = asset.kind === "music";
      addAudioTrack({
        id: `aud-${asset._id}-${Date.now()}`,
        assetId: asset._id,
        kind: asset.kind,
        name: asset.name,
        url: asset.url ?? undefined,
        from: isMusic ? 0 : currentFrame,
        to: isMusic ? totalFrames : Math.min(totalFrames, currentFrame + 60),
        volume: isMusic ? 0.35 : 0.85,
        fadeInFrames: isMusic ? 15 : 3,
        fadeOutFrames: isMusic ? 24 : 6,
        autoDuck: isMusic,
        duckLevel: 0.28,
      });
      toast({
        title: isMusic ? "Music track added" : "SFX added",
        description: isMusic ? "Auto-ducking enabled under speech." : asset.name,
      });
    }
  };

  const handleDeleteAsset = async (asset: ApiAsset) => {
    try {
      await deleteAsset(asset._id);
      setAssets((prev) => prev.filter((a) => a._id !== asset._id));
      toast.success("Asset deleted", asset.name);
    } catch (err) {
      toast.error("Delete failed", err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      {/* Loudness & Speech Mix */}
      <div className="space-y-3 rounded-[14px] border border-rc-border bg-rc-bg/65 p-3.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
          <Volume2 className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
          Master Mix & Loudness
        </div>

        <Slider
          label="Speech Volume"
          value={Math.round(speechVolume * 100)}
          min={0}
          max={150}
          unit="%"
          onChange={(pct) => updateAudioMix({ speechVolume: Number((pct / 100).toFixed(2)) })}
        />

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-rc-muted">
            Export Loudness Preset (FFmpeg loudnorm)
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {LUFS_PRESETS.map((preset) => {
              const active = targetLufs === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateAudioMix({ targetLufs: preset.value })}
                  className={cn(
                    "rounded-[10px] border px-2 py-2 text-center transition-colors rc-focus-ring",
                    active
                      ? "border-rc-accent-start/75 bg-rc-accent-start/12 text-white"
                      : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
                  )}
                >
                  <span className="block font-mono text-[11px] font-bold">{preset.label}</span>
                  <span className="block text-[9px] opacity-80">{preset.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Upload & Library */}
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: "music", label: "Music", icon: Music },
              { id: "sfx", label: "SFX", icon: Zap },
              { id: "image", label: "Images", icon: ImageIcon },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setKindFilter(id)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-[10px] border py-2 text-[11px] font-medium transition-colors rc-focus-ring",
                kindFilter === id
                  ? "border-rc-accent-start/65 bg-rc-accent-start/12 text-white"
                  : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={acceptForKind}
          className="hidden"
          onChange={(e) => {
            void handleUploadAsset(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <Button
          size="sm"
          variant="secondary"
          fullWidth
          isLoading={uploading}
          loadingText={`Uploading ${uploadPct}%…`}
          leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => inputRef.current?.click()}
        >
          Upload {kindFilter === "image" ? "Image" : kindFilter === "music" ? "Music" : "SFX"}
        </Button>

        {uploading && <ProgressBar value={uploadPct} size="sm" variant="accent" />}

        {loading ? (
          <div className="flex items-center justify-center py-5 text-xs text-rc-muted gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-rc-accent-start" aria-hidden="true" />
            Loading assets…
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="rounded-rc-md border border-dashed border-rc-border p-4 text-center text-xs text-rc-muted">
            No {kindFilter} assets uploaded yet.
          </div>
        ) : (
          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {filteredAssets.map((asset) => (
              <div
                key={asset._id}
                className="flex items-center gap-2.5 rounded-[10px] border border-rc-border bg-rc-bg/70 p-2"
              >
                {asset.kind === "image" && asset.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={asset.url}
                    alt={asset.name}
                    className="h-9 w-9 shrink-0 rounded-md object-cover border border-white/10"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-rc-raised text-rc-accent-start">
                    {asset.kind === "music" ? (
                      <Music className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Zap className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-rc-text">{asset.name}</p>
                  <p className="font-mono text-[10px] text-rc-muted">
                    {formatFileSize(asset.fileSizeBytes)}
                  </p>
                </div>

                <Button
                  size="icon"
                  variant="primary"
                  aria-label={`Add ${asset.name} to timeline`}
                  onClick={() => handlePlaceAsset(asset)}
                  className="h-7 w-7 shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <button
                  type="button"
                  aria-label={`Delete ${asset.name}`}
                  onClick={() => void handleDeleteAsset(asset)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rc-muted hover:bg-rc-danger/15 hover:text-rc-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Audio Tracks */}
      {audioTracks.length > 0 && (
        <div className="space-y-3 border-t border-rc-border pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Audio Tracks ({audioTracks.length})
          </p>
          {audioTracks.map((track) => (
            <div
              key={track.id}
              className="space-y-3 rounded-rc-md border border-rc-border bg-rc-bg/70 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-rc-text">
                  {track.kind === "music" ? "🎵" : "⚡"} {track.name}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${track.name}`}
                  onClick={() => removeAudioTrack(track.id)}
                  className="text-rc-muted hover:text-rc-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-rc-muted">From (f)</span>
                  <input
                    type="number"
                    value={track.from}
                    onChange={(e) => updateAudioTrack(track.id, { from: Number(e.target.value) })}
                    className="w-full rounded-md border border-white/8 bg-rc-surface px-2 py-1 font-mono text-[11px] text-rc-text"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-rc-muted">To (f)</span>
                  <input
                    type="number"
                    value={track.to}
                    onChange={(e) => updateAudioTrack(track.id, { to: Number(e.target.value) })}
                    className="w-full rounded-md border border-white/8 bg-rc-surface px-2 py-1 font-mono text-[11px] text-rc-text"
                  />
                </label>
              </div>

              <Slider
                label="Volume"
                value={Math.round(track.volume * 100)}
                min={0}
                max={150}
                unit="%"
                onChange={(pct) => updateAudioTrack(track.id, { volume: Number((pct / 100).toFixed(2)) })}
              />

              <div className="grid grid-cols-2 gap-2">
                <Slider
                  label="Fade In"
                  value={track.fadeInFrames}
                  min={0}
                  max={90}
                  unit="f"
                  onChange={(fadeInFrames) => updateAudioTrack(track.id, { fadeInFrames })}
                />
                <Slider
                  label="Fade Out"
                  value={track.fadeOutFrames}
                  min={0}
                  max={90}
                  unit="f"
                  onChange={(fadeOutFrames) => updateAudioTrack(track.id, { fadeOutFrames })}
                />
              </div>

              <div className="space-y-2 border-t border-rc-border/60 pt-2">
                <button
                  type="button"
                  aria-pressed={track.autoDuck}
                  onClick={() => updateAudioTrack(track.id, { autoDuck: !track.autoDuck })}
                  className={cn(
                    "w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors rc-focus-ring",
                    track.autoDuck
                      ? "border-rc-success/50 bg-rc-success/10 text-rc-success"
                      : "border-rc-border bg-rc-surface text-rc-muted"
                  )}
                >
                  Auto-Duck Under Speech: {track.autoDuck ? "ON" : "OFF"}
                </button>
                {track.autoDuck && (
                  <Slider
                    label="Duck Level"
                    value={Math.round(track.duckLevel * 100)}
                    min={10}
                    max={75}
                    unit="%"
                    onChange={(pct) => updateAudioTrack(track.id, { duckLevel: Number((pct / 100).toFixed(2)) })}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Active Image Overlays */}
      {imageOverlays.length > 0 && (
        <div className="space-y-3 border-t border-rc-border pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Image Overlays ({imageOverlays.length})
          </p>
          {imageOverlays.map((img) => (
            <div
              key={img.id}
              className="space-y-3 rounded-rc-md border border-rc-border bg-rc-bg/70 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-rc-text">{img.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${img.name}`}
                  onClick={() => removeImageOverlay(img.id)}
                  className="text-rc-muted hover:text-rc-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Slider
                  label="X"
                  value={Math.round(img.x * 100)}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(pct) => updateImageOverlay(img.id, { x: Number((pct / 100).toFixed(2)) })}
                />
                <Slider
                  label="Y"
                  value={Math.round(img.y * 100)}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(pct) => updateImageOverlay(img.id, { y: Number((pct / 100).toFixed(2)) })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Slider
                  label="Scale"
                  value={Math.round(img.scale * 100)}
                  min={10}
                  max={100}
                  unit="%"
                  onChange={(pct) => updateImageOverlay(img.id, { scale: Number((pct / 100).toFixed(2)) })}
                />
                <Slider
                  label="Opacity"
                  value={Math.round(img.opacity * 100)}
                  min={10}
                  max={100}
                  unit="%"
                  onChange={(pct) => updateImageOverlay(img.id, { opacity: Number((pct / 100).toFixed(2)) })}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
