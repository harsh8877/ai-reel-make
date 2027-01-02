"use client";

import * as React from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Search,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import { Button, ProgressBar, Slider, toast } from "@/components/ui";
import {
  confirmAssetUpload,
  createAsset,
  exportTransparentWebm,
  listAssets,
  uploadFileToPresignedUrl,
  type ApiAsset,
} from "@/lib/api";
import {
  ELEMENT_FONT_FAMILIES,
  GRAPHIC_PRESETS,
  PHOTO_PRESETS,
  SHAPE_PRESETS,
  TEXT_PRESETS,
  VIDEO_PRESETS,
  getElementFontCss,
  getElementPreset,
  type ElementPreset,
} from "@/components/editor/remotion/element-catalog";
import { ElementVisual } from "@/components/editor/remotion/element-renderer";
import { getOrderedLayers, insertSubjectLayerInOrder } from "@/lib/layer-order";
import { useEditDocStore } from "@/stores/edit-doc-store";
import type { ElementBlendMode, ElementKind, ElementOverlayItem, ElementTextAlign } from "@/types/edit-doc";
import { cn } from "@/lib/cn";

type ElementTab = "all" | ElementKind;

const TAB_ITEMS: Array<{ id: ElementTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "all", label: "All", icon: Layers },
  { id: "text", label: "Text", icon: Type },
  { id: "shape", label: "Shapes", icon: Shapes },
  { id: "graphic", label: "Graphics", icon: Sparkles },
  { id: "photo", label: "Photos", icon: ImageIcon },
  { id: "video", label: "Videos", icon: Film },
];

const FONT_WEIGHTS: Array<{ value: number; label: string }> = [
  { value: 400, label: "Regular" },
  { value: 500, label: "Medium" },
  { value: 600, label: "SemiBold" },
  { value: 700, label: "Bold" },
  { value: 800, label: "ExtraBold" },
  { value: 900, label: "Black" },
];

const BLEND_MODES: Array<{ id: ElementBlendMode; label: string }> = [
  { id: "normal", label: "Normal" },
  { id: "screen", label: "Screen" },
  { id: "overlay", label: "Overlay" },
  { id: "multiply", label: "Multiply" },
];

export function ElementsPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const totalFrames = useEditDocStore((s) => s.totalFrames);

  const addElement = useEditDocStore((s) => s.addElement);
  const updateElement = useEditDocStore((s) => s.updateElement);
  const removeElement = useEditDocStore((s) => s.removeElement);
  const moveCanvasLayer = useEditDocStore((s) => s.moveCanvasLayer);
  const mutateDoc = useEditDocStore((s) => s.mutateDoc);
  const [fixingCutout, setFixingCutout] = React.useState(false);

  const [tab, setTab] = React.useState<ElementTab>("all");
  const [query, setQuery] = React.useState("");
  const [newTextValue, setNewTextValue] = React.useState("");
  const [newTextFont, setNewTextFont] = React.useState("poppins");
  const [uploadedPhotos, setUploadedPhotos] = React.useState<ApiAsset[]>([]);
  const [uploadedVideos, setUploadedVideos] = React.useState<ApiAsset[]>([]);
  const [photosLoading, setPhotosLoading] = React.useState(false);
  const [videosLoading, setVideosLoading] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [uploadPct, setUploadPct] = React.useState(0);
  const [uploadTargetKind, setUploadTargetKind] = React.useState<ElementKind>("photo");
  const uploadInputRef = React.useRef<HTMLInputElement>(null);

  const loadUploadedPhotos = React.useCallback(async () => {
    setPhotosLoading(true);
    try {
      const assets = await listAssets("image");
      setUploadedPhotos(assets);
    } catch {
      // Non-fatal: built-in elements still work
    } finally {
      setPhotosLoading(false);
    }
  }, []);

  const loadUploadedVideos = React.useCallback(async () => {
    setVideosLoading(true);
    try {
      const assets = await listAssets("video");
      setUploadedVideos(assets);
    } catch {
      // Non-fatal: built-in motion overlays still work
    } finally {
      setVideosLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadUploadedPhotos();
    void loadUploadedVideos();
  }, [loadUploadedPhotos, loadUploadedVideos]);

  if (!doc) return null;

  const elements = doc.elements ?? [];
  const normalizedQuery = query.trim().toLowerCase();

  const matchesQuery = (preset: ElementPreset) => {
    if (!normalizedQuery) return true;
    return (
      preset.name.toLowerCase().includes(normalizedQuery) ||
      preset.kind.toLowerCase().includes(normalizedQuery) ||
      preset.keywords.some((k) => k.includes(normalizedQuery))
    );
  };

  const filteredText = TEXT_PRESETS.filter(matchesQuery);
  const filteredShapes = SHAPE_PRESETS.filter(matchesQuery);
  const filteredGraphics = GRAPHIC_PRESETS.filter(matchesQuery);
  const filteredPhotos = PHOTO_PRESETS.filter(matchesQuery);
  const filteredVideos = VIDEO_PRESETS.filter(matchesQuery);
  const filteredUploadedPhotos = uploadedPhotos.filter((a) =>
    !normalizedQuery ? true : a.name.toLowerCase().includes(normalizedQuery)
  );
  const filteredUploadedVideos = uploadedVideos.filter((a) =>
    !normalizedQuery ? true : a.name.toLowerCase().includes(normalizedQuery)
  );

  const handleAddPreset = (preset: ElementPreset) => {
    const isVideo = preset.kind === "video";
    const isText = preset.kind === "text";
    const defaultDur = isVideo ? Math.min(totalFrames, 150) : Math.min(totalFrames, 90);
    const from = isVideo ? 0 : currentFrame;
    const to = isVideo
      ? totalFrames
      : Math.min(totalFrames, Math.max(from + 15, from + defaultDur));

    const item: ElementOverlayItem = {
      id: `el-${preset.id}-${Date.now()}`,
      kind: preset.kind,
      presetId: preset.id,
      name: preset.name,
      x: 0.5,
      y: preset.kind === "photo" ? 0.5 : isText ? 0.28 : 0.36,
      scale: preset.defaultScale,
      rotation: 0,
      opacity: preset.defaultOpacity,
      from,
      to,
      fadeInFrames: 8,
      fadeOutFrames: 8,
      color: preset.defaultColor,
      accentColor: preset.defaultAccentColor,
      strokeWidth: preset.defaultStrokeWidth,
      blendMode: preset.defaultBlendMode ?? "normal",
      label: preset.defaultLabel,
      fontFamily: preset.defaultFontFamily,
      fontSize: preset.defaultFontSize,
      fontWeight: preset.defaultFontWeight,
      textAlign: preset.defaultTextAlign,
      letterSpacing: preset.defaultLetterSpacing,
      lineHeight: preset.defaultLineHeight,
      textShadow: preset.defaultTextShadow,
      textBgColor: preset.defaultTextBgColor,
    };

    addElement(item);
    toast({
      title: `${preset.name} added`,
      description:
        preset.kind === "video"
          ? "Motion overlay placed across the timeline."
          : isText
            ? "Edit text, font family & style below."
            : "Customize position, color & timing below.",
    });
  };

  const handleAddCustomText = (e: React.FormEvent) => {
    e.preventDefault();
    const content = newTextValue.trim() || "Your Text";
    const selectedFont =
      ELEMENT_FONT_FAMILIES.find((f) => f.id === newTextFont) ?? ELEMENT_FONT_FAMILIES[0]!;
    const from = currentFrame;
    const to = Math.min(totalFrames, Math.max(from + 15, from + 90));

    addElement({
      id: `el-text-custom-${Date.now()}`,
      kind: "text",
      presetId: "text-custom",
      name: content.slice(0, 28),
      x: 0.5,
      y: 0.28,
      scale: 0.82,
      rotation: 0,
      opacity: 1,
      from,
      to,
      fadeInFrames: 8,
      fadeOutFrames: 8,
      color: "#FFFFFF",
      accentColor: "#0B0B0F",
      strokeWidth: 0,
      blendMode: "normal",
      label: content,
      fontFamily: selectedFont.id,
      fontSize: 72,
      fontWeight: 700,
      textAlign: "center",
      letterSpacing: 0,
      lineHeight: 1.18,
      textShadow: true,
    });
    setNewTextValue("");
    toast({
      title: "Text added",
      description: `Using ${selectedFont.label} — customize below.`,
    });
  };

  const handleAddUploadedImage = (asset: ApiAsset, targetKind: "shape" | "graphic" | "photo") => {
    if (!asset.url) {
      toast.error("File URL unavailable", "Try refreshing the editor.");
      return;
    }
    const presetId =
      targetKind === "shape"
        ? "shape-upload"
        : targetKind === "graphic"
          ? "graphic-upload"
          : "photo-upload";
    addElement({
      id: `el-${targetKind}-${asset._id}-${Date.now()}`,
      kind: targetKind,
      presetId,
      name: asset.name,
      assetId: asset._id,
      url: asset.url,
      x: 0.5,
      y: 0.35,
      scale: targetKind === "photo" ? 0.42 : 0.28,
      rotation: 0,
      opacity: 1,
      from: currentFrame,
      to: Math.min(totalFrames, currentFrame + 90),
      fadeInFrames: 8,
      fadeOutFrames: 8,
      blendMode: "normal",
    });
    toast({ title: `${targetKind[0]!.toUpperCase()}${targetKind.slice(1)} added to canvas`, description: asset.name });
  };

  const handleAddUploadedVideo = (asset: ApiAsset) => {
    if (!asset.url) {
      toast.error("Video URL unavailable", "Try refreshing the editor.");
      return;
    }
    addElement({
      id: `el-video-${asset._id}-${Date.now()}`,
      kind: "video",
      presetId: "video-upload",
      name: asset.name,
      assetId: asset._id,
      url: asset.url,
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotation: 0,
      opacity: 0.92,
      from: 0,
      to: totalFrames,
      fadeInFrames: 8,
      fadeOutFrames: 8,
      blendMode: "normal",
      layer: "front",
    });
    toast({ title: "Video added to canvas", description: asset.name });
  };

  const triggerPcUpload = (targetKind: ElementKind) => {
    setUploadTargetKind(targetKind);
    requestAnimationFrame(() => {
      uploadInputRef.current?.click();
    });
  };

  const handleUploadFromPc = async (file: File | undefined) => {
    if (!file) return;
    const isVideoUpload = uploadTargetKind === "video";
    setUploading(true);
    setUploadPct(5);
    try {
      const mimeType =
        file.type || (isVideoUpload ? "video/mp4" : "image/png");
      const created = await createAsset({
        kind: isVideoUpload ? "video" : "image",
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
      if (isVideoUpload) {
        setUploadedVideos((prev) => [confirmed, ...prev]);
        toast.success("Video uploaded", `"${confirmed.name}" is ready in Videos.`);
      } else {
        setUploadedPhotos((prev) => [confirmed, ...prev]);
        toast.success(
          `${uploadTargetKind[0]!.toUpperCase()}${uploadTargetKind.slice(1)} uploaded`,
          `"${confirmed.name}" is ready to add.`
        );
      }
    } catch (err) {
      toast.error("Upload failed", err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const renderPresetTile = (preset: ElementPreset) => (
    <button
      key={preset.id}
      type="button"
      onClick={() => handleAddPreset(preset)}
      title={`Add ${preset.name}`}
      className="group flex flex-col items-center gap-1 rounded-[10px] border border-rc-border bg-rc-bg/70 p-2 text-center transition-all hover:border-rc-accent-start/65 hover:bg-rc-accent-start/10 rc-focus-ring"
    >
      <div
        className={cn(
          "relative flex h-12 w-full items-center justify-center overflow-hidden rounded-lg",
          preset.kind === "video" && "bg-[#09090F] border border-white/10"
        )}
      >
        <div
          className={cn(
            preset.kind === "photo" || preset.kind === "video"
              ? "h-full w-full"
              : "flex h-9 w-11 items-center justify-center"
          )}
        >
          <ElementVisual
            presetId={preset.id}
            color={preset.defaultColor}
            accentColor={preset.defaultAccentColor}
            strokeWidth={preset.defaultStrokeWidth}
            label={preset.defaultLabel}
            fontFamily={preset.defaultFontFamily}
            fontSize={preset.defaultFontSize}
            fontWeight={preset.defaultFontWeight}
            textAlign={preset.defaultTextAlign}
            letterSpacing={preset.defaultLetterSpacing}
            lineHeight={preset.defaultLineHeight}
            textShadow={preset.defaultTextShadow}
            textBgColor={preset.defaultTextBgColor}
            isPreview
          />
        </div>
        <span className="pointer-events-none absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rc-accent-start text-white opacity-0 transition-opacity group-hover:opacity-100">
          <Plus className="h-2.5 w-2.5" aria-hidden="true" />
        </span>
      </div>
      <span className="w-full truncate text-[10px] font-medium text-rc-muted group-hover:text-rc-text">
        {preset.name}
      </span>
    </button>
  );

  const renderSection = (
    title: string,
    items: ElementPreset[],
    targetTab: ElementKind,
    limit?: number
  ) => {
    const list = limit ? items.slice(0, limit) : items;
    if (list.length === 0) return null;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
            {title}
          </span>
          {limit && items.length > limit && (
            <button
              type="button"
              onClick={() => setTab(targetTab)}
              className="text-[10.5px] font-medium text-[#FF9566] hover:underline"
            >
              See all ({items.length})
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5">{list.map(renderPresetTile)}</div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Canva-style Search Bar */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-rc-muted"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search text, shapes, graphics, photos, videos…"
          className="h-9 w-full rounded-[10px] border border-rc-border bg-rc-bg/80 pl-8 pr-3 text-xs text-rc-text placeholder:text-rc-muted/80 outline-none focus:border-rc-accent-start"
        />
      </div>

      {/* Category Filter Pills */}
      <div className="flex gap-1 overflow-x-auto pb-0.5">
        {TAB_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors rc-focus-ring",
                active
                  ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                  : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
              )}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Hidden PC upload input shared across Shapes, Graphics, Photos & Videos */}
      <input
        ref={uploadInputRef}
        type="file"
        accept={
          uploadTargetKind === "video"
            ? "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            : "image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
        }
        className="hidden"
        onChange={(e) => {
          void handleUploadFromPc(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* ALL overview (Canva-style horizontal section preview) */}
      {tab === "all" && (
        <div className="space-y-4">
          {renderSection("Text", filteredText, "text", 6)}
          {renderSection("Shapes", filteredShapes, "shape", 6)}
          {renderSection("Graphics", filteredGraphics, "graphic", 6)}
          {renderSection("Videos", filteredVideos, "video", 6)}
          {renderSection("Photos", filteredPhotos, "photo", 6)}
          {filteredText.length === 0 &&
            filteredShapes.length === 0 &&
            filteredGraphics.length === 0 &&
            filteredPhotos.length === 0 &&
            filteredVideos.length === 0 && (
              <div className="rounded-rc-md border border-dashed border-rc-border p-4 text-center text-xs text-rc-muted">
                No elements match &ldquo;{query}&rdquo;.
              </div>
            )}
        </div>
      )}

      {/* TEXT */}
      {tab === "text" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddCustomText}
            className="space-y-2.5 rounded-rc-md border border-rc-border bg-rc-bg/75 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                Add Custom Text
              </span>
              <span className="text-[9.5px] text-rc-muted">Choose font family</span>
            </div>
            <input
              type="text"
              maxLength={240}
              value={newTextValue}
              onChange={(e) => setNewTextValue(e.target.value)}
              placeholder="Type your text (English / Gujarati / Hindi)…"
              className="h-9 w-full rounded-[10px] border border-rc-border bg-rc-surface px-2.5 text-xs text-rc-text placeholder:text-rc-muted/80 outline-none focus:border-rc-accent-start"
            />
            <label className="block space-y-1">
              <span className="text-[10px] text-rc-muted">Font Family</span>
              <select
                value={newTextFont}
                onChange={(e) => setNewTextFont(e.target.value)}
                style={{ fontFamily: getElementFontCss(newTextFont) }}
                className="h-8 w-full rounded-lg border border-rc-border bg-rc-surface px-2 text-xs text-rc-text outline-none focus:border-rc-accent-start"
              >
                {ELEMENT_FONT_FAMILIES.map((font) => (
                  <option
                    key={font.id}
                    value={font.id}
                    style={{ fontFamily: font.cssFamily }}
                  >
                    {font.label} ({font.category})
                  </option>
                ))}
              </select>
            </label>
            <div
              style={{ fontFamily: getElementFontCss(newTextFont) }}
              className="truncate rounded-md border border-white/8 bg-[#09090F] px-2.5 py-2 text-center text-sm font-bold text-white"
            >
              {newTextValue.trim() || "Preview Text • નમૂનો • नमूना"}
            </div>
            <Button
              type="submit"
              size="sm"
              variant="primary"
              fullWidth
              leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Add Text to Canvas
            </Button>
          </form>

          {renderSection("Text Presets", filteredText, "text")}
        </div>
      )}

      {/* SHAPES */}
      {tab === "shape" && (
        <div className="space-y-3">
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            isLoading={uploading && uploadTargetKind === "shape"}
            loadingText={`Uploading ${uploadPct}%…`}
            leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => triggerPcUpload("shape")}
          >
            Add Shape from PC
          </Button>
          {uploading && uploadTargetKind === "shape" && (
            <ProgressBar value={uploadPct} size="sm" variant="accent" />
          )}

          {!photosLoading && filteredUploadedPhotos.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                Your Uploaded Files
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {filteredUploadedPhotos.map((asset) => (
                  <button
                    key={asset._id}
                    type="button"
                    onClick={() => handleAddUploadedImage(asset, "shape")}
                    title={`Add ${asset.name}`}
                    className="group flex flex-col items-center gap-1 rounded-[10px] border border-rc-border bg-rc-bg/70 p-1.5 transition-all hover:border-rc-accent-start/65 rc-focus-ring"
                  >
                    {asset.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={asset.url}
                        alt={asset.name}
                        className="h-12 w-full rounded-md object-contain"
                      />
                    ) : (
                      <span className="flex h-12 w-full items-center justify-center rounded-md bg-rc-surface text-rc-muted">
                        <Shapes className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <span className="w-full truncate text-[10px] text-rc-muted group-hover:text-rc-text">
                      {asset.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {renderSection("Shapes", filteredShapes, "shape")}
        </div>
      )}

      {/* GRAPHICS */}
      {tab === "graphic" && (
        <div className="space-y-3">
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            isLoading={uploading && uploadTargetKind === "graphic"}
            loadingText={`Uploading ${uploadPct}%…`}
            leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => triggerPcUpload("graphic")}
          >
            Add Graphic from PC
          </Button>
          {uploading && uploadTargetKind === "graphic" && (
            <ProgressBar value={uploadPct} size="sm" variant="accent" />
          )}

          {!photosLoading && filteredUploadedPhotos.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                Your Uploaded Files
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {filteredUploadedPhotos.map((asset) => (
                  <button
                    key={asset._id}
                    type="button"
                    onClick={() => handleAddUploadedImage(asset, "graphic")}
                    title={`Add ${asset.name}`}
                    className="group flex flex-col items-center gap-1 rounded-[10px] border border-rc-border bg-rc-bg/70 p-1.5 transition-all hover:border-rc-accent-start/65 rc-focus-ring"
                  >
                    {asset.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={asset.url}
                        alt={asset.name}
                        className="h-12 w-full rounded-md object-contain"
                      />
                    ) : (
                      <span className="flex h-12 w-full items-center justify-center rounded-md bg-rc-surface text-rc-muted">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <span className="w-full truncate text-[10px] text-rc-muted group-hover:text-rc-text">
                      {asset.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {renderSection("Graphics & Stickers", filteredGraphics, "graphic")}
        </div>
      )}

      {/* VIDEOS */}
      {tab === "video" && (
        <div className="space-y-3">
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            isLoading={uploading && uploadTargetKind === "video"}
            loadingText={`Uploading ${uploadPct}%…`}
            leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => triggerPcUpload("video")}
          >
            Add Video from PC
          </Button>
          {uploading && uploadTargetKind === "video" && (
            <ProgressBar value={uploadPct} size="sm" variant="accent" />
          )}

          {videosLoading ? (
            <div className="flex items-center justify-center gap-2 py-2 text-xs text-rc-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-rc-accent-start" aria-hidden="true" />
              Loading your videos…
            </div>
          ) : (
            filteredUploadedVideos.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                  Your Uploaded Videos
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {filteredUploadedVideos.map((asset) => (
                    <button
                      key={asset._id}
                      type="button"
                      onClick={() => handleAddUploadedVideo(asset)}
                      title={`Add ${asset.name}`}
                      className="group flex flex-col items-center gap-1 rounded-[10px] border border-rc-border bg-rc-bg/70 p-1.5 transition-all hover:border-rc-accent-start/65 rc-focus-ring"
                    >
                      {asset.url ? (
                        <video
                          src={asset.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-12 w-full rounded-md bg-black object-cover"
                        />
                      ) : (
                        <span className="flex h-12 w-full items-center justify-center rounded-md bg-rc-surface text-rc-muted">
                          <Film className="h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                      <span className="w-full truncate text-[10px] text-rc-muted group-hover:text-rc-text">
                        {asset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )
          )}

          <p className="text-[11px] text-rc-muted">
            Animated motion overlays rendered natively in preview &amp; MP4 export — no upload needed.
          </p>
          {renderSection("Motion Video Overlays", filteredVideos, "video")}
        </div>
      )}

      {/* PHOTOS */}
      {tab === "photo" && (
        <div className="space-y-3">
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            isLoading={uploading && uploadTargetKind === "photo"}
            loadingText={`Uploading ${uploadPct}%…`}
            leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => triggerPcUpload("photo")}
          >
            Add Photo from PC
          </Button>
          {uploading && uploadTargetKind === "photo" && (
            <ProgressBar value={uploadPct} size="sm" variant="accent" />
          )}

          {photosLoading ? (
            <div className="flex items-center justify-center gap-2 py-2 text-xs text-rc-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-rc-accent-start" aria-hidden="true" />
              Loading your photos…
            </div>
          ) : (
            filteredUploadedPhotos.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
                  Your Uploaded Photos
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {filteredUploadedPhotos.map((asset) => (
                    <button
                      key={asset._id}
                      type="button"
                      onClick={() => handleAddUploadedImage(asset, "photo")}
                      title={`Add ${asset.name}`}
                      className="group flex flex-col items-center gap-1 rounded-[10px] border border-rc-border bg-rc-bg/70 p-1.5 transition-all hover:border-rc-accent-start/65 rc-focus-ring"
                    >
                      {asset.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={asset.url}
                          alt={asset.name}
                          className="h-12 w-full rounded-md object-cover"
                        />
                      ) : (
                        <span className="flex h-12 w-full items-center justify-center rounded-md bg-rc-surface text-rc-muted">
                          <ImageIcon className="h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                      <span className="w-full truncate text-[10px] text-rc-muted group-hover:text-rc-text">
                        {asset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )
          )}

          {renderSection("Photo Backdrops", filteredPhotos, "photo")}
        </div>
      )}

      {/* Active Elements Inspector (synced with unified global layer order) */}
      {elements.length > 0 && (() => {
        const globalLayers = getOrderedLayers(doc).map((l) => l.key);
        const elementById = new Map(elements.map((el) => [el.id, el]));
        const orderedElements = globalLayers
          .filter((k) => k.startsWith("el:"))
          .map((k) => elementById.get(k.slice(3)))
          .filter((el): el is ElementOverlayItem => Boolean(el));

        return (
        <div className="space-y-3 border-t border-rc-border pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
              Elements ({orderedElements.length})
            </p>
            <span className="text-[9.5px] text-rc-muted">Global #1 Top → #{globalLayers.length} Back</span>
          </div>
          {!doc.bgRemoval?.transparentVideoUrl && (
            <div className="space-y-2 rounded-lg border border-rc-accent-start/35 bg-rc-accent-start/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-rc-muted">
              <p>
                {doc.bgRemoval?.maskVideoKey
                  ? "This clip's background was removed before subject cutout layering was enabled. Click below to put shapes behind the person/bottle immediately:"
                  : "To place shapes behind the bottle/person while keeping captions on top, open the BG tab and remove background (or click Enable Subject Cutout)."}
              </p>
              {doc.bgRemoval?.maskVideoKey && (
                <Button
                  size="sm"
                  variant="primary"
                  fullWidth
                  isLoading={fixingCutout}
                  loadingText="Enabling cutout…"
                  onClick={() => {
                    const bg = doc.bgRemoval;
                    if (!bg?.maskVideoKey) return;
                    setFixingCutout(true);
                    void exportTransparentWebm(doc.clipId, {
                      mode: bg.mode,
                      feather: bg.feather,
                      keyColor: bg.keyColor,
                      similarity: bg.similarity,
                      smoothness: bg.smoothness,
                      maskVideoKey: bg.maskVideoKey,
                      maskFps: bg.maskFps,
                    })
                      .then((res) => {
                        mutateDoc((draft) => {
                          const nextDraft = {
                            ...draft,
                            bgRemoval: res.clip.editDoc.bgRemoval,
                          };
                          return {
                            ...nextDraft,
                            layerOrder: insertSubjectLayerInOrder(nextDraft),
                          };
                        });
                        toast.success(
                          "Subject cutout enabled",
                          "Shapes now appear behind the video subject and caption."
                        );
                      })
                      .catch((err) => {
                        toast.error(
                          "Could not enable subject cutout",
                          err instanceof Error ? err.message : undefined
                        );
                      })
                      .finally(() => setFixingCutout(false));
                  }}
                >
                  Put Shapes Behind Video Subject
                </Button>
              )}
            </div>
          )}
          {orderedElements.map((el) => {
            const globalIndex = globalLayers.indexOf(`el:${el.id}`);
            const preset = getElementPreset(el.presetId);
            const isVideo = el.kind === "video";
            const isText = el.kind === "text";
            const supportsLabel = isText || Boolean(preset?.supportsLabel);
            const isUploadedMedia =
              el.presetId === "photo-upload" ||
              el.presetId === "shape-upload" ||
              el.presetId === "graphic-upload" ||
              el.presetId === "video-upload";

            return (
              <div
                key={el.id}
                className="space-y-2.5 rounded-rc-md border border-rc-border bg-rc-bg/70 p-3"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0 rounded bg-rc-accent-start/20 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#FF9566]">
                      #{globalIndex + 1}
                    </span>
                    <span className="shrink-0 rounded bg-rc-raised px-1.5 py-0.5 text-[9px] font-semibold uppercase text-rc-muted">
                      {el.kind}
                    </span>
                    <span className="truncate text-xs font-semibold text-rc-text">{el.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={globalIndex <= 0}
                      title="Move layer forward (above previous)"
                      aria-label={`Move ${el.name} forward`}
                      onClick={() => moveCanvasLayer(`el:${el.id}`, "up")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-rc-muted hover:bg-white/8 hover:text-rc-text disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={globalIndex >= globalLayers.length - 1}
                      title="Move layer backward (behind next)"
                      aria-label={`Move ${el.name} backward`}
                      onClick={() => moveCanvasLayer(`el:${el.id}`, "down")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-rc-muted hover:bg-white/8 hover:text-rc-text disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${el.name}`}
                      onClick={() => removeElement(el.id)}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-rc-muted hover:bg-rc-danger/15 hover:text-rc-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Timing */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-rc-muted">From (f)</span>
                    <input
                      type="number"
                      value={el.from}
                      onChange={(e) => updateElement(el.id, { from: Number(e.target.value) })}
                      className="w-full rounded-md border border-white/8 bg-rc-surface px-2 py-1 font-mono text-[11px] text-rc-text"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-rc-muted">To (f)</span>
                    <input
                      type="number"
                      value={el.to}
                      onChange={(e) => updateElement(el.id, { to: Number(e.target.value) })}
                      className="w-full rounded-md border border-white/8 bg-rc-surface px-2 py-1 font-mono text-[11px] text-rc-text"
                    />
                  </label>
                </div>

                {/* Label text & Font Family for text elements and badges/ribbons/pills */}
                {supportsLabel && (
                  <div className="space-y-2">
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-rc-muted">
                        {isText ? "Text" : "Label Text"}
                      </span>
                      {isText ? (
                        <textarea
                          rows={2}
                          maxLength={240}
                          value={el.label ?? ""}
                          onChange={(e) =>
                            updateElement(el.id, {
                              label: e.target.value,
                              name: e.target.value.trim().slice(0, 28) || "Text",
                            })
                          }
                          className="w-full resize-none rounded-md border border-white/8 bg-rc-surface px-2 py-1.5 text-[11px] text-rc-text outline-none focus:border-rc-accent-start"
                        />
                      ) : (
                        <input
                          type="text"
                          maxLength={60}
                          value={el.label ?? ""}
                          onChange={(e) => updateElement(el.id, { label: e.target.value })}
                          className="w-full rounded-md border border-white/8 bg-rc-surface px-2 py-1 text-[11px] text-rc-text outline-none focus:border-rc-accent-start"
                        />
                      )}
                    </label>

                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-rc-muted">Font Family</span>
                      <select
                        value={el.fontFamily ?? "space-grotesk"}
                        onChange={(e) => updateElement(el.id, { fontFamily: e.target.value })}
                        style={{ fontFamily: getElementFontCss(el.fontFamily ?? "space-grotesk") }}
                        className="h-8 w-full rounded-md border border-white/8 bg-rc-surface px-2 text-[11px] text-rc-text outline-none focus:border-rc-accent-start"
                      >
                        {ELEMENT_FONT_FAMILIES.map((font) => (
                          <option
                            key={font.id}
                            value={font.id}
                            style={{ fontFamily: font.cssFamily }}
                          >
                            {font.label} ({font.category})
                          </option>
                        ))}
                      </select>
                    </label>

                    {isText && (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="space-y-0.5">
                            <span className="text-[10px] text-rc-muted">Weight</span>
                            <select
                              value={el.fontWeight ?? 700}
                              onChange={(e) =>
                                updateElement(el.id, { fontWeight: Number(e.target.value) })
                              }
                              className="h-7 w-full rounded-md border border-white/8 bg-rc-surface px-2 text-[10.5px] text-rc-text outline-none"
                            >
                              {FONT_WEIGHTS.map((w) => (
                                <option key={w.value} value={w.value}>
                                  {w.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="space-y-0.5">
                            <span className="text-[10px] text-rc-muted">Align</span>
                            <div className="grid h-7 grid-cols-3 gap-1">
                              {(
                                [
                                  { id: "left", icon: AlignLeft, label: "Align left" },
                                  { id: "center", icon: AlignCenter, label: "Align center" },
                                  { id: "right", icon: AlignRight, label: "Align right" },
                                ] as Array<{
                                  id: ElementTextAlign;
                                  icon: React.ComponentType<{ className?: string }>;
                                  label: string;
                                }>
                              ).map(({ id, icon: Icon, label }) => {
                                const active = (el.textAlign ?? "center") === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    aria-label={label}
                                    aria-pressed={active}
                                    onClick={() => updateElement(el.id, { textAlign: id })}
                                    className={cn(
                                      "inline-flex items-center justify-center rounded-md border transition-colors",
                                      active
                                        ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                                        : "border-white/8 bg-rc-surface text-rc-muted hover:text-rc-text"
                                    )}
                                  >
                                    <Icon className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <Slider
                            label="Font Size"
                            value={el.fontSize ?? 72}
                            min={20}
                            max={200}
                            unit="px"
                            onChange={(fontSize) => updateElement(el.id, { fontSize })}
                          />
                          <Slider
                            label="Spacing"
                            value={el.letterSpacing ?? 0}
                            min={-4}
                            max={20}
                            unit="px"
                            onChange={(letterSpacing) => updateElement(el.id, { letterSpacing })}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            aria-pressed={el.textShadow !== false}
                            onClick={() =>
                              updateElement(el.id, { textShadow: el.textShadow === false })
                            }
                            className={cn(
                              "h-7 rounded-md border px-2 text-[10.5px] font-medium transition-colors",
                              el.textShadow !== false
                                ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                                : "border-white/8 bg-rc-surface text-rc-muted hover:text-rc-text"
                            )}
                          >
                            Shadow: {el.textShadow !== false ? "On" : "Off"}
                          </button>
                          <div className="flex h-7 items-center justify-between gap-1 rounded-md border border-white/8 bg-rc-surface px-2 text-[10px] text-rc-muted">
                            <button
                              type="button"
                              onClick={() =>
                                updateElement(el.id, {
                                  textBgColor: el.textBgColor ? "" : "#FF3D77",
                                })
                              }
                              className={cn(
                                "text-left font-medium",
                                el.textBgColor ? "text-white" : "text-rc-muted"
                              )}
                            >
                              BG: {el.textBgColor ? "On" : "Off"}
                            </button>
                            {el.textBgColor && (
                              <input
                                type="color"
                                aria-label="Text background color"
                                value={el.textBgColor}
                                onChange={(e) =>
                                  updateElement(el.id, { textBgColor: e.target.value })
                                }
                                className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
                              />
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Transform sliders (for non-full-frame overlays) */}
                {!isVideo && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <Slider
                        label="X"
                        value={Math.round(el.x * 100)}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(pct) => updateElement(el.id, { x: Number((pct / 100).toFixed(2)) })}
                      />
                      <Slider
                        label="Y"
                        value={Math.round(el.y * 100)}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(pct) => updateElement(el.id, { y: Number((pct / 100).toFixed(2)) })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Slider
                        label="Size"
                        value={Math.round(el.scale * 100)}
                        min={8}
                        max={120}
                        unit="%"
                        onChange={(pct) => updateElement(el.id, { scale: Number((pct / 100).toFixed(2)) })}
                      />
                      <Slider
                        label="Rotate"
                        value={el.rotation}
                        min={-180}
                        max={180}
                        unit="°"
                        onChange={(rotation) => updateElement(el.id, { rotation })}
                      />
                    </div>
                  </>
                )}

                <Slider
                  label="Opacity"
                  value={Math.round(el.opacity * 100)}
                  min={5}
                  max={100}
                  unit="%"
                  onChange={(pct) => updateElement(el.id, { opacity: Number((pct / 100).toFixed(2)) })}
                />

                {/* Layer Order (Send Behind / Bring Front relative to image overlays) */}
                {(() => {
                  const activeLayer = el.layer ?? "front";
                  return (
                    <div className="space-y-1">
                      <span className="text-[10px] text-rc-muted">Layer Order</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          aria-pressed={activeLayer === "behind"}
                          onClick={() => updateElement(el.id, { layer: "behind" })}
                          className={cn(
                            "rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors rc-focus-ring",
                            activeLayer === "behind"
                              ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                              : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
                          )}
                        >
                          Behind Image
                        </button>
                        <button
                          type="button"
                          aria-pressed={activeLayer === "front"}
                          onClick={() => updateElement(el.id, { layer: "front" })}
                          className={cn(
                            "rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors rc-focus-ring",
                            activeLayer === "front"
                              ? "border-rc-accent-start/70 bg-rc-accent-start/15 text-white"
                              : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
                          )}
                        >
                          In Front
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Colors (for shapes, graphics, photo backdrops, video overlays) */}
                {!isUploadedMedia && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between rounded-md border border-white/8 bg-rc-surface px-2 py-1 text-[10px] text-rc-muted">
                      <span>Color</span>
                      <input
                        type="color"
                        value={el.color ?? "#FF7A45"}
                        onChange={(e) => updateElement(el.id, { color: e.target.value })}
                        className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-md border border-white/8 bg-rc-surface px-2 py-1 text-[10px] text-rc-muted">
                      <span>Accent</span>
                      <input
                        type="color"
                        value={el.accentColor ?? "#FFFFFF"}
                        onChange={(e) => updateElement(el.id, { accentColor: e.target.value })}
                        className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </label>
                  </div>
                )}

                {/* Blend mode for video overlays */}
                {isVideo && (
                  <label className="flex items-center justify-between gap-2 text-[10.5px] text-rc-muted">
                    <span>Blend Mode</span>
                    <select
                      value={el.blendMode ?? "screen"}
                      onChange={(e) =>
                        updateElement(el.id, { blendMode: e.target.value as ElementBlendMode })
                      }
                      className="rounded-md border border-rc-border bg-rc-surface px-2 py-1 text-[10.5px] text-rc-text outline-none"
                    >
                      {BLEND_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            );
          })}
        </div>
        );
      })()}
    </div>
  );
}
