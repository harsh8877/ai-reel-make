import type { Metadata } from "next";
import { AppHeader } from "@/components/layout/app-header";
import { ProjectDetailClient } from "@/components/projects/project-detail-client";

export const metadata: Metadata = {
  title: "Project Reels — ReelCraft",
  description:
    "Review generated 9:16 reels for your uploaded video with timing details, preview playback, editing, and management controls.",
};

interface ProjectDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  const { id } = await params;

  return (
    <div className="min-h-screen bg-rc-bg">
      <AppHeader />
      <main>
        <ProjectDetailClient projectId={id} />
      </main>
    </div>
  );
}
