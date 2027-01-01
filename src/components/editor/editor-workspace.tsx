"use client";

import * as React from "react";
import Link from "next/link";
import { Player, type PlayerRef } from "@remotion/player";
import {
  ArrowLeft,
  AlertCircle,
  Captions,
  Check,
  Code2,
  Columns2,
  Copy,
  Download,
  Eraser,
  Flame,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  MessageSquareText,
  Move,
  Music,
  Palette,
  Redo2,
  RefreshCw,
  Scissors,
  Shapes,
  Share2,
  Sparkles,
  Undo2,
  Wand2,
  Zap,
} from "lucide-react";
import { AuthGate } from "@/components/auth/auth-gate";
import { Button, Card, Modal, ProgressBar, Tabs, Tooltip, toast } from "@/components/ui";
import { ReelComposition } from "./remotion/reel-composition";
import { SubtitlesPanel } from "./panels/subtitles-panel";
import { EffectsPanel } from "./panels/effects-panel";
import { BgRemovalPanel } from "./panels/bg-removal-panel";
import { ColourPanel } from "./panels/colour-panel";
import { CleanupPanel } from "./panels/cleanup-panel";
import { MediaPanel } from "./panels/media-panel";
import { ElementsPanel } from "./panels/elements-panel";
import { CoverPanel } from "./panels/cover-panel";
import { ClientNotesPanel } from "./panels/client-notes-panel";
import { HookPanel } from "./panels/hook-panel";
import { SkillsPanel } from "./panels/skills-panel";
import { ChatPanel } from "./panels/chat-panel";
import { EditorTimeline } from "./editor-timeline";
import { CanvasDragOverlay } from "./canvas-drag-overlay";
import { EditorBottomSheet } from "./editor-bottom-sheet";
import {
  createOrGetReviewLink,
  exportClip,
  generateClipThumbnails,
  getClip,
  getJobStatus,
  getProject,
  updateClip,
  type ExportAspectRatio,
  type ExportFps,
  type ExportQuality,
} from "@/lib/api";
import {
  buildSrtFromWords,
  buildVttFromWords,
  downloadSrtFile,
  downloadVttFile,
} from "@/lib/srt";
import {
  EDITOR_FPS,
  getEffectiveSegments,
  useEditDocStore,
} from "@/stores/edit-doc-store";
import { useFavouritesStore } from "@/stores/favourites-store";
import type { ApiClip, ApiProject } from "@/types/reel";
import { cn } from "@/lib/cn";

type LeftTabId = "skills" | "subtitles" | "bg" | "elements" | "effects" | "colour" | "cleanup" | "media" | "hook" | "notes" | "post";
type MobileSheetId = LeftTabId | "chat" | null;
type SaveState = "idle" | "saving" | "saved" | "error";

export function EditorWorkspace({ clipId }: { clipId: string }) {
  return (
    <AuthGate
      title="Sign in to open the editor"
      description="Continue with Google to load your clip, autosave edits, chat with the assistant, and export 1080×1920 MP4."
    >
      <EditorWorkspaceInner clipId={clipId} />
    </AuthGate>
  );
}

function EditorWorkspaceInner({ clipId }: { clipId: string }) {
  const doc = useEditDocStore((s) => s.doc);
  const totalFrames = useEditDocStore((s) => s.totalFrames);
  const pastCount = useEditDocStore((s) => s.past.length);
  const futureCount = useEditDocStore((s) => s.future.length);
  const isPlaying = useEditDocStore((s) => s.isPlaying);
  const initDoc = useEditDocStore((s) => s.initDoc);
  const setCurrentFrame = useEditDocStore((s) => s.setCurrentFrame);
  const setIsPlaying = useEditDocStore((s) => s.setIsPlaying);
  const undo = useEditDocStore((s) => s.undo);
  const redo = useEditDocStore((s) => s.redo);

  const playerRef = React.useRef<PlayerRef>(null);
  const exportPollRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const autosaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedJsonRef = React.useRef<string>("");

  const [loadStatus, setLoadStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = React.useState("");
  const [clip, setClip] = React.useState<ApiClip | null>(null);
  const [project, setProject] = React.useState<ApiProject | null>(null);
  const [saveState, setSaveState] = React.useState<SaveState>("idle");
  const [filmstripUrls, setFilmstripUrls] = React.useState<string[]>([]);
  const [isGeneratingThumbs, setIsGeneratingThumbs] = React.useState(false);

  const selectedSegmentId = useEditDocStore((s) => s.selectedSegmentId);
  const loopEnabled = useEditDocStore((s) => s.loopEnabled);
  const loopSelection = useEditDocStore((s) => s.loopSelection);
  const setLoopEnabled = useEditDocStore((s) => s.setLoopEnabled);
  const setLoopSelection = useEditDocStore((s) => s.setLoopSelection);
  const splitAtFrame = useEditDocStore((s) => s.splitAtFrame);
  const deleteSegment = useEditDocStore((s) => s.deleteSegment);
  const addMarker = useEditDocStore((s) => s.addMarker);

  const [leftTab, setLeftTab] = React.useState<LeftTabId>("subtitles");
  const [mobileSheet, setMobileSheet] = React.useState<MobileSheetId>(null);
  const [jsonOpen, setJsonOpen] = React.useState(false);

  // Real export state
  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const [exportStatusMessage, setExportStatusMessage] = React.useState("Ready to export");
  const [exportError, setExportError] = React.useState<string | null>(null);
  const [queuePosition, setQueuePosition] = React.useState<number | null>(null);
  const [downloadUrl, setDownloadUrl] = React.useState<string | null>(null);
  const [exportExpiresAt, setExportExpiresAt] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportAspect, setExportAspect] = React.useState<ExportAspectRatio>("9:16");
  const [exportQuality, setExportQuality] = React.useState<ExportQuality>("1080p");
  const [exportFps, setExportFps] = React.useState<ExportFps>(30);
  const [exportPriorityLane, setExportPriorityLane] = React.useState<"priority" | "standard" | null>(null);
  const [isCreatingReview, setIsCreatingReview] = React.useState(false);

  const handleShareReviewLink = async () => {
    if (!clip) return;
    setIsCreatingReview(true);
    try {
      const link = await createOrGetReviewLink(clip._id);
      const url = `${window.location.origin}${link.sharePath}`;
      await navigator.clipboard?.writeText(url);
      toast.success(
        "Client review link copied",
        link.commentsCount > 0
          ? `${link.commentsCount} client comments synced as timeline markers.`
          : "Send this link to clients for timestamped feedback."
      );
    } catch (err) {
      toast.error(
        "Could not create review link",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsCreatingReview(false);
    }
  };

  // Before / After Split Compare Slider
  const [compareOpen, setCompareOpen] = React.useState(false);
  const [dragEditOpen, setDragEditOpen] = React.useState(false);
  const [splitPct, setSplitPct] = React.useState(50);
  const compareRef = React.useRef<HTMLDivElement>(null);
  const beforeVideoRef = React.useRef<HTMLVideoElement>(null);
  const currentFrame = useEditDocStore((s) => s.currentFrame);

  React.useEffect(() => {
    if (!compareOpen || !beforeVideoRef.current) return;
    const targetSec = currentFrame / EDITOR_FPS;
    if (Math.abs(beforeVideoRef.current.currentTime - targetSec) > 0.15) {
      beforeVideoRef.current.currentTime = targetSec;
    }
    if (isPlaying) {
      void beforeVideoRef.current.play().catch(() => undefined);
    } else {
      beforeVideoRef.current.pause();
    }
  }, [compareOpen, currentFrame, isPlaying]);

  const handleComparePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1 && e.pointerType === "mouse") return;
    const rect = compareRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const next = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    setSplitPct(next);
  };

  const clearExportPoll = React.useCallback(() => {
    if (exportPollRef.current) {
      clearTimeout(exportPollRef.current);
      exportPollRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      clearExportPoll();
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [clearExportPoll]);

  const loadClipData = React.useCallback(async () => {
    setLoadStatus("loading");
    setLoadError("");
    try {
      const fetchedClip = await getClip(clipId);
      setClip(fetchedClip);
      setFilmstripUrls(fetchedClip.filmstripUrls ?? []);
      initDoc(fetchedClip.editDoc);
      lastSavedJsonRef.current = JSON.stringify(fetchedClip.editDoc);
      setSaveState("saved");

      const projRes = await getProject(fetchedClip.projectId).catch(() => null);
      if (projRes) setProject(projRes.project);

      setLoadStatus("ready");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load clip.");
      setLoadStatus("error");
    }
  }, [clipId, initDoc]);

  const loadFavourites = useFavouritesStore((s) => s.load);

  React.useEffect(() => {
    void loadClipData();
    void loadFavourites();
  }, [loadClipData, loadFavourites]);

  // Debounced autosave of EditDoc JSON to Express API (`PATCH /api/clips/:clipId`)
  React.useEffect(() => {
    if (loadStatus !== "ready" || !doc || !clip) return;
    const serialized = JSON.stringify(doc);
    if (serialized === lastSavedJsonRef.current) return;

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    setSaveState("saving");

    autosaveTimerRef.current = setTimeout(() => {
      void updateClip(clip._id, { editDoc: doc })
        .then(() => {
          lastSavedJsonRef.current = serialized;
          setSaveState("saved");
        })
        .catch(() => {
          setSaveState("error");
        });
    }, 800);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [doc, clip, loadStatus]);

  // Bi-directional @remotion/player sync + skip deleted segments + loop selection
  React.useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const onFrameUpdate = (event: { detail: { frame: number } }) => {
      const f = event.detail.frame;
      const store = useEditDocStore.getState();

      // 1. Honour active loop selection
      if (store.loopEnabled && store.loopSelection && store.isPlaying) {
        if (f >= store.loopSelection.to || f < store.loopSelection.from) {
          player.seekTo(store.loopSelection.from);
          setCurrentFrame(store.loopSelection.from);
          return;
        }
      }

      // 2. Skip removed gaps between segments during playback
      if (store.doc && store.isPlaying) {
        const segs = getEffectiveSegments(store.doc);
        const insideAny = segs.some((s) => f >= s.from && f <= s.to);
        if (!insideAny) {
          const nextSeg = segs.find((s) => s.from > f) ?? segs[0];
          if (nextSeg) {
            player.seekTo(nextSeg.from);
            setCurrentFrame(nextSeg.from);
            return;
          }
        }
      }

      setCurrentFrame(f);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    player.addEventListener("frameupdate", onFrameUpdate);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);

    return () => {
      player.removeEventListener("frameupdate", onFrameUpdate);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
    };
  }, [loadStatus, setCurrentFrame, setIsPlaying]);

  const handleSeek = React.useCallback(
    (frame: number) => {
      setCurrentFrame(frame);
      playerRef.current?.seekTo(frame);
    },
    [setCurrentFrame]
  );

  const handleTogglePlay = React.useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isPlaying()) player.pause();
    else player.play();
  }, []);

  // Keyboard shortcuts: Space play/pause, ArrowLeft/ArrowRight seek, Ctrl/Cmd+Z undo,
  // Ctrl/Cmd+Shift+Z or Ctrl+Y redo, S split, Del delete segment, M marker, L loop.
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTyping =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable;
      const isInteractive = tag === "BUTTON" || tag === "A";

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (isTyping || exportOpen || jsonOpen) return;

      if (e.code === "Space" && !isInteractive) {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        // Let range sliders and role="tablist" handle native arrow keys
        if (target?.getAttribute("role") === "tab") return;
        e.preventDefault();
        const store = useEditDocStore.getState();
        const step = e.shiftKey ? EDITOR_FPS * 5 : e.altKey ? 1 : EDITOR_FPS;
        const delta = e.key === "ArrowRight" ? step : -step;
        handleSeek(Math.max(0, Math.min(store.totalFrames - 1, store.currentFrame + delta)));
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "s" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const cur = useEditDocStore.getState().currentFrame;
        if (splitAtFrame(cur)) {
          toast({ title: "Split segment", description: `Cut at frame ${cur}.` });
        }
      } else if ((e.key === "Delete" || e.key === "Backspace") && !isInteractive && selectedSegmentId) {
        e.preventDefault();
        deleteSegment(selectedSegmentId);
      } else if (key === "m") {
        e.preventDefault();
        const cur = useEditDocStore.getState().currentFrame;
        addMarker(cur, `Marker ${cur}f`);
        toast({ title: "Marker added", description: `Pinned at frame ${cur}.` });
      } else if (key === "l") {
        e.preventDefault();
        if (loopEnabled) {
          setLoopEnabled(false);
        } else {
          const currentDoc = useEditDocStore.getState().doc;
          if (currentDoc) {
            const segs = getEffectiveSegments(currentDoc);
            const seg = segs.find((s) => s.id === selectedSegmentId) ?? segs[0];
            if (seg) {
              setLoopSelection({ from: seg.from, to: seg.to });
              setLoopEnabled(true);
              handleSeek(seg.from);
            }
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    undo,
    redo,
    handleTogglePlay,
    handleSeek,
    exportOpen,
    jsonOpen,
    splitAtFrame,
    deleteSegment,
    addMarker,
    selectedSegmentId,
    loopEnabled,
    loopSelection,
    setLoopEnabled,
    setLoopSelection,
  ]);

  const pollExportJob = React.useCallback(
    (jobId: string) => {
      clearExportPoll();

      const tick = async () => {
        try {
          const status = await getJobStatus(jobId);
          setQueuePosition(status.queuePosition);
          setExportProgress(status.job.progress);
          setExportStatusMessage(status.job.message || "Rendering 1080×1920 MP4…");

          if (status.job.status === "completed") {
            setIsExporting(false);
            setDownloadUrl(status.downloadUrl);
            setExportExpiresAt(status.expiresAt);
            toast.success("Export ready", "Signed MP4 download link generated.");
            return;
          }

          if (status.job.status === "failed") {
            setIsExporting(false);
            setExportError(status.job.errorMessage || status.job.message || "Export failed.");
            return;
          }

          exportPollRef.current = setTimeout(() => void tick(), 1500);
        } catch (err) {
          setIsExporting(false);
          setExportError(err instanceof Error ? err.message : "Lost connection polling export.");
        }
      };

      void tick();
    },
    [clearExportPoll]
  );

  const startRealExport = async () => {
    if (!clip || !doc) return;
    setIsExporting(true);
    setExportError(null);
    setDownloadUrl(null);
    setExportExpiresAt(null);
    setExportProgress(2);
    setExportStatusMessage(
      `Enqueueing ${exportAspect} ${exportQuality} (${exportFps}fps) export…`
    );

    try {
      const res = await exportClip(clip._id, doc, {
        aspectRatio: exportAspect,
        quality: exportQuality,
        fps: exportFps,
      });
      lastSavedJsonRef.current = JSON.stringify(doc);
      setSaveState("saved");
      setQueuePosition(res.queuePosition);
      setExportPriorityLane(res.priorityLane ?? null);
      pollExportJob(res.job._id);
    } catch (err) {
      setIsExporting(false);
      setExportError(err instanceof Error ? err.message : "Failed to start export.");
    }
  };

  const copyEditJson = async () => {
    if (!doc) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(doc, null, 2));
      toast.success("EditDoc JSON copied");
    } catch {
      toast.error("Copy failed");
    }
  };

  if (loadStatus === "loading") {
    return (
      <div className="flex h-dvh items-center justify-center bg-rc-bg">
        <div className="flex items-center gap-3 rounded-full border border-rc-border bg-rc-surface px-5 py-2.5 text-sm text-rc-muted">
          <Loader2 className="h-4 w-4 animate-spin text-rc-accent-start" aria-hidden="true" />
          <span>Loading clip & signed video URL…</span>
        </div>
      </div>
    );
  }

  if (loadStatus === "error" || !clip || !doc) {
    return (
      <div className="flex h-dvh items-center justify-center bg-rc-bg p-6">
        <Card padding="lg" className="max-w-md space-y-4 text-center">
          <AlertCircle className="mx-auto h-9 w-9 text-rc-danger" aria-hidden="true" />
          <h1 className="font-heading text-xl font-semibold text-rc-text">
            Could not load editor
          </h1>
          <p className="text-sm text-rc-muted">{loadError || "Clip not found."}</p>
          <div className="flex justify-center gap-3 pt-2">
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void loadClipData()}
            >
              Retry
            </Button>
            <Link href="/projects">
              <Button variant="secondary">Back to Projects</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const clipTitle = clip.title;
  const projectName = project?.title ?? "ReelCraft Project";
  const hookQuote = doc.words.map((w) => w.text).join(" ");

  const handleGenerateThumbnails = async () => {
    if (!clip) return;
    setIsGeneratingThumbs(true);
    try {
      const res = await generateClipThumbnails(clip._id);
      setFilmstripUrls(res.filmstripUrls);
      toast.success("Thumbnails generated", `${res.filmstripUrls.length} FFmpeg frames loaded.`);
    } catch (err) {
      toast.error("Thumbnail generation failed", err instanceof Error ? err.message : undefined);
    } finally {
      setIsGeneratingThumbs(false);
    }
  };

  const renderLeftPanelContent = (tab: LeftTabId) => {
    if (tab === "skills") return <SkillsPanel thumbnailUrl={clip?.thumbnailUrl ?? filmstripUrls[0]} />;
    if (tab === "subtitles") return <SubtitlesPanel />;
    if (tab === "bg") {
      return (
        <BgRemovalPanel
          videoUrl={clip?.videoUrl}
          onClipUpdated={(updated) => {
            setClip(updated);
            if (updated.editDoc) {
              lastSavedJsonRef.current = JSON.stringify(updated.editDoc);
            }
          }}
        />
      );
    }
    if (tab === "effects") {
      return (
        <EffectsPanel
          videoUrl={clip?.videoUrl}
          onClipRefreshed={(refreshed) => {
            setClip(refreshed);
            setFilmstripUrls(refreshed.filmstripUrls ?? []);
          }}
        />
      );
    }
    if (tab === "cleanup") return <CleanupPanel />;
    if (tab === "elements") return <ElementsPanel />;
    if (tab === "media") return <MediaPanel />;
    if (tab === "hook" && clip) {
      return (
        <HookPanel
          clip={clip}
          onClipUpdated={(updated) => setClip(updated)}
        />
      );
    }
    if (tab === "notes" && clip) {
      return <ClientNotesPanel clipId={clip._id} onSeek={handleSeek} />;
    }
    if (tab === "post" && clip) {
      return (
        <CoverPanel
          clip={clip}
          onClipUpdated={(updated) => {
            setClip(updated);
            if (updated.editDoc) {
              lastSavedJsonRef.current = JSON.stringify(updated.editDoc);
            }
          }}
        />
      );
    }
    return <ColourPanel />;
  };

  const mobileSheetTitle =
    mobileSheet === "skills"
      ? "Skills"
      : mobileSheet === "subtitles"
        ? "Subtitles"
      : mobileSheet === "bg"
        ? "Remove Background"
      : mobileSheet === "elements"
        ? "Elements"
      : mobileSheet === "effects"
        ? "Effects"
        : mobileSheet === "colour"
          ? "Colour"
          : mobileSheet === "cleanup"
            ? "Cleanup"
            : mobileSheet === "media"
              ? "Media & Audio"
              : mobileSheet === "hook"
                ? "Hook Score"
                : mobileSheet === "notes"
                  ? "Client Notes"
                  : mobileSheet === "post"
                    ? "Cover & Post"
                    : "Edit Assistant";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-rc-bg text-rc-text">
      {/* TOP BAR */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-rc-border bg-[#0E0E14]/95 px-3 backdrop-blur-xl sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link
            href={`/projects/${clip.projectId}`}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[10px] border border-rc-border bg-rc-surface px-2.5 text-xs font-medium text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Back</span>
          </Link>

          <div className="min-w-0">
            <h1 className="truncate font-heading text-sm font-semibold tracking-[-0.015em] text-rc-text sm:text-[15px]">
              {projectName}
            </h1>
            <p className="hidden items-center gap-2 truncate text-[11px] text-rc-muted sm:flex">
              <span className="truncate">{clipTitle}</span>
              <span>·</span>
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  saveState === "saved" && "text-rc-success",
                  saveState === "error" && "text-rc-danger"
                )}
              >
                {saveState === "saving" && (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Saving…
                  </>
                )}
                {saveState === "saved" && (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Saved
                  </>
                )}
                {saveState === "error" && "Autosave failed"}
              </span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Tooltip content="Undo (Ctrl+Z)" placement="bottom">
            <Button
              size="icon"
              variant="secondary"
              disabled={pastCount === 0}
              aria-label="Undo"
              onClick={undo}
              className="h-8 w-8 sm:h-9 sm:w-9"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Tooltip>

          <Tooltip content="Redo (Ctrl+Shift+Z)" placement="bottom">
            <Button
              size="icon"
              variant="secondary"
              disabled={futureCount === 0}
              aria-label="Redo"
              onClick={redo}
              className="h-8 w-8 sm:h-9 sm:w-9"
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Tooltip>

          <Tooltip content="Inspect EditDoc JSON" placement="bottom">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Inspect EditDoc JSON"
              onClick={() => setJsonOpen(true)}
              className="hidden h-9 w-9 sm:inline-flex"
            >
              <Code2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Tooltip>

          <Tooltip content="Copy Client Review Link (/share)" placement="bottom">
            <Button
              size="icon"
              variant="secondary"
              disabled={isCreatingReview}
              aria-label="Share for client review"
              onClick={() => void handleShareReviewLink()}
              className="hidden h-9 w-9 sm:inline-flex"
            >
              {isCreatingReview ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </Button>
          </Tooltip>

          <Button
            size="sm"
            variant="primary"
            leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => {
              clearExportPoll();
              setExportProgress(0);
              setExportError(null);
              setQueuePosition(null);
              setDownloadUrl(null);
              setExportExpiresAt(null);
              setExportStatusMessage("Ready to render");
              setExportOpen(true);
            }}
            className="h-8 px-3 sm:h-9 sm:px-4"
          >
            Export
          </Button>
        </div>
      </header>

      {/* MIDDLE WORKSPACE */}
      <div className="grid min-h-0 flex-1 grid-cols-1 min-[900px]:grid-cols-[336px_minmax(0,1fr)_312px] xl:grid-cols-[364px_minmax(0,1fr)_344px]">
        <aside className="hidden min-h-0 flex-col border-r border-rc-border bg-rc-surface/70 min-[900px]:flex">
          <div className="overflow-x-auto border-b border-rc-border p-2.5">
            <Tabs
              items={[
                { id: "skills", label: "Skills", icon: <Wand2 className="h-3.5 w-3.5" /> },
                { id: "subtitles", label: "Subs", icon: <Captions className="h-3.5 w-3.5" /> },
                { id: "bg", label: "BG", icon: <Eraser className="h-3.5 w-3.5" /> },
                { id: "media", label: "Media", icon: <Music className="h-3.5 w-3.5" /> },
                { id: "elements", label: "Elements", icon: <Shapes className="h-3.5 w-3.5" /> },
                { id: "cleanup", label: "Cut", icon: <Scissors className="h-3.5 w-3.5" /> },
                { id: "effects", label: "FX", icon: <Sparkles className="h-3.5 w-3.5" /> },
                { id: "colour", label: "Tone", icon: <Palette className="h-3.5 w-3.5" /> },
                { id: "hook", label: "Hook", icon: <Flame className="h-3.5 w-3.5" /> },
                { id: "notes", label: "Notes", icon: <MessageSquareText className="h-3.5 w-3.5" /> },
                { id: "post", label: "Post", icon: <ImageIcon className="h-3.5 w-3.5" /> },
              ]}
              value={leftTab}
              onValueChange={(v) => setLeftTab(v as LeftTabId)}
              layoutId="editor-left-panel-tabs"
              size="sm"
              className="w-full justify-between"
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {renderLeftPanelContent(leftTab)}
          </div>
        </aside>

        <main className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden bg-rc-bg p-3 sm:p-5">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-25" />

          {/* Direct Canvas Drag & Before/After Compare Toggles */}
          <div className="absolute right-4 top-3 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDragEditOpen((v) => !v);
                if (!dragEditOpen) setCompareOpen(false);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition-colors rc-focus-ring",
                dragEditOpen
                  ? "border-rc-accent-start/70 bg-rc-accent-start/20 text-white"
                  : "border-white/15 bg-rc-bg/75 text-rc-muted hover:text-white"
              )}
            >
              <Move className="h-3.5 w-3.5" aria-hidden="true" />
              {dragEditOpen ? "Done Dragging" : "Drag Canvas"}
            </button>
            {clip.videoUrl && (
              <button
                type="button"
                onClick={() => {
                  setCompareOpen((v) => !v);
                  if (!compareOpen) setDragEditOpen(false);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition-colors rc-focus-ring",
                  compareOpen
                    ? "border-rc-accent-start/70 bg-rc-accent-start/20 text-white"
                    : "border-white/15 bg-rc-bg/75 text-rc-muted hover:text-white"
                )}
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                {compareOpen ? "Exit Compare" : "Before / After"}
              </button>
            )}
          </div>

          <div className="relative z-10 flex h-full max-h-full w-full items-center justify-center">
            <div
              ref={compareRef}
              onPointerMove={compareOpen ? handleComparePointerMove : undefined}
              onPointerDown={compareOpen ? handleComparePointerMove : undefined}
              className={cn(
                "relative aspect-9/16 h-full max-h-full max-w-full overflow-hidden rounded-rc-lg border border-white/15 bg-rc-bg shadow-rc-lg",
                compareOpen && "cursor-ew-resize select-none"
              )}
            >
              <Player
                ref={playerRef}
                component={ReelComposition}
                inputProps={{
                  doc,
                  title: clipTitle,
                  hookQuote,
                  videoUrl: clip.videoUrl ?? undefined,
                }}
                durationInFrames={totalFrames}
                fps={EDITOR_FPS}
                compositionWidth={1080}
                compositionHeight={1920}
                style={{ width: "100%", height: "100%" }}
                controls={false}
                loop
                acknowledgeRemotionLicense
              />

              {/* Interactive Direct Canvas Drag & Resize Layer */}
              <CanvasDragOverlay active={dragEditOpen} />

              {/* BEFORE: Original ungraded clip clipped smoothly by splitPct */}
              {compareOpen && clip.videoUrl && (
                <>
                  <div
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    <video
                      ref={beforeVideoRef}
                      src={clip.videoUrl}
                      muted
                      playsInline
                      loop
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.9)]"
                    style={{ left: `${splitPct}%` }}
                  >
                    <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-rc-bg/90 text-white shadow-md">
                      <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                  </div>
                  <span className="pointer-events-none absolute left-3 top-3 z-30 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/90 backdrop-blur">
                    Before
                  </span>
                  <span className="pointer-events-none absolute right-3 top-3 z-30 rounded-full bg-rc-gradient px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    After
                  </span>
                </>
              )}
            </div>
          </div>
        </main>

        <aside className="hidden min-h-0 flex-col border-l border-rc-border bg-rc-surface/70 min-[900px]:flex">
          <div className="flex items-center justify-between border-b border-rc-border px-4 py-3.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-rc-accent-start" aria-hidden="true" />
              <h2 className="font-heading text-sm font-semibold text-rc-text">Edit Assistant</h2>
            </div>
            <span className="rounded-full border border-white/10 bg-rc-raised px-2 py-0.5 font-mono text-[10px] text-rc-muted">
              Undo: {pastCount}
            </span>
          </div>
          <div className="min-h-0 flex-1 p-4">
            <ChatPanel />
          </div>
        </aside>
      </div>

      {/* MOBILE BOTTOM BAR (< 900px) */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-t border-rc-border bg-rc-surface px-2 py-1.5 min-[900px]:hidden">
        {(
          [
            { id: "skills", label: "Skills", icon: Wand2 },
            { id: "subtitles", label: "Subs", icon: Captions },
            { id: "bg", label: "BG", icon: Eraser },
            { id: "media", label: "Media", icon: Music },
            { id: "elements", label: "Elements", icon: Shapes },
            { id: "cleanup", label: "Cut", icon: Scissors },
            { id: "effects", label: "FX", icon: Sparkles },
            { id: "colour", label: "Tone", icon: Palette },
            { id: "hook", label: "Hook", icon: Flame },
            { id: "notes", label: "Notes", icon: MessageSquareText },
            { id: "post", label: "Post", icon: ImageIcon },
            { id: "chat", label: "Chat", icon: MessageSquare },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobileSheet(id)}
            className={cn(
              "flex min-w-13 flex-1 shrink-0 flex-col items-center gap-0.5 rounded-[10px] px-1 py-1.5 text-[10px] font-medium transition-colors rc-focus-ring",
              mobileSheet === id ? "bg-rc-raised text-[#FF8866]" : "text-rc-muted hover:text-rc-text"
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <EditorTimeline
        filmstripUrls={filmstripUrls}
        isGeneratingThumbnails={isGeneratingThumbs}
        onGenerateThumbnails={() => void handleGenerateThumbnails()}
        onSeek={handleSeek}
        onTogglePlay={handleTogglePlay}
      />

      <EditorBottomSheet
        open={mobileSheet !== null}
        onClose={() => setMobileSheet(null)}
        title={mobileSheetTitle}
      >
        {mobileSheet === "skills" && <SkillsPanel thumbnailUrl={clip?.thumbnailUrl ?? filmstripUrls[0]} />}
        {mobileSheet === "subtitles" && <SubtitlesPanel />}
        {mobileSheet === "bg" && (
          <BgRemovalPanel
            videoUrl={clip?.videoUrl}
            onClipUpdated={(updated) => {
              setClip(updated);
              if (updated.editDoc) {
                lastSavedJsonRef.current = JSON.stringify(updated.editDoc);
              }
            }}
          />
        )}
        {mobileSheet === "media" && <MediaPanel />}
        {mobileSheet === "elements" && <ElementsPanel />}
        {mobileSheet === "cleanup" && <CleanupPanel />}
        {mobileSheet === "effects" && (
          <EffectsPanel
            videoUrl={clip?.videoUrl}
            onClipRefreshed={(refreshed) => {
              setClip(refreshed);
              setFilmstripUrls(refreshed.filmstripUrls ?? []);
            }}
          />
        )}
        {mobileSheet === "colour" && <ColourPanel />}
        {mobileSheet === "hook" && clip && (
          <HookPanel
            clip={clip}
            onClipUpdated={(updated) => setClip(updated)}
          />
        )}
        {mobileSheet === "notes" && clip && (
          <ClientNotesPanel clipId={clip._id} onSeek={handleSeek} />
        )}
        {mobileSheet === "post" && clip && (
          <CoverPanel
            clip={clip}
            onClipUpdated={(updated) => {
              setClip(updated);
              if (updated.editDoc) {
                lastSavedJsonRef.current = JSON.stringify(updated.editDoc);
              }
            }}
          />
        )}
        {mobileSheet === "chat" && (
          <div className="h-[52dvh]">
            <ChatPanel />
          </div>
        )}
      </EditorBottomSheet>

      {/* REAL EXPORT MODAL */}
      <Modal
        open={exportOpen}
        onClose={() => {
          if (!isExporting) {
            clearExportPoll();
            setExportOpen(false);
          }
        }}
        title={`Export ${exportAspect} Reel (${exportQuality} · ${exportFps}fps)`}
        description="Renders on the BullMQ worker using @remotion/renderer, uploads to Cloudflare R2, and issues a signed download link."
        footer={
          <>
            <Button
              variant="ghost"
              disabled={isExporting}
              onClick={() => {
                clearExportPoll();
                setExportOpen(false);
              }}
            >
              Close
            </Button>
            {downloadUrl && !isExporting ? (
              <a href={downloadUrl} target="_blank" rel="noreferrer" className="inline-flex">
                <Button variant="primary" leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}>
                  Download MP4
                </Button>
              </a>
            ) : (
              <Button
                variant="primary"
                isLoading={isExporting}
                loadingText="Exporting…"
                leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                onClick={() => void startRealExport()}
              >
                {exportError ? "Retry Export" : "Start Export"}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {/* Multi-Aspect Export Pills */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
              Aspect Ratio
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: "9:16", label: "9:16", hint: "Reels" },
                  { id: "1:1", label: "1:1", hint: "Feed" },
                  { id: "4:5", label: "4:5", hint: "IG" },
                  { id: "16:9", label: "16:9", hint: "YT" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setExportAspect(item.id)}
                  className={cn(
                    "rounded-rc-md border px-2 py-2 text-center transition-colors rc-focus-ring",
                    exportAspect === item.id
                      ? "border-rc-accent-start/80 bg-rc-accent-start/15 text-white"
                      : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
                  )}
                >
                  <span className="block font-mono text-xs font-bold">{item.label}</span>
                  <span className="block text-[9.5px] opacity-80">{item.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Quality & FPS (4K / 60fps unlocked automatically for Pro) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
                Resolution
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(["1080p", "4k"] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setExportQuality(q)}
                    className={cn(
                      "rounded-md border px-2 py-1.5 font-mono text-[11px] font-semibold transition-colors",
                      exportQuality === q
                        ? "border-rc-accent-start/80 bg-rc-accent-start/15 text-white"
                        : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
                    )}
                  >
                    {q === "4k" ? "4K Pro" : "1080p"}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
                Frame Rate
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {([30, 60] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setExportFps(f)}
                    className={cn(
                      "rounded-md border px-2 py-1.5 font-mono text-[11px] font-semibold transition-colors",
                      exportFps === f
                        ? "border-rc-accent-start/80 bg-rc-accent-start/15 text-white"
                        : "border-rc-border bg-rc-bg/60 text-rc-muted hover:text-rc-text"
                    )}
                  >
                    {f === 60 ? "60fps Pro" : "30 fps"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-rc-md border border-rc-border bg-rc-bg/70 p-4 font-mono text-xs text-rc-muted space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-sans text-sm font-medium text-rc-text">{clipTitle}</p>
              {exportPriorityLane === "priority" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rc-gradient px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                  <Zap className="h-2.5 w-2.5" aria-hidden="true" />
                  Priority
                </span>
              )}
            </div>
            <p>{exportAspect} · {exportQuality} · {exportFps} fps · H.264 MP4 · Frames {doc.trim.from}–{doc.trim.to}</p>
            <p>{doc.words.length} word cues · {doc.effects.length} effects · Look: {doc.colour.preset}</p>
            <p>
              Loudness: {doc.audioMix?.targetLufs ?? -14} LUFS
              {doc.audioMix?.voiceEnhance ? " · Studio Mic ON" : ""} · {(doc.audioTracks ?? []).length} audio · {(doc.imageOverlays ?? []).length} images
            </p>
          </div>

          {/* Caption Downloads: SRT & VTT */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                const srt = buildSrtFromWords(doc.words, doc.fps, 4);
                if (!srt) {
                  toast.warning("No captions to export", "Add word cues first.");
                  return;
                }
                downloadSrtFile(`${doc.clipId}.srt`, srt);
                toast.success("SRT downloaded");
              }}
            >
              Download SRT
            </Button>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                const vtt = buildVttFromWords(doc.words, doc.fps, 4);
                if (!vtt) {
                  toast.warning("No captions to export", "Add word cues first.");
                  return;
                }
                downloadVttFile(`${doc.clipId}.vtt`, vtt);
                toast.success("WebVTT downloaded");
              }}
            >
              Download VTT
            </Button>
          </div>

          {exportError && (
            <div className="flex items-start gap-2.5 rounded-rc-md border border-rc-danger/35 bg-rc-danger/10 p-3 text-xs text-rc-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{exportError}</span>
            </div>
          )}

          {queuePosition !== null && (
            <div className="flex items-center justify-between rounded-rc-md border border-rc-accent-start/35 bg-rc-accent-start/8 px-4 py-2.5 text-xs">
              <span className="font-medium text-rc-text">Waiting in render queue</span>
              <span className="rounded-full bg-rc-accent-start px-2.5 py-0.5 font-mono font-bold text-rc-bg">
                Position #{queuePosition}
              </span>
            </div>
          )}

          {exportProgress > 0 && !exportError && (
            <ProgressBar
              label={exportStatusMessage}
              value={exportProgress}
              variant={exportProgress >= 100 ? "success" : "accent"}
              showValue
            />
          )}

          <p className="rounded-[10px] border border-rc-border bg-rc-surface/60 px-3 py-2 text-[11px] leading-relaxed text-rc-muted">
            {exportExpiresAt
              ? `Signed download link active. Exported file automatically deletes on ${new Date(exportExpiresAt).toLocaleDateString()} (7-day R2 retention).`
              : "Rendered files upload to Cloudflare R2 and automatically delete after 7 days."}
          </p>
        </div>
      </Modal>

      {/* EDITDOC JSON INSPECTOR */}
      <Modal
        open={jsonOpen}
        onClose={() => setJsonOpen(false)}
        title="Live EditDoc JSON"
        description="Autosaved via PATCH /api/clips/:clipId with undo/redo history."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setJsonOpen(false)}>Close</Button>
            <Button
              variant="primary"
              leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void copyEditJson()}
            >
              Copy JSON
            </Button>
          </>
        }
      >
        <pre className="max-h-[55vh] overflow-auto rounded-rc-md border border-rc-border bg-rc-bg p-4 font-mono text-[11px] leading-relaxed text-rc-text">
          {JSON.stringify(doc, null, 2)}
        </pre>
      </Modal>
    </div>
  );
}
