"use client";

import * as React from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Loader2,
  MessageSquareText,
  RefreshCw,
} from "lucide-react";
import { Button, toast } from "@/components/ui";
import {
  createOrGetReviewLink,
  resolveReviewComment,
  type ApiReviewComment,
} from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/cn";

interface ClientNotesPanelProps {
  clipId: string;
  onSeek: (frame: number) => void;
}

export function ClientNotesPanel({ clipId, onSeek }: ClientNotesPanelProps) {
  const [token, setToken] = React.useState<string | null>(null);
  const [sharePath, setSharePath] = React.useState<string | null>(null);
  const [comments, setComments] = React.useState<ApiReviewComment[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [filter, setFilter] = React.useState<"all" | "open" | "resolved">("all");
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const loadNotes = React.useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await createOrGetReviewLink(clipId);
        setToken(res.token);
        setSharePath(res.sharePath);
        setComments([...res.comments].sort((a, b) => a.frame - b.frame));
      } catch (err) {
        if (!silent) {
          toast.error(
            "Could not load client notes",
            err instanceof Error ? err.message : undefined
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [clipId]
  );

  React.useEffect(() => {
    setLoading(true);
    void loadNotes(true);
    // Gentle live polling while editor Notes panel is open
    const timer = setInterval(() => {
      void loadNotes(true);
    }, 20_000);
    return () => clearInterval(timer);
  }, [loadNotes]);

  const handleCopyShare = async () => {
    if (!sharePath) return;
    const url = `${window.location.origin}${sharePath}`;
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    toast.success("Client review link copied", url);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleResolved = async (comment: ApiReviewComment) => {
    if (!token) return;
    setTogglingId(comment.id);
    try {
      const updated = await resolveReviewComment(
        token,
        comment.id,
        !comment.resolved
      );
      setComments((prev) =>
        prev.map((c) => (c.id === comment.id ? updated : c))
      );
      toast.success(
        updated.resolved ? "Marked resolved" : "Reopened note",
        `${comment.authorName} @ ${formatDuration(comment.timeSec)}`
      );
    } catch (err) {
      toast.error(
        "Update failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setTogglingId(null);
    }
  };

  const openCount = comments.filter((c) => !c.resolved).length;
  const filtered = comments.filter((c) => {
    if (filter === "open") return !c.resolved;
    if (filter === "resolved") return c.resolved;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="flex items-center gap-1.5 font-heading text-sm font-semibold text-rc-text">
            <MessageSquareText className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
            Client Notes
            {openCount > 0 && (
              <span className="rounded-full bg-rc-accent-start px-1.5 py-0.5 font-mono text-[10px] font-bold text-rc-bg">
                {openCount}
              </span>
            )}
          </h3>
          <p className="text-[11px] leading-relaxed text-rc-muted">
            Timestamped feedback from your <code className="text-rc-text">/share</code> review link — click any timecode to jump straight to that frame.
          </p>
        </div>

        <Button
          size="icon"
          variant="ghost"
          disabled={refreshing}
          aria-label="Refresh client notes"
          onClick={() => void loadNotes(false)}
          className="h-8 w-8 shrink-0"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
            aria-hidden="true"
          />
        </Button>
      </div>

      <Button
        size="sm"
        variant="secondary"
        fullWidth
        disabled={!sharePath}
        leftIcon={
          copied ? (
            <Check className="h-3.5 w-3.5 text-rc-success" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )
        }
        onClick={() => void handleCopyShare()}
      >
        {copied ? "Review Link Copied" : "Copy Client Review Link"}
      </Button>

      {/* Filter pills */}
      <div className="grid grid-cols-3 gap-1 rounded-rc-md border border-rc-border bg-rc-bg/60 p-1">
        {(
          [
            { id: "all", label: `All (${comments.length})` },
            { id: "open", label: `Open (${openCount})` },
            { id: "resolved", label: `Done (${comments.length - openCount})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={cn(
              "rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors",
              filter === item.id
                ? "bg-rc-raised text-white"
                : "text-rc-muted hover:text-rc-text"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-rc-muted">
          <Loader2 className="h-4 w-4 animate-spin text-rc-accent-start" aria-hidden="true" />
          Loading client feedback…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-rc-md border border-dashed border-rc-border bg-rc-bg/40 p-5 text-center text-xs text-rc-muted">
          {comments.length === 0
            ? "No client notes yet. Copy the review link above and send it to your client."
            : "No notes match this filter."}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((comment) => (
            <div
              key={comment.id}
              className={cn(
                "space-y-2 rounded-rc-md border p-3 transition-colors",
                comment.resolved
                  ? "border-rc-border/60 bg-rc-bg/40 opacity-75"
                  : "border-rc-border bg-rc-surface/90"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-semibold text-rc-text">
                    {comment.authorName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onSeek(comment.frame);
                      toast.success(`Jumped to ${formatDuration(comment.timeSec)}`);
                    }}
                    className="shrink-0 rounded-full border border-rc-accent-start/40 bg-rc-accent-start/12 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FF9566] hover:bg-rc-accent-start/25"
                  >
                    {formatDuration(comment.timeSec)}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={togglingId === comment.id}
                  aria-label={comment.resolved ? "Reopen note" : "Mark note resolved"}
                  onClick={() => void handleToggleResolved(comment)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors",
                    comment.resolved
                      ? "border-rc-success/40 bg-rc-success/10 text-rc-success"
                      : "border-rc-border bg-rc-bg/80 text-rc-muted hover:border-rc-success/40 hover:text-rc-success"
                  )}
                >
                  {togglingId === comment.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : comment.resolved ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Circle className="h-3 w-3" aria-hidden="true" />
                  )}
                  {comment.resolved ? "Resolved" : "Resolve"}
                </button>
              </div>
              <p className="text-xs leading-relaxed text-rc-muted">{comment.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
