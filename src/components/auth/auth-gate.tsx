"use client";

import * as React from "react";
import { AlertCircle, Loader2, LogIn, Sparkles } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { useAuthStore } from "@/stores/auth-store";

interface AuthGateProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
}

/**
 * Protects private routes (`/upload`, `/projects`, `/projects/[id]`, `/editor/[clipId]`)
 * until the user signs in with Firebase Google Auth.
 */
export function AuthGate({
  children,
  title = "Sign in to ReelCraft",
  description = "Continue with your Google account to upload videos, generate 9:16 reels, and save edits securely.",
}: AuthGateProps) {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);
  const configured = useAuthStore((s) => s.configured);
  const error = useAuthStore((s) => s.error);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const [signingIn, setSigningIn] = React.useState(false);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="flex items-center gap-3 rounded-full border border-rc-border bg-rc-surface px-5 py-2.5 text-sm text-rc-muted">
          <Loader2 className="h-4 w-4 animate-spin text-[#FF7A45]" aria-hidden="true" />
          <span>Checking session…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex min-h-[68vh] max-w-md items-center justify-center px-4 py-12">
        <Card padding="lg" className="w-full space-y-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] bg-rc-gradient text-white shadow-[var(--shadow-rc-glow)]">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h1 className="font-heading text-2xl font-bold tracking-[-0.025em] text-rc-text">
              {title}
            </h1>
            <p className="text-sm leading-relaxed text-rc-muted">{description}</p>
          </div>

          {!configured && (
            <div className="flex items-start gap-2.5 rounded-[12px] border border-rc-warning/35 bg-rc-warning/10 p-3 text-left text-xs text-rc-warning">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Firebase is not configured yet. Copy <code>.env.example</code> to{" "}
                <code>.env.local</code> and add your <code>NEXT_PUBLIC_FIREBASE_*</code> keys.
              </span>
            </div>
          )}

          {error && configured && (
            <div className="flex items-start gap-2.5 rounded-[12px] border border-rc-danger/35 bg-rc-danger/10 p-3 text-left text-xs text-rc-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <Button
            size="lg"
            variant="primary"
            fullWidth
            disabled={!configured}
            isLoading={signingIn}
            loadingText="Signing in…"
            leftIcon={<LogIn className="h-4 w-4" aria-hidden="true" />}
            onClick={async () => {
              setSigningIn(true);
              try {
                await signInWithGoogle();
              } finally {
                setSigningIn(false);
              }
            }}
          >
            Continue with Google
          </Button>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
