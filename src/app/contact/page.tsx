"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Flag, Mail, Send } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { Button, Card, toast } from "@/components/ui";
import { submitReport, type ReportCategory } from "@/lib/api";
import { useAuthStore } from "@/stores/auth-store";

const CATEGORIES: Array<{ value: ReportCategory; label: string }> = [
  { value: "support", label: "General support" },
  { value: "copyright", label: "Copyright / IP claim" },
  { value: "harassment", label: "Harassment or hate" },
  { value: "explicit_content", label: "Explicit or harmful content" },
  { value: "violence", label: "Violence or gore" },
  { value: "fraud_spam", label: "Fraud or spam" },
  { value: "security", label: "Security vulnerability" },
  { value: "other", label: "Other" },
];

export default function ContactPage() {
  const user = useAuthStore((s) => s.user);
  const [email, setEmail] = React.useState(user?.email ?? "");
  const [category, setCategory] = React.useState<ReportCategory>("support");
  const [targetType, setTargetType] = React.useState<"general" | "project" | "clip" | "user" | "generation">("general");
  const [targetId, setTargetId] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [details, setDetails] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submittedId, setSubmittedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (user?.email && !email) setEmail(user.email);
  }, [user?.email, email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await submitReport({
        reporterEmail: email.trim(),
        category,
        targetType,
        targetId: targetId.trim() || undefined,
        subject: subject.trim(),
        details: details.trim(),
      });
      setSubmittedId(res.reportId);
      setSubject("");
      setDetails("");
      setTargetId("");
      toast.success("Submitted", res.message);
    } catch (err) {
      toast.error("Submission failed", err instanceof Error ? err.message : undefined);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="space-y-2 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rc-accent-start/30 bg-rc-accent-start/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FF8866]">
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            Contact &amp; Abuse Reporting
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
            How can we help?
          </h1>
          <p className="text-sm text-rc-muted">
            Submissions are stored directly in our moderation queue for administrator review.
          </p>
        </div>

        <Card padding="lg">
          {submittedId ? (
            <div className="space-y-4 py-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-rc-success" aria-hidden="true" />
              <h2 className="font-heading text-xl font-semibold">Report received</h2>
              <p className="text-xs text-rc-muted">
                Reference ID: <code className="font-mono text-rc-text">{submittedId}</code>
              </p>
              <Button variant="secondary" onClick={() => setSubmittedId(null)}>
                Submit another message
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-rc-muted">Your email</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 px-3 text-sm text-rc-text rc-focus-ring"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-rc-muted">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ReportCategory)}
                    className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 px-3 text-sm text-rc-text rc-focus-ring"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-rc-muted">Target type</span>
                  <select
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value as typeof targetType)}
                    className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 px-3 text-sm text-rc-text rc-focus-ring"
                  >
                    <option value="general">General inquiry</option>
                    <option value="project">Project</option>
                    <option value="clip">Reel / Clip</option>
                    <option value="generation">AI Generation</option>
                    <option value="user">User account</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-rc-muted">Target ID (optional)</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    placeholder="Clip / Project ID if reporting abuse"
                    className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 px-3 font-mono text-xs text-rc-text rc-focus-ring"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-rc-muted">Subject</span>
                <input
                  required
                  minLength={3}
                  maxLength={160}
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Short summary of your message or report"
                  className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 px-3 text-sm text-rc-text rc-focus-ring"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-rc-muted">Details (min 10 chars)</span>
                <textarea
                  required
                  minLength={10}
                  maxLength={3000}
                  rows={5}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Include links, timestamps, or relevant details…"
                  className="w-full resize-y rounded-rc-md border border-rc-border bg-rc-bg/80 p-3 text-sm text-rc-text rc-focus-ring"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-rc-muted">
                  <Flag className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />
                  Rate-limited for abuse prevention
                </span>
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSubmitting}
                  leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
                >
                  Send Message
                </Button>
              </div>
            </form>
          )}
        </Card>

        <p className="text-center text-xs text-rc-muted">
          See also{" "}
          <Link href="/help" className="text-rc-text underline">
            Help Center
          </Link>
          ,{" "}
          <Link href="/terms" className="text-rc-text underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-rc-text underline">
            Privacy Policy
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
