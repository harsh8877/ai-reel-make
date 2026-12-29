import type { Metadata } from "next";
import { GeneratePageClient } from "@/components/generate/generate-page-client";

export const metadata: Metadata = {
  title: "Generate — ReelCraft",
  description:
    "Generate 4, 6, or 8 second AI video clips and custom images with daily spend limits, safety filtering, and 7-day auto-cleanup.",
};

export default function GeneratePage() {
  return <GeneratePageClient />;
}
