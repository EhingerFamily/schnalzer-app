"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { unreadCount } from "@/app/(app)/benachrichtigungen/actions";
import { BellIcon } from "./icons";

/** Glocke mit Zahl der ungelesenen Benachrichtigungen; zählt bei jedem Seitenwechsel neu */
export function NotificationBell({ initial, variant = "icon" }: { initial: number; variant?: "icon" | "row" }) {
  const pathname = usePathname();
  const [count, setCount] = useState(initial);

  useEffect(() => {
    let alive = true;
    const refresh = () =>
      unreadCount()
        .then((n) => alive && setCount(n))
        .catch(() => {});
    refresh();
    const onRead = () => setCount(0);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    window.addEventListener("notifications-read", onRead);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.removeEventListener("notifications-read", onRead);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  const label = count ? `Benachrichtigungen, ${count} neu` : "Benachrichtigungen";
  const badge = count ? (
    <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-forest-ink px-1 text-[11px] font-bold leading-5 text-bg">
      {count > 9 ? "9+" : count}
    </span>
  ) : null;

  if (variant === "row") {
    const active = pathname === "/benachrichtigungen";
    return (
      <Link
        href="/benachrichtigungen"
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors ${
          active ? "bg-forest text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"
        }`}
      >
        <span className="relative">
          <BellIcon className="size-5" />
          {badge}
        </span>
        Benachrichtigungen
      </Link>
    );
  }

  return (
    <Link href="/benachrichtigungen" aria-label={label} className="relative -m-1 flex size-10 items-center justify-center rounded-full text-muted">
      <BellIcon className="size-6" />
      {badge}
    </Link>
  );
}
