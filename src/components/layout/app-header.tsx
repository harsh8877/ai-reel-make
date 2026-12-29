"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LogIn, LogOut, Menu, Upload, X } from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { Button, toast } from "@/components/ui";
import { useAuthStore } from "@/stores/auth-store";
import { cn } from "@/lib/cn";

const SECTION_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#captions", label: "Captions" },
  { href: "/#faq", label: "FAQ" },
] as const;

const APP_LINKS = [
  { href: "/projects", label: "Projects" },
  { href: "/generate", label: "Generate" },
  { href: "/settings", label: "Account" },
  { href: "/styleguide", label: "Styleguide" },
] as const;

interface AppHeaderProps {
  onUploadClick?: () => void;
}

export function AppHeader({ onUploadClick }: AppHeaderProps) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const user = useAuthStore((s) => s.user);
  const authConfigured = useAuthStore((s) => s.configured);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const signOutUser = useAuthStore((s) => s.signOutUser);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const handleUploadAction = () => {
    setMobileOpen(false);
    onUploadClick?.();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-rc-border bg-[#0B0B0F]/75 backdrop-blur-xl supports-[backdrop-filter]:bg-[#0B0B0F]/65">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <BrandLogo showBadge />

        {/* Desktop navigation */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-[12px] border border-rc-border bg-rc-surface/80 p-1 lg:flex"
        >
          {SECTION_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[9px] px-2.5 text-[12.5px] font-medium text-rc-muted transition-colors hover:bg-white/[0.06] hover:text-rc-text rc-focus-ring"
            >
              {item.label}
            </Link>
          ))}
          <span className="mx-1 h-4 w-px bg-rc-border" aria-hidden="true" />
          {APP_LINKS.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[9px] px-2.5 text-[12.5px] font-medium transition-colors rc-focus-ring",
                  isActive
                    ? "border border-white/10 bg-rc-raised text-rc-text shadow-[var(--shadow-rc-sm)]"
                    : "border border-transparent text-rc-muted hover:bg-white/[0.06] hover:text-rc-text"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href="/settings"
                aria-label="Open account & billing settings"
                className="rounded-full rc-focus-ring"
              >
                {user.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? user.email ?? "User avatar"}
                    className="h-8 w-8 rounded-full border border-white/15 object-cover transition-transform hover:scale-105"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-rc-raised text-xs font-semibold text-rc-text transition-colors hover:border-[#FF7A45]/50">
                    {(user.displayName ?? user.email ?? "U").slice(0, 1).toUpperCase()}
                  </span>
                )}
              </Link>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Sign out"
                onClick={() =>
                  void signOutUser().then(() =>
                    toast({ title: "Signed out", description: "Your session has ended." })
                  )
                }
                className="h-8 w-8"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled={!authConfigured}
              leftIcon={<LogIn className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() =>
                void signInWithGoogle().catch((err) =>
                  toast.error("Sign-in failed", err instanceof Error ? err.message : undefined)
                )
              }
              className="hidden sm:inline-flex"
            >
              Sign in
            </Button>
          )}

          {onUploadClick ? (
            <Button
              size="sm"
              variant="primary"
              onClick={handleUploadAction}
              leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
              className="hidden sm:inline-flex"
            >
              Upload a video
            </Button>
          ) : (
            <Link href="/upload" className="hidden sm:inline-flex rounded-[12px] rc-focus-ring">
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Upload a video
              </Button>
            </Link>
          )}

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[12px] border border-rc-border bg-rc-surface text-rc-text transition-colors hover:bg-rc-raised lg:hidden rc-focus-ring"
          >
            {mobileOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile drawer */}
      <AnimatePresence initial={false}>
        {mobileOpen && (
          <motion.div
            id="mobile-nav-drawer"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden border-t border-rc-border bg-[#0B0B0F]/95 backdrop-blur-xl lg:hidden"
          >
            <nav aria-label="Mobile navigation" className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 sm:px-6">
              {SECTION_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex h-10 items-center rounded-[10px] px-3 text-sm font-medium text-rc-muted transition-colors hover:bg-white/[0.06] hover:text-rc-text rc-focus-ring"
                >
                  {item.label}
                </Link>
              ))}
              <div className="my-2 h-px bg-rc-border" aria-hidden="true" />
              {APP_LINKS.map((item) => {
                const isActive = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex h-10 items-center rounded-[10px] px-3 text-sm font-medium transition-colors rc-focus-ring",
                      isActive
                        ? "bg-rc-raised text-rc-text"
                        : "text-rc-muted hover:bg-white/[0.06] hover:text-rc-text"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}

              <div className="my-2 h-px bg-rc-border" aria-hidden="true" />
              <div className="grid grid-cols-2 gap-1.5 px-1">
                <Link
                  href="/help"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-9 items-center justify-center rounded-[10px] border border-rc-border bg-rc-surface/60 text-xs font-medium text-rc-muted hover:text-rc-text rc-focus-ring"
                >
                  Help
                </Link>
                <Link
                  href="/contact"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-9 items-center justify-center rounded-[10px] border border-rc-border bg-rc-surface/60 text-xs font-medium text-rc-muted hover:text-rc-text rc-focus-ring"
                >
                  Contact
                </Link>
              </div>

              <div className="space-y-2 pt-3 sm:hidden">
                {user ? (
                  <Button
                    fullWidth
                    size="md"
                    variant="secondary"
                    onClick={() => {
                      setMobileOpen(false);
                      void signOutUser().then(() =>
                        toast({ title: "Signed out", description: "Your session has ended." })
                      );
                    }}
                    leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                  >
                    Sign out ({user.displayName ?? user.email})
                  </Button>
                ) : (
                  <Button
                    fullWidth
                    size="md"
                    variant="secondary"
                    disabled={!authConfigured}
                    onClick={() => {
                      setMobileOpen(false);
                      void signInWithGoogle().catch((err) =>
                        toast.error("Sign-in failed", err instanceof Error ? err.message : undefined)
                      );
                    }}
                    leftIcon={<LogIn className="h-4 w-4" aria-hidden="true" />}
                  >
                    Sign in with Google
                  </Button>
                )}

                {onUploadClick ? (
                  <Button
                    fullWidth
                    size="md"
                    variant="primary"
                    onClick={handleUploadAction}
                    leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
                  >
                    Upload a video
                  </Button>
                ) : (
                  <Link href="/upload" onClick={() => setMobileOpen(false)} className="block">
                    <Button
                      fullWidth
                      size="md"
                      variant="primary"
                      leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
                    >
                      Upload a video
                    </Button>
                  </Link>
                )}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
