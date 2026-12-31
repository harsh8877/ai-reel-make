"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import {
  listNotifications,
  markAllNotificationsRead,
  type ApiNotification,
} from "@/lib/api";
import { cn } from "@/lib/cn";

export function NotificationBell() {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<ApiNotification[]>([]);
  const [unread, setUnread] = React.useState(0);
  const wrapRef = React.useRef<HTMLDivElement>(null);

  const load = React.useCallback(async () => {
    try {
      const res = await listNotifications();
      setItems(res.notifications);
      setUnread(res.unreadCount);
    } catch {
      // Ignore silent background poll failures
    }
  }, []);

  React.useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  React.useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnread(0);
    } catch {
      // noop
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void load();
        }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-rc-border bg-rc-surface text-rc-muted transition-colors hover:bg-rc-raised hover:text-rc-text rc-focus-ring"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rc-accent-start px-1 font-mono text-[9.5px] font-bold text-rc-bg">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-rc-lg border border-rc-border bg-[#12121A] shadow-rc-lg">
          <div className="flex items-center justify-between border-b border-rc-border px-3.5 py-2.5">
            <span className="font-heading text-xs font-semibold text-rc-text">
              Alerts ({unread} unread)
            </span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium text-rc-accent-start hover:underline"
              >
                <CheckCheck className="h-3 w-3" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-rc-border/60">
            {items.length === 0 ? (
              <p className="p-5 text-center text-xs text-rc-muted">
                No notifications yet.
              </p>
            ) : (
              items.map((n) => {
                const inner = (
                  <div
                    className={cn(
                      "px-3.5 py-3 text-left transition-colors hover:bg-rc-raised/80",
                      !n.read && "bg-rc-accent-start/6"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-rc-text">{n.title}</p>
                      {!n.read && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rc-accent-start" />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-rc-muted">
                      {n.message}
                    </p>
                  </div>
                );
                return n.href ? (
                  <Link
                    key={n._id}
                    href={n.href}
                    onClick={() => setOpen(false)}
                    className="block"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div key={n._id}>{inner}</div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
