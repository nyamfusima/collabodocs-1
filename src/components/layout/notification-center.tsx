"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import type { AppNotification } from "@/types";

function formatRelative(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to load notifications");
      setNotifications(result.data.notifications);
      setUnread(result.data.unread_count);
      setError(null);
    } catch (loadError) {
      if (signal?.aborted) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load notifications");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => void load(controller.signal), 0);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [load]);

  // Row Level Security filters realtime events, so this only ever fires for the caller's own notifications.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("user-notifications")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => void load())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function markRead(notification: AppNotification) {
    if (notification.read_at) return;
    const readAt = new Date().toISOString();
    setNotifications((current) =>
      current.map((item) => (item.id === notification.id ? { ...item, read_at: readAt } : item)),
    );
    setUnread((count) => Math.max(0, count - 1));
    try {
      const response = await fetch(`/api/notifications/${notification.id}`, { method: "PATCH" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to update notification");
    } catch (updateError) {
      await load();
      setError(updateError instanceof Error ? updateError.message : "Unable to update notification.");
    }
  }

  async function markAllRead() {
    if (markingAll || unread === 0) return;
    setMarkingAll(true);
    try {
      const response = await fetch("/api/notifications", { method: "PATCH" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Unable to update notifications");
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? readAt })));
      setUnread(0);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to mark notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="relative"
        onClick={() => setOpen((value) => !value)}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls="notification-panel"
      >
        <Bell />
        {unread > 0 && (
          <span className="bg-primary text-primary-foreground absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-4 font-semibold">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button>

      {open && (
        <div
          id="notification-panel"
          role="region"
          aria-label="Notifications"
          className="bg-surface fixed top-14 right-2 z-50 w-[min(24rem,calc(100vw-1rem))] rounded-xl border shadow-lg sm:absolute sm:top-full sm:right-0 sm:mt-2"
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Notifications</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void markAllRead()}
              disabled={unread === 0 || markingAll}
            >
              {markingAll ? <LoaderCircle className="animate-spin" /> : <CheckCheck />}
              Mark all as read
            </Button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {error && (
              <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800">
                {error}
              </p>
            )}
            {loading ? (
              <p role="status" className="text-muted-foreground flex items-center gap-2 px-4 py-6 text-sm">
                <LoaderCircle className="size-4 animate-spin" />
                Loading notifications...
              </p>
            ) : notifications.length === 0 ? (
              <p className="text-muted-foreground px-4 py-8 text-center text-sm">
                You&apos;re all caught up. Invitations, comments and access changes appear here.
              </p>
            ) : (
              <ul className="divide-y">
                {notifications.map((notification) => {
                  const content = (
                    <>
                      <span className="flex items-start gap-2">
                        {!notification.read_at && (
                          <span className="bg-primary mt-1.5 size-2 shrink-0 rounded-full" aria-label="Unread" />
                        )}
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{notification.title}</span>
                          <span className="text-muted-foreground block text-xs break-words">{notification.body}</span>
                          <time
                            className="text-muted-foreground mt-1 block text-[11px]"
                            dateTime={notification.created_at}
                          >
                            {formatRelative(notification.created_at)}
                          </time>
                        </span>
                      </span>
                    </>
                  );
                  const className = `hover:bg-muted/60 focus-visible:outline-ring block w-full px-4 py-3 text-left focus-visible:outline-2 ${
                    notification.read_at ? "opacity-70" : ""
                  }`;
                  return (
                    <li key={notification.id}>
                      {notification.document_id && notification.event_type !== "access_revoked" ? (
                        <Link
                          href={`/documents/${notification.document_id}`}
                          className={className}
                          onClick={() => {
                            void markRead(notification);
                            setOpen(false);
                          }}
                        >
                          {content}
                        </Link>
                      ) : (
                        <button type="button" className={className} onClick={() => void markRead(notification)}>
                          {content}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
