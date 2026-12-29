"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Palette, FolderOpen, Sparkles, Upload } from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { cn } from "@/lib/cn";

const NAV_ITEMS = [
  { href: "/", label: "Create", icon: Sparkles },
  { href: "/projects", label: "Projects", icon: FolderOpen },
  { href: "/styleguide", label: "Styleguide", icon: Palette },
] as const;

export function AppHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-rc-border bg-[#0B0B0F]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
        <BrandLogo showBadge />

        <nav
          aria-label="Primary"
          className="flex items-center gap-1 rounded-[12px] border border-rc-border bg-rc-surface/90 p-1"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-[9px] px-3 text-[13px] font-medium transition-all duration-150 rc-focus-ring",
                  isActive
                    ? "bg-rc-raised text-rc-text border border-white/10 shadow-[var(--shadow-rc-sm)]"
                    : "text-rc-muted border border-transparent hover:text-rc-text hover:bg-white/[0.05]"
                )}
              >
                <Icon className={cn("h-3.5 w-3.5", isActive && "text-[#FF7A45]")} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 sm:flex">
          <Link
            href="/#upload"
            className="inline-flex h-9 items-center gap-2 rounded-[12px] border border-white/10 bg-rc-gradient px-4 text-[13px] font-medium text-white shadow-[var(--shadow-rc-glow)] transition-all duration-150 hover:brightness-110 active:scale-[0.98] rc-focus-ring"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload Video</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
