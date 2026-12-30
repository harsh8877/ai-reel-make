"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { AuthForm } from "./auth-form";
import { useAuthStore } from "@/stores/auth-store";

interface AuthGateProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
}

/**
 * Protects private routes (`/upload`, `/projects`, `/projects/[id]`, `/editor/[clipId]`,
 * `/generate`, `/settings`, `/admin`) with Email/Password Sign In, Sign Up, Forgot Password,
 * and Google Sign-In.
 */
export function AuthGate({
  children,
  title = "Sign in to ReelCraft",
  description = "Sign in with your email and password, create an account, or continue with Google.",
}: AuthGateProps) {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="flex items-center gap-3 rounded-full border border-rc-border bg-rc-surface px-5 py-2.5 text-sm text-rc-muted">
          <Loader2 className="h-4 w-4 animate-spin text-rc-accent-start" aria-hidden="true" />
          <span>Checking session…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex min-h-[72vh] max-w-md items-center justify-center px-4 py-10">
        <AuthForm title={title} description={description} />
      </div>
    );
  }

  return <>{children}</>;
}
