"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { Button, Card, Tabs } from "@/components/ui";
import { useAuthStore } from "@/stores/auth-store";

type AuthMode = "signin" | "signup" | "reset";

interface AuthFormProps {
  title?: string;
  description?: string;
  initialMode?: "signin" | "signup";
  embedded?: boolean;
  onSuccess?: () => void;
}

export function AuthForm({
  title,
  description,
  initialMode = "signin",
  embedded = false,
  onSuccess,
}: AuthFormProps) {
  const configured = useAuthStore((s) => s.configured);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const signInWithEmail = useAuthStore((s) => s.signInWithEmail);
  const signUpWithEmail = useAuthStore((s) => s.signUpWithEmail);
  const resetPassword = useAuthStore((s) => s.resetPassword);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);

  const [mode, setMode] = React.useState<AuthMode>(initialMode);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const [resetSent, setResetSent] = React.useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setResetSent(false);
    clearError();
  };

  const activeError = localError ?? (configured ? storeError : null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetSent(false);

    if (!configured) {
      setLocalError("Firebase client environment variables are missing.");
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError("Please enter your email address.");
      return;
    }

    if (mode === "reset") {
      setSubmitting(true);
      try {
        await resetPassword(cleanEmail);
        setResetSent(true);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : "Could not send reset email.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setLocalError("Password must be at least 6 characters.");
      return;
    }

    if (mode === "signup") {
      if (!name.trim()) {
        setLocalError("Please enter your full name.");
        return;
      }
      if (password !== confirmPassword) {
        setLocalError("Passwords do not match.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(cleanEmail, password);
      } else {
        await signUpWithEmail(name, cleanEmail, password);
      }
      onSuccess?.();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      onSuccess?.();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setGoogleLoading(false);
    }
  };

  const resolvedTitle =
    mode === "reset"
      ? "Reset password"
      : mode === "signup"
        ? "Create your account"
        : title ?? "Sign in to ReelCraft";

  const resolvedDescription =
    mode === "reset"
      ? "Enter your email and we will send you a link to reset your password."
      : mode === "signup"
        ? "Start turning long videos into vertical 9:16 reels with 20 free monthly credits."
        : description ??
          "Sign in with your email and password, or continue with Google.";

  const content = (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="space-y-3 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rc-gradient text-white shadow-rc-glow">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-rc-text">
            {resolvedTitle}
          </h1>
          <p className="text-xs leading-relaxed text-rc-muted sm:text-sm">
            {resolvedDescription}
          </p>
        </div>
      </div>

      {/* Mode tabs (Sign In / Sign Up) */}
      {mode !== "reset" && (
        <Tabs
          items={[
            { id: "signin", label: "Sign In" },
            { id: "signup", label: "Sign Up" },
          ]}
          value={mode}
          onValueChange={(v) => switchMode(v as "signin" | "signup")}
          layoutId="auth-form-mode-tabs"
          size="sm"
          className="grid w-full grid-cols-2"
        />
      )}

      {/* Unconfigured warning */}
      {!configured && (
        <div className="flex items-start gap-2.5 rounded-rc-md border border-rc-warning/35 bg-rc-warning/10 p-3 text-left text-xs text-rc-warning">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Firebase is not configured yet. Copy <code>.env.example</code> to{" "}
            <code>.env.local</code> and add your <code>NEXT_PUBLIC_FIREBASE_*</code> keys.
          </span>
        </div>
      )}

      {/* Error banner */}
      {activeError && (
        <div className="flex items-start gap-2.5 rounded-rc-md border border-rc-danger/35 bg-rc-danger/10 p-3 text-left text-xs text-rc-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{activeError}</span>
        </div>
      )}

      {/* Reset email sent */}
      {resetSent && (
        <div className="flex items-start gap-2.5 rounded-rc-md border border-rc-success/35 bg-rc-success/10 p-3 text-left text-xs text-rc-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Password reset link sent to <strong>{email}</strong>. Check your inbox (and spam
            folder).
          </span>
        </div>
      )}

      {/* Email & Password Form */}
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 text-left">
        {mode === "signup" && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Full name</span>
            <div className="relative">
              <UserIcon
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-rc-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                autoComplete="name"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 pl-9 pr-3 text-sm text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
              />
            </div>
          </label>
        )}

        <div className="block space-y-1.5">
          <label htmlFor="auth-email" className="text-xs font-medium text-rc-muted">
            Email address
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-rc-muted"
              aria-hidden="true"
            />
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 pl-9 pr-3 text-sm text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
            />
          </div>
        </div>

        {mode !== "reset" && (
          <div className="block space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="auth-password" className="text-xs font-medium text-rc-muted">
                Password
              </label>
              {mode === "signin" && (
                <button
                  type="button"
                  onClick={() => switchMode("reset")}
                  className="rounded text-[11px] font-medium text-rc-accent-start transition-colors hover:text-rc-accent-end rc-focus-ring"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-rc-muted"
                aria-hidden="true"
              />
              <input
                id="auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "Min 6 characters" : "Enter password"}
                className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 pl-9 pr-10 text-sm text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-rc-muted hover:text-rc-text rc-focus-ring"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        )}

        {mode === "signup" && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-rc-muted">Confirm password</span>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-rc-muted"
                aria-hidden="true"
              />
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 pl-9 pr-3 text-sm text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
              />
            </div>
          </label>
        )}

        <Button
          type="submit"
          size="lg"
          variant="primary"
          fullWidth
          disabled={!configured || googleLoading}
          isLoading={submitting}
          loadingText={
            mode === "reset"
              ? "Sending link…"
              : mode === "signup"
                ? "Creating account…"
                : "Signing in…"
          }
          className="mt-1"
        >
          {mode === "reset"
            ? "Send Reset Link"
            : mode === "signup"
              ? "Create Account"
              : "Sign In"}
        </Button>
      </form>

      {mode === "reset" ? (
        <button
          type="button"
          onClick={() => switchMode("signin")}
          className="w-full rounded py-1 text-center text-xs font-medium text-rc-muted transition-colors hover:text-rc-text rc-focus-ring"
        >
          ← Back to Sign In
        </button>
      ) : (
        <>
          <div className="relative flex items-center gap-3 py-1">
            <span className="h-px flex-1 bg-rc-border" aria-hidden="true" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-rc-muted">
              or
            </span>
            <span className="h-px flex-1 bg-rc-border" aria-hidden="true" />
          </div>

          <Button
            type="button"
            size="lg"
            variant="secondary"
            fullWidth
            disabled={!configured || submitting}
            isLoading={googleLoading}
            loadingText="Opening Google…"
            onClick={() => void handleGoogle()}
            leftIcon={
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            }
          >
            Continue with Google
          </Button>
        </>
      )}
    </div>
  );

  if (embedded) return content;

  return (
    <Card padding="lg" variant="glass" className="w-full shadow-rc-lg">
      {content}
    </Card>
  );
}
