import type { Metadata } from "next";
import { AdminPageClient } from "@/components/admin/admin-page-client";

export const metadata: Metadata = {
  title: "Admin — ReelCraft",
  description: "Role-protected operations, moderation, AI cost, failures, and backups panel.",
};

export default function AdminPage() {
  return <AdminPageClient />;
}
