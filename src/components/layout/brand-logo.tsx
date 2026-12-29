import Link from "next/link";
import { cn } from "@/lib/cn";

interface BrandLogoProps {
  className?: string;
  showBadge?: boolean;
}

export function BrandLogo({ className, showBadge = false }: BrandLogoProps) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-[12px] py-1 pr-2 rc-focus-ring",
        className
      )}
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-rc-gradient shadow-[var(--shadow-rc-glow)] transition-transform duration-200 group-hover:scale-105">
        {/* Stylized 9:16 crop frame + play cut mark */}
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-white"
        >
          <rect
            x="6.5"
            y="3"
            width="11"
            height="18"
            rx="3"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <path
            d="M10.5 9.2L15.2 12L10.5 14.8V9.2Z"
            fill="currentColor"
          />
        </svg>
      </span>

      <span className="flex items-center gap-2">
        <span className="font-heading text-lg font-bold tracking-[-0.03em] text-rc-text">
          Reel<span className="text-rc-gradient">Craft</span>
        </span>
        {showBadge && (
          <span className="rounded-full border border-white/10 bg-rc-raised px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-rc-muted">
            Studio
          </span>
        )}
      </span>
    </Link>
  );
}
