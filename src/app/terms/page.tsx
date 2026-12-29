import type { Metadata } from "next";
import { AlertTriangle, FileText } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Terms of Service (Draft) — ReelCraft",
  description: "Draft Terms of Service for ReelCraft — requires legal review before launch.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="flex items-start gap-3 rounded-[16px] border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>DRAFT — NEEDS LEGAL REVIEW:</strong> These Terms of Service are a working
            template drafted for prototype development and must be reviewed and customized by
            qualified legal counsel prior to production launch.
          </p>
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF8866]">
            <FileText className="h-4 w-4" aria-hidden="true" />
            Draft Terms · Last updated December 2026
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-[-0.025em]">
            Terms of Service
          </h1>
        </div>

        <Card padding="lg" className="space-y-6 text-sm leading-relaxed text-rc-muted">
          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">1. Acceptable Use &amp; Content Moderation</h2>
            <p>
              You retain responsibility for all videos, audio, images, and AI prompts submitted to
              ReelCraft. Uploading unlawful, infringing, sexually explicit, non-consensual,
              hateful, violent, or fraudulent content is strictly prohibited. We may flag, remove
              content, or suspend accounts that violate these rules.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">2. AI Generation &amp; Limits</h2>
            <p>
              AI-generated video, image, transcript, and copy outputs are subject to daily
              per-user and site-wide spend limits, safety filters, and third-party provider terms
              (Google Gemini / Veo, Whisper-compatible APIs, and configured LLM providers). You
              must review outputs for accuracy and rights before publishing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">3. Plans, Credits &amp; Billing</h2>
            <p>
              Free and Pro plan credits, storage quotas, and Razorpay payment terms apply per the
              published pricing on your Account &amp; Billing page. Failed or safety-blocked AI
              generations are automatically refunded. Final refund, tax (GST), and cancellation
              clauses require counsel approval before live billing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">4. File Retention &amp; Termination</h2>
            <p>
              Rendered exports and AI-generated media files are automatically deleted after 7 days.
              You may permanently delete your account and stored data at any time from{" "}
              <code className="font-mono text-rc-text">/settings</code>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">5. Limitation of Liability &amp; Governing Law</h2>
            <p>
              Placeholder clause: define governing jurisdiction, warranty disclaimers,
              indemnification, arbitration, and liability caps with legal counsel before launch.
            </p>
          </section>
        </Card>
      </main>
    </div>
  );
}
