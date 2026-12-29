import { AppHeader } from "@/components/layout/app-header";
import { ReelEditorShell } from "@/components/editor/reel-editor-shell";

interface EditorPageProps {
  params: Promise<{ reelId: string }>;
}

export default async function EditorPage({ params }: EditorPageProps) {
  const { reelId } = await params;

  return (
    <div className="min-h-screen bg-rc-bg">
      <AppHeader />
      <main>
        <ReelEditorShell reelId={reelId} />
      </main>
    </div>
  );
}
