"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/layout/app-header";
import { AuthForm } from "@/components/auth/auth-form";
import { useAuthStore } from "@/stores/auth-store";

export default function LoginPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);

  React.useEffect(() => {
    if (!loading && user) {
      router.replace("/projects");
    }
  }, [loading, user, router]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-rc-bg text-rc-text">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-24 h-96 w-[620px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,122,69,0.18)_0%,rgba(255,61,119,0.14)_40%,transparent_72%)] blur-[72px]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 rc-grid-backdrop rc-grid-fade opacity-35" />
      <AppHeader />
      <main className="relative z-10 mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center justify-center px-4 py-12">
        <AuthForm onSuccess={() => router.push("/projects")} />
      </main>
    </div>
  );
}
