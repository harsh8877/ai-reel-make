import type { Metadata } from "next";
import { SkillsGalleryClient } from "@/components/skills/skills-gallery-client";

export const metadata: Metadata = {
  title: "Skills Gallery — ReelCraft",
  description:
    "Browse 12 visual editing skills combining ReelCraft effects, colour grades, and AI chat commands.",
};

export default function SkillsPage() {
  return <SkillsGalleryClient />;
}
