import type { Metadata } from "next";
import { AppHeader } from "@/components/layout/app-header";
import { UploadPageClient } from "@/components/upload/upload-page-client";

export const metadata: Metadata = {
  title: "Upload Video — ReelCraft",
  description:
    "Upload MP4, MOV, or WebM videos up to 500 MB and 10 minutes to automatically generate editable 9:16 reels.",
};

export default function UploadPage() {
  return (
    <div className="min-h-screen bg-rc-bg">
      <AppHeader />
      <main>
        <UploadPageClient />
      </main>
    </div>
  );
}
