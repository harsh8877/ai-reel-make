"use client";

import * as React from "react";
import {
  AudioLines,
  Image as ImageIcon,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Sparkles,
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
  generateClipAiVoiceover,
  generateClipAutoBroll,
  generateClipSmartSfx,
  listAssets,
  listBuiltinMusic,
  listBuiltinSfx,
  prepareBuiltinMusic,
  prepareBuiltinSfx,
  uploadFileToPresignedUrl,
  type ApiAsset,
  type ApiBuiltinMusicTrack,
  type ApiBuiltinSfxItem,
} from "@/lib/api";
import { detectAudioBeats, generateBpmBeatFrames } from "@/lib/beat-detect";
import { formatFileSize } from "@/lib/format";
import { useEditDocStore } from "@/stores/edit-doc-store";
import type { KenBurnsMotion, LoudnessTargetLufs } from "@/types/edit-doc";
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
  const addAudioTracks = useEditDocStore((s) => s.addAudioTracks);
  const snapEffectsToBeats = useEditDocStore((s) => s.snapEffectsToBeats);
  const updateAudioTrack = useEditDocStore((s) => s.updateAudioTrack);
  const removeAudioTrack = useEditDocStore((s) => s.removeAudioTrack);
  const addImageOverlay = useEditDocStore((s) => s.addImageOverlay);
  const addBrollOverlays = useEditDocStore((s) => s.addBrollOverlays);
  const updateImageOverlay = useEditDocStore((s) => s.updateImageOverlay);
  const removeImageOverlay = useEditDocStore((s) => s.removeImageOverlay);
  const updateAudioMix = useEditDocStore((s) => s.updateAudioMix);

  const [kindFilter, setKindFilter] = React.useState<"music" | "sfx" | "image">("music");
  const [assets, setAssets] = React.useState<ApiAsset[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [builtinTracks, setBuiltinTracks] = React.useState<ApiBuiltinMusicTrack[]>([]);
  const [builtinLoading, setBuiltinLoading] = React.useState(true);
  const [builtinMood, setBuiltinMood] = React.useState<string>("All");
  const [preparingTrackId, setPreparingTrackId] = React.useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = React.useState<string | null>(null);
  const [builtinSfx, setBuiltinSfx] = React.useState<ApiBuiltinSfxItem[]>([]);
  const [builtinSfxLoading, setBuiltinSfxLoading] = React.useState(true);
  const [builtinSfxCategory, setBuiltinSfxCategory] = React.useState<string>("All");
  const [preparingSfxId, setPreparingSfxId] = React.useState<string | null>(null);
  const [playingSfxId, setPlayingSfxId] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadPct, setUploadPct] = React.useState(0);
  const [brollLoading, setBrollLoading] = React.useState(false);
  const [brollCount, setBrollCount] = React.useState(2);
  const [beatLoading, setBeatLoading] = React.useState(false);
  const [manualBpm, setManualBpm] = React.useState(120);
  const [sfxLoading, setSfxLoading] = React.useState(false);
  const [voLoading, setVoLoading] = React.useState(false);
  const [voLang, setVoLang] = React.useState<"en" | "hi" | "gu">("en");
  const [voVoice, setVoVoice] = React.useState<"nova" | "alloy" | "onyx" | "shimmer">("nova");
  const [voRewrite, setVoRewrite] = React.useState(true);
  const [voCustomScript, setVoCustomScript] = React.useState("");

  const inputRef = React.useRef<HTMLInputElement>(null);
  const previewAudioRef = React.useRef<HTMLAudioElement | null>(null);

  const stopPreview = React.useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = "";
      previewAudioRef.current = null;
    }
    setPlayingTrackId(null);
    setPlayingSfxId(null);
  }, []);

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

  const loadBuiltinMusic = React.useCallback(async () => {
    setBuiltinLoading(true);
    try {
      const tracks = await listBuiltinMusic();
      setBuiltinTracks(tracks);
    } catch {
      // Non-fatal: keep uploaded music functional even if catalog fetch fails
    } finally {
      setBuiltinLoading(false);
    }
  }, []);

  const loadBuiltinSfx = React.useCallback(async () => {
    setBuiltinSfxLoading(true);
    try {
      const items = await listBuiltinSfx();
      setBuiltinSfx(items);
    } catch {
      // Non-fatal: keep uploaded SFX functional even if catalog fetch fails
    } finally {
      setBuiltinSfxLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAssets();
    void loadBuiltinMusic();
    void loadBuiltinSfx();
  }, [loadAssets, loadBuiltinMusic, loadBuiltinSfx]);

  React.useEffect(() => {
    stopPreview();
  }, [kindFilter, stopPreview]);

  React.useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = "";
        previewAudioRef.current = null;
      }
    };
  }, []);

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
    } else if (asset.kind === "music" || asset.kind === "sfx") {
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

  const resolveBuiltinUrl = async (track: ApiBuiltinMusicTrack): Promise<string> => {
    if (track.url) return track.url;
    setPreparingTrackId(track.id);
    try {
      const prepared = await prepareBuiltinMusic(track.id);
      setBuiltinTracks((prev) =>
        prev.map((t) => (t.id === track.id ? { ...t, url: prepared.url } : t))
      );
      return prepared.url;
    } finally {
      setPreparingTrackId((cur) => (cur === track.id ? null : cur));
    }
  };

  const handleTogglePreviewBuiltin = async (track: ApiBuiltinMusicTrack) => {
    if (playingTrackId === track.id) {
      stopPreview();
      return;
    }
    stopPreview();
    try {
      const url = await resolveBuiltinUrl(track);
      const audio = new Audio(url);
      audio.loop = true;
      audio.volume = 0.5;
      previewAudioRef.current = audio;
      setPlayingTrackId(track.id);
      await audio.play();
    } catch (err) {
      stopPreview();
      toast.error(
        "Could not preview track",
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleAddBuiltinMusic = async (track: ApiBuiltinMusicTrack) => {
    try {
      const url = await resolveBuiltinUrl(track);
      addAudioTrack({
        id: `aud-builtin-${track.id}-${Date.now()}`,
        assetId: track.assetId,
        kind: "music",
        name: track.name,
        url,
        from: 0,
        to: totalFrames,
        volume: 0.35,
        fadeInFrames: 15,
        fadeOutFrames: 24,
        autoDuck: true,
        duckLevel: 0.28,
      });
      toast({
        title: "Music track added",
        description: `${track.name} added with auto-ducking & seamless loop.`,
      });
    } catch (err) {
      toast.error(
        "Could not add music track",
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const builtinMoods = [
    "All",
    ...Array.from(new Set(builtinTracks.map((t) => t.mood))),
  ];
  const visibleBuiltinTracks =
    builtinMood === "All"
      ? builtinTracks
      : builtinTracks.filter((t) => t.mood === builtinMood);

  const resolveBuiltinSfxUrl = async (sfx: ApiBuiltinSfxItem): Promise<string> => {
    if (sfx.url) return sfx.url;
    setPreparingSfxId(sfx.id);
    try {
      const prepared = await prepareBuiltinSfx(sfx.id);
      setBuiltinSfx((prev) =>
        prev.map((s) => (s.id === sfx.id ? { ...s, url: prepared.url } : s))
      );
      return prepared.url;
    } finally {
      setPreparingSfxId((cur) => (cur === sfx.id ? null : cur));
    }
  };

  const handleTogglePreviewBuiltinSfx = async (sfx: ApiBuiltinSfxItem) => {
    if (playingSfxId === sfx.id) {
      stopPreview();
      return;
    }
    stopPreview();
    try {
      const url = await resolveBuiltinSfxUrl(sfx);
      const audio = new Audio(url);
      audio.volume = 0.75;
      audio.onended = () => setPlayingSfxId((cur) => (cur === sfx.id ? null : cur));
      previewAudioRef.current = audio;
      setPlayingSfxId(sfx.id);
      await audio.play();
    } catch (err) {
      stopPreview();
      toast.error(
        "Could not preview SFX",
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleAddBuiltinSfx = async (sfx: ApiBuiltinSfxItem) => {
    try {
      const url = await resolveBuiltinSfxUrl(sfx);
      const durFrames = Math.max(4, Math.round(sfx.durationSec * doc.fps));
      addAudioTrack({
        id: `aud-bsfx-${sfx.id}-${Date.now()}`,
        assetId: sfx.assetId,
        kind: "sfx",
        name: sfx.name,
        url,
        from: currentFrame,
        to: Math.min(totalFrames, currentFrame + durFrames),
        volume: 0.85,
        fadeInFrames: 1,
        fadeOutFrames: 2,
        autoDuck: false,
        duckLevel: 0.5,
      });
      toast({
        title: "SFX added at playhead",
        description: `${sfx.name} (${sfx.durationSec}s)`,
      });
    } catch (err) {
      toast.error(
        "Could not add SFX",
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const builtinSfxCategories = [
    "All",
    ...Array.from(new Set(builtinSfx.map((s) => s.category))),
  ];
  const visibleBuiltinSfx =
    builtinSfxCategory === "All"
      ? builtinSfx
      : builtinSfx.filter((s) => s.category === builtinSfxCategory);

  const handleAutoBroll = async () => {
    setBrollLoading(true);
    try {
      const res = await generateClipAutoBroll(doc.clipId, {
        maxClips: brollCount,
        editDoc: doc,
      });
      addBrollOverlays(res.overlays);
      toast.success(
        `Added ${res.momentsCount} B-Roll clips`,
        `Placed on timeline with Ken Burns motion (${res.creditsCharged} credits).`
      );
      void loadAssets();
    } catch (err) {
      toast.error(
        "Auto B-Roll failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBrollLoading(false);
    }
  };

  const handleBeatSync = async () => {
    setBeatLoading(true);
    try {
      const musicTrack = audioTracks.find((t) => t.kind === "music" && t.url);
      let result: { beatFrames: number[]; estimatedBpm: number; method: string };
      if (musicTrack?.url) {
        result = await detectAudioBeats({
          audioUrl: musicTrack.url,
          startFrame: doc.trim.from,
          endFrame: doc.trim.to,
          fps: doc.fps,
        });
      } else {
        const fallback = generateBpmBeatFrames({
          bpm: manualBpm,
          startFrame: doc.trim.from,
          endFrame: doc.trim.to,
          fps: doc.fps,
        });
        result = { ...fallback, method: "manual-bpm" };
      }

      const snapped = snapEffectsToBeats(result.beatFrames);
      toast.success(
        `Beat-Sync complete (~${result.estimatedBpm} BPM)`,
        `Added ${Math.min(16, result.beatFrames.length)} beat markers & snapped ${snapped} effects.`
      );
    } catch (err) {
      toast.error("Beat detection failed", err instanceof Error ? err.message : undefined);
    } finally {
      setBeatLoading(false);
    }
  };

  const handleSmartSfx = async () => {
    setSfxLoading(true);
    try {
      const res = await generateClipSmartSfx(doc.clipId, doc);
      addAudioTracks(res.tracks);
      toast.success(
        `Placed ${res.placedCount} Smart SFX`,
        "Whoosh, pop & hook riser synced to timeline transitions."
      );
      void loadAssets();
    } catch (err) {
      toast.error("Smart SFX failed", err instanceof Error ? err.message : undefined);
    } finally {
      setSfxLoading(false);
    }
  };

  const handleGenerateVoiceover = async () => {
    setVoLoading(true);
    try {
      const res = await generateClipAiVoiceover(doc.clipId, {
        language: voLang,
        rewriteHook: voRewrite,
        customScript: voCustomScript.trim() || undefined,
        voice: voVoice,
        editDoc: doc,
      });
      addAudioTrack(res.track);
      toast.success(
        `AI Voiceover (${voLang.toUpperCase()}) added`,
        `Placed on timeline (${res.creditsCharged} credits).`
      );
      void loadAssets();
    } catch (err) {
      toast.error(
        "AI Voiceover failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setVoLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Auto Beat-Sync & Smart SFX */}
      <div className="space-y-2.5 rounded-[14px] border border-rc-info/30 bg-rc-info/6 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7DD3FC]">
            <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
            Beat-Sync &amp; Smart SFX
          </span>
          <label className="flex items-center gap-1 text-[10px] text-rc-muted">
            BPM
            <input
              type="number"
              min={60}
              max={200}
              value={manualBpm}
              onChange={(e) => setManualBpm(Number(e.target.value))}
              className="w-12 rounded border border-rc-border bg-rc-bg/80 px-1 py-0.5 text-center font-mono text-[10.5px] text-rc-text"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={beatLoading}
            leftIcon={
              beatLoading ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <AudioLines className="h-3 w-3" aria-hidden="true" />
              )
            }
            onClick={() => void handleBeatSync()}
            className="h-8 text-[11px]"
          >
            Snap to Beats
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={sfxLoading}
            leftIcon={
              sfxLoading ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <Zap className="h-3 w-3" aria-hidden="true" />
              )
            }
            onClick={() => void handleSmartSfx()}
            className="h-8 text-[11px]"
          >
            Auto-Place SFX
          </Button>
        </div>
      </div>

      {/* AI Voiceover / Dubbing */}
      <div className="space-y-2.5 rounded-[14px] border border-rc-border bg-rc-bg/65 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
            <Mic className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
            AI Voiceover / Dubbing
          </span>
          <select
            value={voLang}
            aria-label="Voiceover language"
            onChange={(e) => setVoLang(e.target.value as "en" | "hi" | "gu")}
            className="rounded-md border border-rc-border bg-rc-surface px-1.5 py-0.5 text-[10.5px] text-rc-text"
          >
            <option value="en">EN</option>
            <option value="hi">HI</option>
            <option value="gu">GU</option>
          </select>
        </div>
        <div className="flex items-center justify-between gap-2">
          <select
            value={voVoice}
            aria-label="Voiceover voice"
            onChange={(e) => setVoVoice(e.target.value as typeof voVoice)}
            className="h-7 flex-1 rounded-md border border-rc-border bg-rc-surface px-2 text-[10.5px] text-rc-text"
          >
            <option value="nova">Nova (Warm)</option>
            <option value="alloy">Alloy (Neutral)</option>
            <option value="onyx">Onyx (Deep)</option>
            <option value="shimmer">Shimmer (Bright)</option>
          </select>
          <button
            type="button"
            aria-pressed={voRewrite}
            onClick={() => setVoRewrite((v) => !v)}
            className={cn(
              "h-7 rounded-md border px-2 text-[10px] font-medium transition-colors",
              voRewrite
                ? "border-rc-success/40 bg-rc-success/10 text-rc-success"
                : "border-rc-border bg-rc-surface text-rc-muted"
            )}
          >
            Hook Rewrite: {voRewrite ? "ON" : "OFF"}
          </button>
        </div>
        <textarea
          rows={2}
          value={voCustomScript}
          onChange={(e) => setVoCustomScript(e.target.value)}
          placeholder="Optional custom script (blank = uses clip transcript)…"
          className="w-full rounded-lg border border-rc-border bg-rc-surface px-2.5 py-1.5 text-[11px] text-rc-text outline-none focus:border-rc-accent-start"
        />
        <Button
          size="sm"
          variant="primary"
          fullWidth
          disabled={voLoading}
          leftIcon={
            voLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            )
          }
          onClick={() => void handleGenerateVoiceover()}
        >
          {voLoading ? "Generating Voiceover…" : "Generate AI Voiceover"}
        </Button>
      </div>

      {/* AI B-Roll Auto-Director */}
      <div className="space-y-2.5 rounded-[14px] border border-rc-accent-start/30 bg-rc-accent-start/8 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FF9566]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AI B-Roll Director
          </span>
          <select
            value={brollCount}
            aria-label="B-Roll clip count"
            onChange={(e) => setBrollCount(Number(e.target.value))}
            className="rounded-md border border-rc-border bg-rc-bg/80 px-1.5 py-0.5 text-[10.5px] text-rc-text outline-none"
          >
            <option value={1}>1 clip</option>
            <option value={2}>2 clips</option>
            <option value={3}>3 clips</option>
            <option value={4}>4 clips</option>
          </select>
        </div>
        <p className="text-[11px] leading-relaxed text-rc-muted">
          Reads your transcript, generates matching 9:16 B-roll visuals, and syncs them with Ken Burns motion &amp; fades.
        </p>
        <Button
          size="sm"
          variant="primary"
          fullWidth
          disabled={brollLoading}
          leftIcon={
            brollLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )
          }
          onClick={() => void handleAutoBroll()}
        >
          {brollLoading ? "Generating B-Roll…" : "Auto B-Roll"}
        </Button>
      </div>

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

        <button
          type="button"
          aria-pressed={Boolean(doc.audioMix?.voiceEnhance)}
          onClick={() => updateAudioMix({ voiceEnhance: !doc.audioMix?.voiceEnhance })}
          className={cn(
            "w-full rounded-[10px] border px-3 py-2 text-left text-[11px] font-medium transition-colors rc-focus-ring",
            doc.audioMix?.voiceEnhance
              ? "border-rc-success/50 bg-rc-success/12 text-rc-success"
              : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
          )}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              Podcast Studio Mic Enhance
            </span>
            <span className="font-mono text-[10px] uppercase">
              {doc.audioMix?.voiceEnhance ? "ON" : "OFF"}
            </span>
          </span>
          <span className="mt-0.5 block text-[9.5px] opacity-80">
            FFmpeg highpass + denoise + presence EQ + compressor on export
          </span>
        </button>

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

        {/* Built-in Royalty-Free Music Library (always available without uploading) */}
        {kindFilter === "music" && (
          <div className="space-y-2.5 border-t border-rc-border/70 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                <Music className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
                Built-in Library
              </span>
              <span className="rounded-full bg-rc-success/12 px-2 py-0.5 text-[9.5px] font-medium text-rc-success">
                Free · No upload
              </span>
            </div>

            {builtinTracks.length > 0 && (
              <div className="flex gap-1 overflow-x-auto pb-1">
                {builtinMoods.map((mood) => {
                  const active = builtinMood === mood;
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => setBuiltinMood(mood)}
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors rc-focus-ring",
                        active
                          ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                          : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
                      )}
                    >
                      {mood}
                    </button>
                  );
                })}
              </div>
            )}

            {builtinLoading ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-rc-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-rc-accent-start" aria-hidden="true" />
                Loading built-in tracks…
              </div>
            ) : visibleBuiltinTracks.length === 0 ? (
              <div className="rounded-rc-md border border-dashed border-rc-border p-3 text-center text-[11px] text-rc-muted">
                Built-in tracks are currently unavailable.
              </div>
            ) : (
              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {visibleBuiltinTracks.map((track) => {
                  const isPlaying = playingTrackId === track.id;
                  const isPreparing = preparingTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      className={cn(
                        "flex items-center gap-2 rounded-[10px] border p-2 transition-colors",
                        isPlaying
                          ? "border-rc-accent-start/60 bg-rc-accent-start/10"
                          : "border-rc-border bg-rc-bg/70 hover:border-white/15"
                      )}
                    >
                      <button
                        type="button"
                        disabled={isPreparing}
                        aria-label={isPlaying ? `Pause ${track.name}` : `Preview ${track.name}`}
                        onClick={() => void handleTogglePreviewBuiltin(track)}
                        style={{ borderColor: `${track.accentColor}55`, backgroundColor: `${track.accentColor}1A` }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-white transition-transform hover:scale-105 disabled:opacity-60 rc-focus-ring"
                      >
                        {isPreparing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : isPlaying ? (
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5 translate-x-[1px]" aria-hidden="true" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-rc-text">{track.name}</p>
                        <p className="truncate font-mono text-[10px] text-rc-muted">
                          {track.mood} · {track.bpm} BPM · {Math.round(track.durationSec)}s
                        </p>
                      </div>

                      <Button
                        size="icon"
                        variant="primary"
                        disabled={isPreparing}
                        aria-label={`Add ${track.name} to timeline`}
                        onClick={() => void handleAddBuiltinMusic(track)}
                        className="h-7 w-7 shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Built-in Royalty-Free SFX Library (always available without uploading) */}
        {kindFilter === "sfx" && (
          <div className="space-y-2.5 border-t border-rc-border/70 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                <Zap className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
                Built-in SFX
              </span>
              <span className="rounded-full bg-rc-success/12 px-2 py-0.5 text-[9.5px] font-medium text-rc-success">
                Free · No upload
              </span>
            </div>

            {builtinSfx.length > 0 && (
              <div className="flex gap-1 overflow-x-auto pb-1">
                {builtinSfxCategories.map((cat) => {
                  const active = builtinSfxCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setBuiltinSfxCategory(cat)}
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors rc-focus-ring",
                        active
                          ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                          : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
                      )}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}

            {builtinSfxLoading ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-rc-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-rc-accent-start" aria-hidden="true" />
                Loading built-in SFX…
              </div>
            ) : visibleBuiltinSfx.length === 0 ? (
              <div className="rounded-rc-md border border-dashed border-rc-border p-3 text-center text-[11px] text-rc-muted">
                Built-in SFX are currently unavailable.
              </div>
            ) : (
              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {visibleBuiltinSfx.map((sfx) => {
                  const isPlaying = playingSfxId === sfx.id;
                  const isPreparing = preparingSfxId === sfx.id;
                  return (
                    <div
                      key={sfx.id}
                      className={cn(
                        "flex items-center gap-2 rounded-[10px] border p-2 transition-colors",
                        isPlaying
                          ? "border-rc-accent-start/60 bg-rc-accent-start/10"
                          : "border-rc-border bg-rc-bg/70 hover:border-white/15"
                      )}
                    >
                      <button
                        type="button"
                        disabled={isPreparing}
                        aria-label={isPlaying ? `Stop ${sfx.name}` : `Preview ${sfx.name}`}
                        onClick={() => void handleTogglePreviewBuiltinSfx(sfx)}
                        style={{
                          borderColor: `${sfx.accentColor}55`,
                          backgroundColor: `${sfx.accentColor}1A`,
                        }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-white transition-transform hover:scale-105 disabled:opacity-60 rc-focus-ring"
                      >
                        {isPreparing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : isPlaying ? (
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5 translate-x-[1px]" aria-hidden="true" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-rc-text">{sfx.name}</p>
                        <p className="truncate font-mono text-[10px] text-rc-muted">
                          {sfx.category} · {sfx.durationSec.toFixed(2)}s
                        </p>
                      </div>

                      <Button
                        size="icon"
                        variant="primary"
                        disabled={isPreparing}
                        aria-label={`Add ${sfx.name} at playhead`}
                        onClick={() => void handleAddBuiltinSfx(sfx)}
                        className="h-7 w-7 shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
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
              <label className="flex items-center justify-between gap-2 text-[10.5px] text-rc-muted">
                <span>Ken Burns Motion</span>
                <select
                  value={img.kenBurns ?? "none"}
                  onChange={(e) =>
                    updateImageOverlay(img.id, {
                      kenBurns: e.target.value as KenBurnsMotion,
                    })
                  }
                  className="rounded-md border border-rc-border bg-rc-surface px-2 py-1 text-[10.5px] text-rc-text outline-none"
                >
                  <option value="none">None</option>
                  <option value="zoom-in">Zoom In</option>
                  <option value="zoom-out">Zoom Out</option>
                  <option value="pan-left">Pan Left</option>
                  <option value="pan-right">Pan Right</option>
                </select>
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
