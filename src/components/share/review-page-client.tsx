"use client";

import * as React from "react";
import { Clock, Loader2, MessageSquare, Send, ShieldCheck } from "lucide-react";
import { Button, Card, toast } from "@/components/ui";
import {
  getPublicReview,
  postPublicReviewComment,
  type ApiReviewComment,
} from "@/lib/api";
import { formatDuration } from "@/lib/format";

interface ReviewPageClientProps {
  token: string;
}

export function ReviewPageClient({ token }: ReviewPageClientProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [fps, setFps] = React.useState(30);
  const [videoUrl, setVideoUrl] = React.useState<string | null>(null);
  const [coverUrl, setCoverUrl] = React.useState<string | null>(null);
  const [comments, setComments] = React.useState<ApiReviewComment[]>([]);
  const [expiresAt, setExpiresAt] = React.useState<string | null>(null);

  const [currentSec, setCurrentSec] = React.useState(0);
  const [authorName, setAuthorName] = React.useState("");
  const [commentText, setCommentText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    getPublicReview(token)
      .then((res) => {
        if (!active) return;
        setTitle(res.clip.title);
        setFps(res.clip.fps || 30);
        setVideoUrl(res.clip.videoUrl);
        setCoverUrl(res.clip.coverUrl ?? res.clip.thumbnailUrl);
        setComments(res.review.comments);
        setExpiresAt(res.review.expiresAt);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Could not load review link.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSeek = (sec: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, sec);
    setCurrentSec(sec);
    void videoRef.current.play().catch(() => undefined);
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorName.trim() || !commentText.trim()) return;
    setSubmitting(true);
    try {
      const frame = Math.max(0, Math.round(currentSec * fps));
      const created = await postPublicReviewComment(token, {
        authorName: authorName.trim(),
        text: commentText.trim(),
        frame,
      });
      setComments((prev) =>
        [...prev, created].sort((a, b) => a.frame - b.frame),
      );
      setCommentText("");
      toast.success(
        `Comment pinned at ${formatDuration(created.timeSec)}`,
        "Added directly to the editor timeline as a marker.",
      );
    } catch (err) {
      toast.error(
        "Failed to post comment",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-rc-bg text-rc-muted">
        <Loader2
          className="mr-2 h-5 w-5 animate-spin text-rc-accent-start"
          aria-hidden="true"
        />
        Loading client review preview…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-rc-bg p-6">
        <Card padding="lg" className="max-w-md space-y-3 text-center">
          <h1 className="font-heading text-xl font-bold text-rc-text">
            Review link unavailable
          </h1>
          <p className="text-sm text-rc-muted">{error}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <header className="border-b border-rc-border bg-[#0E0E14]/95 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#FF9566]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ReelCraft Client Review
            </p>
            <h1 className="truncate font-heading text-base font-semibold text-rc-text sm:text-lg">
              {title}
            </h1>
          </div>
          {expiresAt && (
            <span className="shrink-0 rounded-full border border-rc-border bg-rc-surface px-3 py-1 font-mono text-[10.5px] text-rc-muted">
              Expires {new Date(expiresAt).toLocaleDateString()}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,380px)_1fr] lg:py-10">
        {/* Read-only 9:16 video stage */}
        <div className="flex flex-col items-center gap-3">
          <div className="aspect-9/16 w-full max-w-90 overflow-hidden rounded-rc-lg border border-white/15 bg-black shadow-rc-lg">
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                poster={coverUrl ?? undefined}
                controls
                playsInline
                onTimeUpdate={(e) => setCurrentSec(e.currentTarget.currentTime)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-center text-xs text-rc-muted">
                Video preview unavailable
              </div>
            )}
          </div>
          <p className="inline-flex items-center gap-1.5 rounded-full border border-rc-border bg-rc-surface px-3 py-1 font-mono text-xs text-rc-muted">
            <Clock
              className="h-3.5 w-3.5 text-rc-accent-start"
              aria-hidden="true"
            />
            Current position: {formatDuration(currentSec)}
          </p>
        </div>

        {/* Timestamped Comment Composer + Feedback Feed */}
        <div className="space-y-5">
          <Card padding="lg" className="space-y-4">
            <div className="space-y-0.5">
              <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-rc-text">
                <MessageSquare
                  className="h-4 w-4 text-rc-accent-start"
                  aria-hidden="true"
                />
                Leave a Timestamped Comment
              </h2>
              <p className="text-xs text-rc-muted">
                Pause or scrub the video, then add feedback. Every note pins
                directly onto the editor&apos;s timeline markers.
              </p>
            </div>

            <form onSubmit={handleSubmitComment} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <input
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="Your name (e.g. Rahul / Client)"
                  className="h-10 rounded-rc-md border border-rc-border bg-rc-bg px-3 text-sm text-rc-text outline-none focus:border-rc-accent-start"
                />
                <span className="inline-flex h-10 items-center justify-center rounded-rc-md border border-rc-accent-start/40 bg-rc-accent-start/10 px-3 font-mono text-xs font-bold text-[#FF9566]">
                  @{formatDuration(currentSec)}
                </span>
              </div>
              <textarea
                rows={3}
                required
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write your revision note for this exact moment…"
                className="w-full rounded-rc-md border border-rc-border bg-rc-bg px-3 py-2 text-sm text-rc-text outline-none focus:border-rc-accent-start"
              />
              <Button
                type="submit"
                variant="primary"
                disabled={
                  submitting || !authorName.trim() || !commentText.trim()
                }
                leftIcon={
                  submitting ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden="true" />
                  )
                }
              >
                {submitting
                  ? "Posting…"
                  : `Pin Comment at ${formatDuration(currentSec)}`}
              </Button>
            </form>
          </Card>

          <Card padding="lg" className="space-y-3">
            <h3 className="font-heading text-sm font-semibold text-rc-text">
              Timeline Feedback ({comments.length})
            </h3>
            {comments.length === 0 ? (
              <p className="py-4 text-center text-xs text-rc-muted">
                No comments yet. Scrub to any second and leave the first review
                note.
              </p>
            ) : (
              <div className="space-y-2.5">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-3 rounded-rc-md border border-rc-border bg-rc-bg/70 p-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-rc-text">
                          {c.authorName}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSeek(c.timeSec)}
                          className="rounded-full border border-rc-accent-start/40 bg-rc-accent-start/12 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FF9566] transition-colors hover:bg-rc-accent-start/25"
                        >
                          {formatDuration(c.timeSec)}
                        </button>
                        {c.resolved && (
                          <span className="rounded-full border border-rc-success/35 bg-rc-success/10 px-2 py-0.5 text-[10px] font-semibold text-rc-success">
                            Resolved
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-rc-muted">
                        {c.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}
