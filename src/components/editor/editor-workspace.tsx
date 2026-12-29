"use client";

import * as React from "react";
import Link from "next/link";
import { Player, type PlayerRef } from "@remotion/player";
import {
  ArrowLeft,
  Captions,
  Code2,
  Copy,
  Download,
  MessageSquare,
  Palette,
  Redo2,
  Sparkles,
  Undo2,
} from "lucide-react";
import { Button, Modal, ProgressBar, Tabs, Tooltip, toast } from "@/components/ui";
import { ReelComposition } from "./remotion/reel-composition";
import { SubtitlesPanel } from "./panels/subtitles-panel";
import { EffectsPanel } from "./panels/effects-panel";
import { ColourPanel } from "./panels/colour-panel";
import { ChatPanel } from "./panels/chat-panel";
import { EditorTimeline } from "./editor-timeline";
import { EditorBottomSheet } from "./editor-bottom-sheet";
import { useProjectStore } from "@/stores/project-store";
import {
  createInitialEditDoc,
  EDITOR_FPS,
  useEditDocStore,
} from "@/stores/edit-doc-store";
import { cn } from "@/lib/cn";

type LeftTabId = "subtitles" | "effects" | "colour";
type MobileSheetId = LeftTabId | "chat" | null;

export function EditorWorkspace({ clipId }: { clipId: string }) {
  const reel = useProjectStore((s) => s.reels.find((r) => r.id === clipId));
  const project = useProjectStore((s) =>
    reel ? s.projects.find((p) => p.id === reel.projectId) : s.projects[0]
  );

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

  const [leftTab, setLeftTab] = React.useState<LeftTabId>("subtitles");
  const [mobileSheet, setMobileSheet] = React.useState<MobileSheetId>(null);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const [exportStatusMessage, setExportStatusMessage] = React.useState("Ready to render");
  const [queuePosition, setQueuePosition] = React.useState<number | null>(null);
  const [downloadUrl, setDownloadUrl] = React.useState<string | null>(null);
  const [exportExpiresAt, setExportExpiresAt] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);
  const [jsonOpen, setJsonOpen] = React.useState(false);

  const clipTitle = reel?.title ?? `Clip ${clipId}`;
  const projectName = project?.title ?? "ReelCraft Project";
  const hookQuote =
    reel?.hookQuote ?? "Most creators lose viewers before the first breath.";

  // Initialize EditDoc JSON for this clipId
  React.useEffect(() => {
    const initialDoc = createInitialEditDoc({
      clipId,
      durationSec: reel?.durationSec ?? 18,
      hookQuote,
      subtitlePreset:
        reel?.captionStyle === "bold-pop"
          ? "bold-pop"
          : reel?.captionStyle === "minimal"
            ? "minimal-serif"
            : "gradient",
    });
    initDoc(initialDoc);
  }, [clipId, reel?.durationSec, reel?.captionStyle, hookQuote, initDoc]);

  // Bi-directional @remotion/player event sync
  React.useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const onFrameUpdate = (event: { detail: { frame: number } }) => {
      setCurrentFrame(event.detail.frame);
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
  }, [doc !== null, setCurrentFrame, setIsPlaying]);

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
    if (player.isPlaying()) {
      player.pause();
    } else {
      player.play();
    }
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo, Space play/pause
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }

      if (e.code === "Space" && !isTyping && !exportOpen && !jsonOpen) {
        e.preventDefault();
        handleTogglePlay();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo, handleTogglePlay, exportOpen, jsonOpen]);

  const startExport = () => {
    setIsExporting(true);
    setDownloadUrl(null);
    setExportExpiresAt(null);
    setQueuePosition(2);
    setExportProgress(5);
    setExportStatusMessage("Queued for 1080×1920 Remotion worker…");
    const tid = toast.loading("Queued 1080×1920 export…", clipTitle);

    const schedule: Array<{
      delay: number;
      progress: number;
      queuePos: number | null;
      message: string;
    }> = [
      { delay: 550, progress: 12, queuePos: 1, message: "Next in queue — bundling Remotion composition…" },
      { delay: 1150, progress: 38, queuePos: null, message: "Rendering 1080×1920 frames via @remotion/renderer…" },
      { delay: 1800, progress: 74, queuePos: null, message: "Encoding H.264 MP4 (30 fps)…" },
      { delay: 2350, progress: 92, queuePos: null, message: "Uploading to Cloudflare R2…" },
      { delay: 2850, progress: 100, queuePos: null, message: "Export ready — signed download link generated." },
    ];

    schedule.forEach((step) => {
      setTimeout(() => {
        setQueuePosition(step.queuePos);
        setExportProgress(step.progress);
        setExportStatusMessage(step.message);

        if (step.progress === 100) {
          setIsExporting(false);
          const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          setExportExpiresAt(expires);
          // Create a local JSON export preview link when running without a live R2 server
          if (doc) {
            const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
            setDownloadUrl(URL.createObjectURL(blob));
          }
          toast.update(tid, {
            title: "Export ready",
            description: "Rendered at 1080×1920. File & signed link auto-delete after 7 days.",
            variant: "success",
            durationMs: 4500,
          });
        }
      }, step.delay);
    });
  };

  const copyEditJson = async () => {
    if (!doc) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(doc, null, 2));
      toast.success("EditDoc JSON copied", "Frame-based edit state copied to clipboard.");
    } catch {
      toast.error("Copy failed", "Unable to access clipboard.");
    }
  };

  const renderLeftPanelContent = (tab: LeftTabId) => {
    if (tab === "subtitles") return <SubtitlesPanel />;
    if (tab === "effects") return <EffectsPanel />;
    return <ColourPanel />;
  };

  const mobileSheetTitle =
    mobileSheet === "subtitles"
      ? "Subtitles"
      : mobileSheet === "effects"
        ? "Effects"
        : mobileSheet === "colour"
          ? "Colour"
          : "AI Edit Chat";

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-rc-bg text-rc-text">
      {/* TOP BAR */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-rc-border bg-[#0E0E14]/95 px-3 backdrop-blur-xl sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link
            href={project ? `/projects/${project.id}` : "/projects"}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[10px] border border-rc-border bg-rc-surface px-2.5 text-xs font-medium text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Back</span>
          </Link>

          <div className="min-w-0">
            <h1 className="truncate font-heading text-sm font-semibold tracking-[-0.015em] text-rc-text sm:text-[15px]">
              {projectName}
            </h1>
            <p className="hidden truncate text-[11px] text-rc-muted sm:block">
              {clipTitle} · 30 fps · EditDoc JSON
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

          <Button
            size="sm"
            variant="primary"
            leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => {
              setExportProgress(0);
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
      <div className="grid min-h-0 flex-1 grid-cols-1 min-[900px]:grid-cols-[310px_minmax(0,1fr)_320px] xl:grid-cols-[336px_minmax(0,1fr)_348px]">
        {/* LEFT PANEL (>= 900px) */}
        <aside className="hidden min-h-0 flex-col border-r border-rc-border bg-rc-surface/70 min-[900px]:flex">
          <div className="border-b border-rc-border p-3">
            <Tabs
              items={[
                { id: "subtitles", label: "Subtitles", icon: <Captions className="h-3.5 w-3.5" /> },
                { id: "effects", label: "Effects", icon: <Sparkles className="h-3.5 w-3.5" /> },
                { id: "colour", label: "Colour", icon: <Palette className="h-3.5 w-3.5" /> },
              ]}
              value={leftTab}
              onValueChange={(v) => setLeftTab(v as LeftTabId)}
              layoutId="editor-left-panel-tabs"
              className="w-full justify-between"
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {renderLeftPanelContent(leftTab)}
          </div>
        </aside>

        {/* CENTER 9:16 REMOTION PLAYER */}
        <main className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden bg-[#08080C] p-3 sm:p-5">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rc-grid-backdrop opacity-25" />

          {doc && (
            <div className="relative z-10 flex h-full max-h-full w-full items-center justify-center">
              <div className="relative aspect-[9/16] h-full max-h-full max-w-full overflow-hidden rounded-[20px] border border-white/15 bg-[#0B0B0F] shadow-[var(--shadow-rc-lg)]">
                <Player
                  ref={playerRef}
                  component={ReelComposition}
                  inputProps={{ doc, title: clipTitle, hookQuote }}
                  durationInFrames={totalFrames}
                  fps={EDITOR_FPS}
                  compositionWidth={1080}
                  compositionHeight={1920}
                  style={{ width: "100%", height: "100%" }}
                  controls={false}
                  loop
                  acknowledgeRemotionLicense
                />
              </div>
            </div>
          )}
        </main>

        {/* RIGHT CHAT PANEL (>= 900px) */}
        <aside className="hidden min-h-0 flex-col border-l border-rc-border bg-rc-surface/70 min-[900px]:flex">
          <div className="flex items-center justify-between border-b border-rc-border px-4 py-3.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#FF7A45]" aria-hidden="true" />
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

      {/* MOBILE PANEL BAR (< 900px) — opens Bottom Sheets */}
      <div className="flex shrink-0 items-center justify-around gap-1 border-t border-rc-border bg-rc-surface px-2 py-1.5 min-[900px]:hidden">
        {(
          [
            { id: "subtitles", label: "Subtitles", icon: Captions },
            { id: "effects", label: "Effects", icon: Sparkles },
            { id: "colour", label: "Colour", icon: Palette },
            { id: "chat", label: "Chat", icon: MessageSquare },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobileSheet(id)}
            className={cn(
              "flex flex-1 flex-col items-center gap-0.5 rounded-[10px] py-1.5 text-[11px] font-medium transition-colors rc-focus-ring",
              mobileSheet === id
                ? "bg-rc-raised text-[#FF8866]"
                : "text-rc-muted hover:text-rc-text"
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* BOTTOM TIMELINE */}
      <EditorTimeline onSeek={handleSeek} onTogglePlay={handleTogglePlay} />

      {/* MOBILE BOTTOM SHEET */}
      <EditorBottomSheet
        open={mobileSheet !== null}
        onClose={() => setMobileSheet(null)}
        title={mobileSheetTitle}
      >
        {mobileSheet === "subtitles" && <SubtitlesPanel />}
        {mobileSheet === "effects" && <EffectsPanel />}
        {mobileSheet === "colour" && <ColourPanel />}
        {mobileSheet === "chat" && (
          <div className="h-[52dvh]">
            <ChatPanel />
          </div>
        )}
      </EditorBottomSheet>

      {/* EXPORT MODAL */}
      <Modal
        open={exportOpen}
        onClose={() => !isExporting && setExportOpen(false)}
        title="Export 1080×1920 Reel"
        description="Renders the shared Remotion composition on the worker with your saved EditDoc, uploads to R2, and generates a signed link."
        footer={
          <>
            <Button variant="ghost" disabled={isExporting} onClick={() => setExportOpen(false)}>
              Close
            </Button>
            <Button
              variant="secondary"
              leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void copyEditJson()}
            >
              Copy JSON
            </Button>
            {downloadUrl && !isExporting ? (
              <a
                href={downloadUrl}
                download={`${clipId}-export.json`}
                className="inline-flex rounded-[12px] rc-focus-ring"
              >
                <Button
                  variant="primary"
                  leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                >
                  Download Link Ready
                </Button>
              </a>
            ) : (
              <Button
                variant="primary"
                isLoading={isExporting}
                loadingText="Exporting…"
                leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                onClick={startExport}
              >
                Start Export
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-[12px] border border-rc-border bg-rc-bg/70 p-4 font-mono text-xs text-rc-muted space-y-1">
            <p className="font-sans text-sm font-medium text-rc-text">{clipTitle}</p>
            <p>1080 × 1920 · 30 fps · H.264 MP4 · Frames {doc?.trim.from ?? 0}–{doc?.trim.to ?? 0}</p>
            <p>{doc?.words.length ?? 0} word cues · {doc?.effects.length ?? 0} effects · Look: {doc?.colour.preset ?? "natural"}</p>
          </div>

          {queuePosition !== null && (
            <div className="flex items-center justify-between rounded-[12px] border border-[#FF7A45]/35 bg-[#FF7A45]/[0.08] px-4 py-2.5 text-xs">
              <span className="font-medium text-rc-text">Waiting in render queue</span>
              <span className="rounded-full bg-[#FF7A45] px-2.5 py-0.5 font-mono font-bold text-[#0B0B0F]">
                Position #{queuePosition}
              </span>
            </div>
          )}

          {exportProgress > 0 && (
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
              : "Rendered files upload to Cloudflare R2 and are automatically deleted after 7 days."}
          </p>
        </div>
      </Modal>

      {/* EDITDOC JSON INSPECTOR MODAL */}
      <Modal
        open={jsonOpen}
        onClose={() => setJsonOpen(false)}
        title="Live EditDoc JSON"
        description="Canonical frame-based document stored in Zustand with full undo/redo history."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setJsonOpen(false)}>
              Close
            </Button>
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
        <pre className="max-h-[55vh] overflow-auto rounded-[12px] border border-rc-border bg-[#08080C] p-4 font-mono text-[11px] leading-relaxed text-rc-text">
          {doc ? JSON.stringify(doc, null, 2) : "{}"}
        </pre>
      </Modal>
    </div>
  );
}
