import type { Metadata } from "next";
import { AppHeader } from "@/components/layout/app-header";
import { StyleguideClient } from "@/components/styleguide/styleguide-client";

export const metadata: Metadata = {
  title: "Styleguide — ReelCraft Design System",
  description:
    "Interactive design system reference showcasing ReelCraft tokens, typography, spacing, and all reusable components across default, hover, active, disabled, and loading states.",
};

export default function StyleguidePage() {
  return (
    <div className="min-h-screen bg-rc-bg">
      <AppHeader />
      <main>
        <StyleguideClient />
      </main>
    </div>
  );
}
