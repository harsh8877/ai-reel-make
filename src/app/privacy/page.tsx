import type { Metadata } from "next";
import { AlertTriangle, Shield } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Privacy Policy (Draft) — ReelCraft",
  description: "Draft Privacy Policy for ReelCraft — requires legal review before launch.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="flex items-start gap-3 rounded-[16px] border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>DRAFT — NEEDS LEGAL REVIEW:</strong> This Privacy Policy is a working draft
            describing current prototype data flows. Have qualified legal counsel verify GDPR,
            CCPA/CPRA, and India DPDP compliance before production launch.
          </p>
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF8866]">
            <Shield className="h-4 w-4" aria-hidden="true" />
            Draft Privacy Policy · Last updated December 2026
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-[-0.025em]">
            Privacy Policy
          </h1>
        </div>

        <Card padding="lg" className="space-y-6 text-sm leading-relaxed text-rc-muted">
          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">1. Data We Collect</h2>
            <p>
              Account information (Firebase UID, email, display name), uploaded source videos,
              audio/image assets, EditDoc JSON edits, AI generation prompts, abuse/support
              submissions, operational error logs (with secrets redacted), and Razorpay order/payment
              identifiers (never raw card details).
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">2. Storage, Retention &amp; Subprocessors</h2>
            <p>
              Media objects are stored privately in Cloudflare R2 and served only via short-lived
              signed URLs. Exports and generated AI media expire automatically after 7 days.
              Subprocessors include Firebase Auth (Google), MongoDB, Redis, Cloudflare R2,
              Whisper/LLM providers, Google Gemini/Veo, and Razorpay.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">3. Your Rights &amp; Data Deletion</h2>
            <p>
              You may update your display name or permanently erase your account, database records,
              Firebase Auth identity, and R2 media objects from{" "}
              <code className="font-mono text-rc-text">/settings</code>. Contact support at{" "}
              <code className="font-mono text-rc-text">/contact</code> for additional data
              inquiries.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-rc-text">4. Backups &amp; Security</h2>
            <p>
              Compressed database snapshots are stored privately in Cloudflare R2 under the{" "}
              <code className="font-mono text-rc-text">backups/</code> prefix. Access to
              administrative tools is strictly role-protected on the server. Add retention periods
              for backups and DPO contact info after legal review.
            </p>
          </section>
        </Card>
      </main>
    </div>
  );
}
