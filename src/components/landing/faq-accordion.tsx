"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "formats",
    question: "Which video formats can I upload?",
    answer:
      "ReelCraft is designed around standard MP4, MOV, and WebM recordings—whether horizontal 16:9 podcasts, screen shares, interviews, or keynote talks.",
  },
  {
    id: "framing",
    question: "How does 9:16 vertical framing work?",
    answer:
      "Each extracted moment is placed inside a 9:16 canvas with subject-lock crop guides, so speakers stay centered on the upper third while captions sit comfortably below.",
  },
  {
    id: "captions",
    question: "Can I change caption styles after clips are generated?",
    answer:
      "Yes. Open any clip in the editor to switch between Kinetic Glow, Bold Pop, Editorial Clean, and Minimal caption presets, then adjust zoom and audio levels before exporting.",
  },
  {
    id: "privacy",
    question: "How are my uploaded videos stored and protected?",
    answer:
      "Uploaded videos stream directly to private Cloudflare R2 storage using short-lived presigned URLs and are accessible only by your authenticated account. Exports and generated media expire automatically after 7 days, and you can delete all data anytime from /settings.",
  },
  {
    id: "reduced-motion",
    question: "Does the interface respect accessibility and reduced motion?",
    answer:
      "Yes. All interactive controls ship with keyboard navigation and visible focus rings, and every scroll reveal, slider transition, and word-by-word caption animation respects prefers-reduced-motion.",
  },
  {
    id: "export",
    question: "What output resolution is targeted for Reels and Shorts?",
    answer:
      "Exports are framed for crisp vertical playback at 1080 × 1920 (9:16) with safe-zone margins tuned for platform overlays.",
  },
];

export function FaqAccordion() {
  const prefersReducedMotion = useReducedMotion();
  const [openId, setOpenId] = React.useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  return (
    <div className="divide-y divide-rc-border overflow-hidden rounded-rc-lg border border-rc-border bg-rc-surface shadow-rc-sm">
      {FAQ_ITEMS.map((item) => {
        const isOpen = openId === item.id;
        const panelId = `faq-panel-${item.id}`;
        const buttonId = `faq-trigger-${item.id}`;

        return (
          <div key={item.id} className="transition-colors hover:bg-white/1.5">
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId((prev) => (prev === item.id ? null : item.id))}
                className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left transition-colors sm:px-6 rc-focus-ring"
              >
                <span className="font-heading text-base font-semibold tracking-[-0.015em] text-rc-text sm:text-lg">
                  {item.question}
                </span>
                <motion.span
                  animate={{ rotate: isOpen ? 180 : 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: "easeOut" }}
                  className={cn(
                    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-rc-border bg-rc-raised text-rc-muted transition-colors",
                    isOpen && "border-rc-accent-start/45 text-[#FF8866]"
                  )}
                >
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </motion.span>
              </button>
            </h3>

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  initial={prefersReducedMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <p className="px-5 pb-6 pr-12 text-sm leading-relaxed text-rc-muted sm:px-6 sm:pr-16">
                    {item.answer}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
