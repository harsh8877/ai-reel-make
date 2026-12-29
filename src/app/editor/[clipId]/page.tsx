import type { Metadata } from "next";
import { EditorWorkspace } from "@/components/editor/editor-workspace";

export const metadata: Metadata = {
  title: "Reel Editor — ReelCraft",
  description:
    "Full-height 9:16 video editor powered by @remotion/player, frame-based EditDoc JSON state, undo/redo history, and AI editing assistant.",
};

interface EditorPageProps {
  params: Promise<{ clipId: string }>;
}

export default async function EditorClipPage({ params }: EditorPageProps) {
  const { clipId } = await params;

  return <EditorWorkspace clipId={clipId} />;
}
