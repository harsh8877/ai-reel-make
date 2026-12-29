import type { Metadata } from "next";
import { SettingsPageClient } from "@/components/settings/settings-page-client";

export const metadata: Metadata = {
  title: "Account & Billing — ReelCraft",
  description:
    "Manage your ReelCraft profile, project library, storage usage, Free and Pro credits, Razorpay test-mode checkout, billing history, and account deletion.",
};

export default function SettingsPage() {
  return <SettingsPageClient />;
}
