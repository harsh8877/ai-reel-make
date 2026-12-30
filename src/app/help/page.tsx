import type { Metadata } from "next";
import Link from "next/link";
import { HelpCircle, LifeBuoy, ShieldAlert, Sparkles, Upload, Wallet } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { Button, Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "Help Center — ReelCraft",
  description: "Guides, upload limits, editing, AI generation limits, credits, and billing FAQ.",
};

const HELP_SECTIONS = [
  {
    icon: Upload,
    title: "Uploading Videos",
    items: [
      {
        q: "What formats and sizes are supported?",
        a: "MP4, MOV, and WebM up to 500 MB and 10 minutes long. Files upload directly to Cloudflare R2 via presigned URLs.",
      },
      {
        q: "Why did my upload get rejected?",
        a: "Every upload is verified server-side with ffprobe for duration/codec, checked against your storage quota, and screened against upload metadata moderation rules.",
      },
    ],
  },
  {
    icon: Sparkles,
    title: "AI Generation (/generate) & 7-Day Library",
    items: [
      {
        q: "What models power generation?",
        a: "Video clips (4, 6, or 8s in 16:9 or 9:16) run on Google Veo 3.1 GA (`veo-3.1-fast-generate-001` by default). Images run on `gemini-3.1-flash-image` with optional reference image uploads.",
      },
      {
        q: "Why can I only run one job at a time?",
        a: "ReelCraft queues one active generation per user to keep wait times fair and enforce daily per-user and site-wide spend caps atomically.",
      },
      {
        q: "How long are generated files kept?",
        a: "Exports and generated media are deleted automatically from Cloudflare R2 after 7 days. Save generated images to Editor Assets to keep them for your timeline.",
      },
    ],
  },
  {
    icon: Wallet,
    title: "Plans, Credits & Razorpay Billing",
    items: [
      {
        q: "How do credits work?",
        a: "Free includes 20 credits/month (2 GB storage) and Pro includes 300 credits/month (50 GB storage). Uploading a project uses 5 credits, exporting uses 2, AI images use 2, and AI videos use 10.",
      },
      {
        q: "Are failed or safety-blocked generations charged?",
        a: "No. Both reserved USD spend ledger limits and plan credits are refunded automatically if a generation fails or is blocked by safety filters.",
      },
    ],
  },
  {
    icon: ShieldAlert,
    title: "Privacy, Safety & Account Deletion",
    items: [
      {
        q: "How do I delete my account and all data?",
        a: "Go to Account & Billing (/settings) → Profile & Storage → Delete Account. Typing DELETE permanently erases your Firebase login, MongoDB records, and stored R2 media files.",
      },
      {
        q: "How do I report copyright or abusive content?",
        a: "Use the Contact & Report Abuse form at /contact. Reports are stored in MongoDB and reviewed directly in the administrator moderation console.",
      },
    ],
  },
];

export default function HelpPage() {
  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />
      <main className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="space-y-2 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rc-accent-start/30 bg-rc-accent-start/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#FF8866]">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Help Center
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
            Guides &amp; Troubleshooting
          </h1>
          <p className="mx-auto max-w-xl text-sm text-rc-muted">
            Everything you need to know about uploading, editing with EditDoc, AI generation limits,
            and billing.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {HELP_SECTIONS.map(({ icon: Icon, title, items }) => (
            <Card key={title} padding="lg" className="space-y-4">
              <div className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 text-rc-accent-start" aria-hidden="true" />
                <h2 className="font-heading text-lg font-semibold text-rc-text">{title}</h2>
              </div>
              <div className="space-y-3">
                {items.map((item) => (
                  <div key={item.q} className="space-y-1">
                    <h3 className="text-sm font-medium text-rc-text">{item.q}</h3>
                    <p className="text-xs leading-relaxed text-rc-muted">{item.a}</p>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>

        <Card padding="lg" className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div className="flex items-center gap-3">
            <LifeBuoy className="h-6 w-6 text-rc-accent-start" aria-hidden="true" />
            <div>
              <h2 className="font-heading text-base font-semibold">Still need help?</h2>
              <p className="text-xs text-rc-muted">
                Send a support message or submit an abuse/copyright report.
              </p>
            </div>
          </div>
          <Link href="/contact">
            <Button variant="primary">Contact &amp; Report Abuse</Button>
          </Link>
        </Card>
      </main>
    </div>
  );
}
