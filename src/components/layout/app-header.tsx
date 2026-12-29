"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, Upload, X } from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";

const SECTION_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#captions", label: "Captions" },
  { href: "/#faq", label: "FAQ" },
] as const;

const APP_LINKS = [
  { href: "/projects", label: "Projects" },
  { href: "/styleguide", label: "Styleguide" },
] as const;

interface AppHeaderProps {
  onUploadClick?: () => void;
}

export function AppHeader({ onUploadClick }: AppHeaderProps) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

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
              className="inline-flex h-8 items-center rounded-[9px] px-3 text-[13px] font-medium text-rc-muted transition-colors hover:bg-white/[0.05] hover:text-rc-text rc-focus-ring"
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
                  "inline-flex h-8 items-center rounded-[9px] px-3 text-[13px] font-medium transition-colors rc-focus-ring",
                  isActive
                    ? "border border-white/10 bg-rc-raised text-rc-text shadow-[var(--shadow-rc-sm)]"
                    : "border border-transparent text-rc-muted hover:bg-white/[0.05] hover:text-rc-text"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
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
            <Link href="/?upload=1" className="hidden sm:inline-flex rounded-[12px] rc-focus-ring">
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

              <div className="pt-3 sm:hidden">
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
                  <Link href="/?upload=1" onClick={() => setMobileOpen(false)} className="block">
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
