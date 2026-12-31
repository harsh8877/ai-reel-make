"use client";

import * as React from "react";
import {
  Calendar,
  Camera,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button, Slider, toast } from "@/components/ui";
import {
  createSocialPost,
  deleteSocialPost,
  generateClipMetadata,
  listSocialPosts,
  saveClipCover,
  updateClip,
  type ApiSocialPost,
  type MetadataLanguage,
  type MetadataTone,
  type SocialPlatform,
} from "@/lib/api";
import {
  DEFAULT_COVER_CONFIG,
  useEditDocStore,
} from "@/stores/edit-doc-store";
import { formatDuration } from "@/lib/format";
import type { ApiClip } from "@/types/reel";
import { cn } from "@/lib/cn";

interface CoverPanelProps {
  clip: ApiClip;
  onClipUpdated: (clip: ApiClip) => void;
}

const TONE_OPTIONS: Array<{ value: MetadataTone; label: string }> = [
  { value: "punchy", label: "Punchy" },
  { value: "educational", label: "Educational" },
  { value: "casual", label: "Casual" },
  { value: "professional", label: "Professional" },
];

const LANGUAGE_OPTIONS: Array<{ value: MetadataLanguage; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
  { value: "gu", label: "Gujarati" },
];

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0]!;

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]!}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i]!;
    }
  }
  lines.push(current);
  return lines.slice(0, 4);
}

function loadCorsImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          "Could not read image pixels. Verify Cloudflare R2 CORS allows GET from this origin."
        )
      );
    img.src = src;
  });
}

function normalizeHashtag(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return null;
  const withHash = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
  return withHash.length > 1 ? withHash.slice(0, 60) : null;
}

export function CoverPanel({ clip, onClipUpdated }: CoverPanelProps) {
  const doc = useEditDocStore((s) => s.doc);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const updateCover = useEditDocStore((s) => s.updateCover);

  const cover = doc?.cover ?? DEFAULT_COVER_CONFIG;
  const baseImageUrl = clip.coverUrl ?? clip.thumbnailUrl ?? null;

  const [isCapturingFrame, setIsCapturingFrame] = React.useState(false);
  const [isSavingCover, setIsSavingCover] = React.useState(false);
  const [coverError, setCoverError] = React.useState<string | null>(null);

  // Post metadata form state synced with the clip
  const [title, setTitle] = React.useState(clip.title);
  const [caption, setCaption] = React.useState(clip.caption ?? "");
  const [hashtags, setHashtags] = React.useState<string[]>(clip.hashtags ?? []);
  const [tagDraft, setTagDraft] = React.useState("");

  const [tone, setTone] = React.useState<MetadataTone>("punchy");
  const [language, setLanguage] = React.useState<MetadataLanguage>("auto");
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [isSavingPost, setIsSavingPost] = React.useState(false);

  // Social Direct Publish / Schedule state
  const [socialPlatform, setSocialPlatform] = React.useState<SocialPlatform>("instagram_reels");
  const [scheduleInput, setScheduleInput] = React.useState("");
  const [socialPosts, setSocialPosts] = React.useState<ApiSocialPost[]>([]);
  const [connectors, setConnectors] = React.useState({
    instagramReels: false,
    youtubeShorts: false,
  });
  const [isScheduling, setIsScheduling] = React.useState(false);

  React.useEffect(() => {
    listSocialPosts(clip._id)
      .then((res) => {
        setSocialPosts(res.posts);
        setConnectors(res.connectors);
      })
      .catch(() => undefined);
  }, [clip._id]);

  const handleScheduleSocial = async (publishNow: boolean) => {
    setIsScheduling(true);
    try {
      const scheduledAt =
        !publishNow && scheduleInput
          ? new Date(scheduleInput).toISOString()
          : new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const res = await createSocialPost({
        clipId: clip._id,
        platform: socialPlatform,
        title: title.trim() || clip.title,
        caption: caption.trim(),
        hashtags,
        scheduledAt,
        publishNow,
      });
      setSocialPosts((prev) => [res.post, ...prev]);
      toast.success(
        publishNow ? "Queued for publishing" : "Post scheduled",
        res.post.externalNote || "Saved to your publish calendar."
      );
    } catch (err) {
      toast.error(
        "Scheduling failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsScheduling(false);
    }
  };

  const handleDeleteSocial = async (postId: string) => {
    try {
      await deleteSocialPost(postId);
      setSocialPosts((prev) => prev.filter((p) => p._id !== postId));
      toast.success("Scheduled post removed");
    } catch (err) {
      toast.error("Delete failed", err instanceof Error ? err.message : undefined);
    }
  };
  const [metadataError, setMetadataError] = React.useState<string | null>(null);
  const [copiedField, setCopiedField] = React.useState<string | null>(null);

  React.useEffect(() => {
    setTitle(clip.title);
    setCaption(clip.caption ?? "");
    setHashtags(clip.hashtags ?? []);
  }, [clip._id, clip.title, clip.caption, clip.hashtags]);

  const isPostDirty =
    title !== clip.title ||
    caption !== (clip.caption ?? "") ||
    JSON.stringify(hashtags) !== JSON.stringify(clip.hashtags ?? []);

  const flashCopied = (key: string) => {
    setCopiedField(key);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === key ? null : prev));
    }, 1600);
  };

  const copyText = async (key: string, value: string, label: string) => {
    if (!value.trim()) return;
    try {
      await navigator.clipboard.writeText(value);
      flashCopied(key);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Copy failed", "Clipboard permission was denied.");
    }
  };

  const handleCaptureFrame = async () => {
    if (!doc) return;
    setIsCapturingFrame(true);
    setCoverError(null);
    try {
      const result = await saveClipCover(clip._id, {
        frame: currentFrame,
        fps: doc.fps,
      });
      updateCover({ frame: currentFrame });
      onClipUpdated({ ...clip, coverUrl: result.coverUrl });
      toast.success(
        "Cover frame updated",
        `Extracted frame ${currentFrame} (${formatDuration(currentFrame / doc.fps)}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to extract cover frame.";
      setCoverError(msg);
      toast.error("Frame capture failed", msg);
    } finally {
      setIsCapturingFrame(false);
    }
  };

  const handleSaveBakedCover = async () => {
    if (!baseImageUrl) {
      setCoverError("Capture a cover frame first before saving an edited cover.");
      return;
    }

    setIsSavingCover(true);
    setCoverError(null);
    try {
      const img = await loadCorsImage(baseImageUrl);
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D context is unavailable.");

      // Object-cover draw into 1080×1920
      const targetRatio = 1080 / 1920;
      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (imgRatio > targetRatio) {
        sw = img.naturalHeight * targetRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / targetRatio;
        sy = (img.naturalHeight - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 1080, 1920);

      // Gradient scrim overlay
      const scrimAlpha = Math.max(0, Math.min(1, cover.scrimOpacity));
      if (scrimAlpha > 0) {
        const grad = ctx.createLinearGradient(0, 0, 0, 1920);
        grad.addColorStop(0, `rgba(11, 11, 15, ${(scrimAlpha * 0.45).toFixed(2)})`);
        grad.addColorStop(0.5, `rgba(11, 11, 15, ${(scrimAlpha * 0.35).toFixed(2)})`);
        grad.addColorStop(1, `rgba(11, 11, 15, ${Math.min(0.92, scrimAlpha * 1.15).toFixed(2)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1080, 1920);
      }

      // Headline text + accent bar
      const headline = cover.headline.trim();
      if (headline) {
        ctx.font = "800 84px 'Space Grotesk', Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const lines = wrapCanvasText(ctx, headline, 900);
        const lineHeight = 98;
        const blockHeight = lines.length * lineHeight;
        const centerY = (cover.positionY / 100) * 1920;
        const startY = centerY - blockHeight / 2 + lineHeight / 2;

        // Accent pill bar above headline
        const barWidth = 148;
        const barHeight = 14;
        const barY = startY - lineHeight * 0.65 - 24;
        ctx.fillStyle = cover.accentColor;
        ctx.beginPath();
        ctx.roundRect((1080 - barWidth) / 2, barY, barWidth, barHeight, 999);
        ctx.fill();

        // Crisp dark shadow for legibility
        ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
        ctx.shadowBlur = 28;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = cover.textColor;

        lines.forEach((line, idx) => {
          ctx.fillText(line, 540, startY + idx * lineHeight);
        });
      }

      const imageDataUrl = canvas.toDataURL("image/jpeg", 0.9);
      const result = await saveClipCover(clip._id, { imageDataUrl });
      onClipUpdated({ ...clip, coverUrl: result.coverUrl });

      if (doc) {
        await updateClip(clip._id, { editDoc: doc }).catch(() => undefined);
      }

      toast.success("Cover saved", "1080×1920 cover image uploaded to Cloudflare R2.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save cover image.";
      setCoverError(msg);
      toast.error("Cover save failed", msg);
    } finally {
      setIsSavingCover(false);
    }
  };

  const handleGenerateMetadata = async () => {
    if (!doc) return;
    setIsGenerating(true);
    setMetadataError(null);
    try {
      const result = await generateClipMetadata(clip._id, {
        language,
        tone,
        editDoc: doc,
      });
      setTitle(result.title);
      setCaption(result.caption);
      setHashtags(result.hashtags);
      toast.success("Post copy generated", "Review, edit, copy, or save with your reel.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate post copy.";
      setMetadataError(msg);
      toast.error("Generation failed", msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddHashtag = () => {
    const normalized = normalizeHashtag(tagDraft);
    if (!normalized) return;
    if (hashtags.some((t) => t.toLowerCase() === normalized.toLowerCase())) {
      setTagDraft("");
      return;
    }
    if (hashtags.length >= 30) {
      toast.error("Limit reached", "Maximum 30 hashtags per reel.");
      return;
    }
    setHashtags((prev) => [...prev, normalized]);
    setTagDraft("");
  };

  const handleSavePostDetails = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setMetadataError("Title cannot be empty.");
      return;
    }

    setIsSavingPost(true);
    setMetadataError(null);
    try {
      const updated = await updateClip(clip._id, {
        title: trimmedTitle,
        caption: caption.trim(),
        hashtags,
        ...(doc ? { editDoc: doc } : {}),
      });
      onClipUpdated(updated);
      toast.success("Post details saved", "Title, caption, and hashtags stored with this reel.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save post details.";
      setMetadataError(msg);
      toast.error("Save failed", msg);
    } finally {
      setIsSavingPost(false);
    }
  };

  if (!doc) return null;

  const fullPostText = [caption.trim(), hashtags.join(" ")].filter(Boolean).join("\n\n");

  return (
    <div className="space-y-6">
      {/* SECTION 1: COVER FRAME PICKER & EDITOR */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-xs font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Cover Frame
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-rc-muted">
            Playhead: {currentFrame}f ({formatDuration(currentFrame / doc.fps)})
          </span>
        </div>

        {/* Live 9:16 Preview */}
        <div className="mx-auto w-full max-w-49">
          <div className="relative aspect-9/16 w-full overflow-hidden rounded-2xl border border-white/15 bg-rc-bg shadow-rc-md">
            {baseImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={baseImageUrl}
                alt={`Cover preview for ${clip.title}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-rc-raised/60 p-4 text-center">
                <ImagePlus className="h-6 w-6 text-rc-muted" aria-hidden="true" />
                <p className="text-[11px] text-rc-muted">Capture a frame to start</p>
              </div>
            )}

            {/* Scrim preview */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `linear-gradient(to bottom, rgba(11,11,15,${(cover.scrimOpacity * 0.45).toFixed(2)}), rgba(11,11,15,${(cover.scrimOpacity * 0.35).toFixed(2)}), rgba(11,11,15,${Math.min(0.92, cover.scrimOpacity * 1.15).toFixed(2)}))`,
              }}
            />

            {/* Headline preview */}
            {cover.headline.trim() && (
              <div
                className="pointer-events-none absolute inset-x-3 -translate-y-1/2 text-center"
                style={{ top: `${cover.positionY}%` }}
              >
                <span
                  aria-hidden="true"
                  className="mx-auto mb-1.5 block h-1 w-7 rounded-full"
                  style={{ backgroundColor: cover.accentColor }}
                />
                <p
                  className="font-heading text-[13px] font-extrabold leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
                  style={{ color: cover.textColor }}
                >
                  {cover.headline}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Cover Actions */}
        <div className="grid grid-cols-1 gap-2">
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            isLoading={isCapturingFrame}
            loadingText="Extracting frame…"
            leftIcon={<Camera className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleCaptureFrame()}
          >
            Use Playhead Frame
          </Button>
          <Button
            size="sm"
            variant="primary"
            fullWidth
            isLoading={isSavingCover}
            loadingText="Saving 1080×1920…"
            leftIcon={<Save className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleSaveBakedCover()}
          >
            Save Edited Cover
          </Button>
        </div>

        {coverError && (
          <p className="rounded-[10px] border border-rc-danger/35 bg-rc-danger/10 px-3 py-2 text-[11px] text-rc-danger">
            {coverError}
          </p>
        )}

        {/* Headline + Styling Controls */}
        <div className="space-y-3 rounded-[14px] border border-rc-border bg-rc-bg/60 p-3">
          <div className="space-y-1.5">
            <label
              htmlFor="cover-headline"
              className="text-[11px] font-medium text-rc-muted"
            >
              Cover headline
            </label>
            <input
              id="cover-headline"
              type="text"
              maxLength={120}
              value={cover.headline}
              onChange={(e) => updateCover({ headline: e.target.value })}
              placeholder="e.g. 3 mistakes killing retention"
              className="h-9 w-full rounded-[10px] border border-rc-border bg-rc-surface px-3 text-xs text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-rc-muted">Text colour</span>
              <div className="flex items-center gap-2 rounded-[10px] border border-rc-border bg-rc-surface px-2 py-1.5">
                <input
                  type="color"
                  value={cover.textColor}
                  onChange={(e) => updateCover({ textColor: e.target.value })}
                  className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  aria-label="Cover text colour"
                />
                <span className="font-mono text-[10px] uppercase text-rc-muted">
                  {cover.textColor}
                </span>
              </div>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-rc-muted">Accent bar</span>
              <div className="flex items-center gap-2 rounded-[10px] border border-rc-border bg-rc-surface px-2 py-1.5">
                <input
                  type="color"
                  value={cover.accentColor}
                  onChange={(e) => updateCover({ accentColor: e.target.value })}
                  className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  aria-label="Cover accent colour"
                />
                <span className="font-mono text-[10px] uppercase text-rc-muted">
                  {cover.accentColor}
                </span>
              </div>
            </label>
          </div>

          <Slider
            label="Vertical position"
            value={cover.positionY}
            min={15}
            max={88}
            step={1}
            unit="%"
            onChange={(val) => updateCover({ positionY: val })}
          />

          <Slider
            label="Dark scrim"
            value={Math.round(cover.scrimOpacity * 100)}
            min={0}
            max={90}
            step={5}
            unit="%"
            onChange={(val) => updateCover({ scrimOpacity: val / 100 })}
          />
        </div>
      </section>

      <hr className="border-rc-border" />

      {/* SECTION 2: AI TITLE, CAPTION & HASHTAGS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-xs font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Post Copy & Hashtags
          </h3>
          {isPostDirty && (
            <span className="rounded-full border border-rc-accent-start/40 bg-rc-accent-start/10 px-2 py-0.5 text-[10px] font-medium text-[#FF8866]">
              Unsaved
            </span>
          )}
        </div>

        {/* AI Generator Controls */}
        <div className="space-y-2.5 rounded-[14px] border border-rc-border bg-rc-bg/60 p-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-rc-muted">Tone</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as MetadataTone)}
                className="h-8 w-full rounded-[10px] border border-rc-border bg-rc-surface px-2 text-xs text-rc-text rc-focus-ring"
              >
                {TONE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-rc-muted">Language</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as MetadataLanguage)}
                className="h-8 w-full rounded-[10px] border border-rc-border bg-rc-surface px-2 text-xs text-rc-text rc-focus-ring"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <Button
            size="sm"
            variant="primary"
            fullWidth
            isLoading={isGenerating}
            loadingText="Generating from transcript…"
            leftIcon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void handleGenerateMetadata()}
          >
            Generate with AI
          </Button>
        </div>

        {metadataError && (
          <p className="rounded-[10px] border border-rc-danger/35 bg-rc-danger/10 px-3 py-2 text-[11px] text-rc-danger">
            {metadataError}
          </p>
        )}

        {/* Title */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="post-title" className="text-[11px] font-medium text-rc-muted">
              Title
            </label>
            <button
              type="button"
              onClick={() => void copyText("title", title, "Title")}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
            >
              {copiedField === "title" ? (
                <Check className="h-3 w-3 text-rc-success" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              Copy
            </button>
          </div>
          <input
            id="post-title"
            type="text"
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Reel title"
            className="h-9 w-full rounded-[10px] border border-rc-border bg-rc-surface px-3 text-xs text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
          />
        </div>

        {/* Caption */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="post-caption" className="text-[11px] font-medium text-rc-muted">
              Caption ({caption.length}/2200)
            </label>
            <button
              type="button"
              onClick={() => void copyText("caption", caption, "Caption")}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
            >
              {copiedField === "caption" ? (
                <Check className="h-3 w-3 text-rc-success" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              Copy
            </button>
          </div>
          <textarea
            id="post-caption"
            rows={4}
            maxLength={2200}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Write or generate a scroll-stopping caption…"
            className="w-full resize-y rounded-[10px] border border-rc-border bg-rc-surface px-3 py-2 text-xs leading-relaxed text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
          />
        </div>

        {/* Hashtags */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-rc-muted">
              Hashtags ({hashtags.length}/30)
            </span>
            <button
              type="button"
              onClick={() => void copyText("hashtags", hashtags.join(" "), "Hashtags")}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
            >
              {copiedField === "hashtags" ? (
                <Check className="h-3 w-3 text-rc-success" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              Copy
            </button>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddHashtag();
                }
              }}
              placeholder="Add hashtag (e.g. storytelling)"
              className="h-8 flex-1 rounded-[10px] border border-rc-border bg-rc-surface px-2.5 text-xs text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
            />
            <Button
              size="sm"
              variant="secondary"
              aria-label="Add hashtag"
              onClick={handleAddHashtag}
              className="h-8 px-2.5"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>

          {hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {hashtags.map((tag) => (
                <span
                  key={tag}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border border-white/10 bg-rc-raised px-2.5 py-1 text-[11px] font-medium text-rc-text"
                  )}
                >
                  {tag}
                  <button
                    type="button"
                    aria-label={`Remove ${tag}`}
                    onClick={() => setHashtags((prev) => prev.filter((t) => t !== tag))}
                    className="rounded-full p-0.5 text-rc-muted transition-colors hover:bg-white/10 hover:text-white rc-focus-ring"
                  >
                    <X className="h-2.5 w-2.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Actions */}
        <div className="grid grid-cols-1 gap-2 pt-1">
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            disabled={!fullPostText}
            leftIcon={
              copiedField === "full" ? (
                <Check className="h-3.5 w-3.5 text-rc-success" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
            onClick={() => void copyText("full", fullPostText, "Full post")}
          >
            Copy Full Post
          </Button>
          <Button
            size="sm"
            variant="primary"
            fullWidth
            isLoading={isSavingPost}
            loadingText="Saving…"
            leftIcon={
              isSavingPost ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
            onClick={() => void handleSavePostDetails()}
          >
            Save Post Details
          </Button>
        </div>
      </section>

      {/* Social Direct Publish & Schedule */}
      <section className="space-y-3 rounded-rc-md border border-rc-border bg-rc-bg/65 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-text">
            <Calendar className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
            Direct Publish / Schedule
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: "instagram_reels", label: "Instagram Reels", ok: connectors.instagramReels },
              { id: "youtube_shorts", label: "YouTube Shorts", ok: connectors.youtubeShorts },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSocialPlatform(p.id)}
              className={cn(
                "rounded-lg border px-2 py-2 text-left text-[10.5px] transition-colors",
                socialPlatform === p.id
                  ? "border-rc-accent-start/70 bg-rc-accent-start/12 text-white"
                  : "border-rc-border bg-rc-surface text-rc-muted hover:text-rc-text"
              )}
            >
              <span className="block font-semibold">{p.label}</span>
              <span className="block text-[9px] opacity-80">
                {p.ok ? "Connected" : "Schedule queue"}
              </span>
            </button>
          ))}
        </div>

        <input
          type="datetime-local"
          value={scheduleInput}
          onChange={(e) => setScheduleInput(e.target.value)}
          aria-label="Schedule date and time"
          className="h-8 w-full rounded-lg border border-rc-border bg-rc-surface px-2.5 text-[11px] text-rc-text outline-none focus:border-rc-accent-start"
        />

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={isScheduling}
            leftIcon={<Calendar className="h-3 w-3" aria-hidden="true" />}
            onClick={() => void handleScheduleSocial(false)}
            className="h-8 text-[11px]"
          >
            Schedule
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={isScheduling}
            leftIcon={<Send className="h-3 w-3" aria-hidden="true" />}
            onClick={() => void handleScheduleSocial(true)}
            className="h-8 text-[11px]"
          >
            Publish Now
          </Button>
        </div>

        {socialPosts.length > 0 && (
          <div className="space-y-1.5 border-t border-rc-border/70 pt-2">
            {socialPosts.map((post) => (
              <div
                key={post._id}
                className="flex items-start justify-between gap-2 rounded-lg border border-rc-border bg-rc-surface px-2.5 py-2 text-[10.5px]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-rc-text">
                    {post.platform === "instagram_reels" ? "Instagram Reels" : "YouTube Shorts"} ·{" "}
                    <span className="text-[#FF9566]">{post.status}</span>
                  </p>
                  <p className="text-rc-muted">
                    {new Date(post.scheduledAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Delete scheduled post"
                  onClick={() => void handleDeleteSocial(post._id)}
                  className="text-rc-muted hover:text-rc-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
