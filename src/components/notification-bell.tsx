"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type NotificationItem = {
  id: string;
  title: string;
  summary: string;
  category: string;
  date: string;
  href: string;
};

function isNotificationItem(value: unknown): value is NotificationItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.summary === "string" &&
    typeof item.category === "string" &&
    typeof item.date === "string" &&
    typeof item.href === "string";
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export function NotificationBell({ scope }: { scope: "school" | "platform" }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadNotifications = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setIsLoading(true);
      setErrorMessage("");
    }
    try {
      const response = await fetch(`/api/notifications?scope=${scope}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Notification request failed with status ${response.status}.`);
      const result: unknown = await response.json();
      if (!result || typeof result !== "object" || !("items" in result) ||
        !Array.isArray(result.items) || !result.items.every(isNotificationItem)) {
        throw new Error("The notification response had an unexpected format.");
      }
      setItems(result.items);
      setErrorMessage("");
    } catch (error) {
      console.error("Notifications could not be loaded.", error);
      setErrorMessage("Notifications could not be loaded. Please try again.");
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadNotifications(false), 0);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadNotifications(false);
    };
    const interval = window.setInterval(refreshWhenVisible, 60_000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [loadNotifications]);

  return (
    <Popover onOpenChange={(open) => {
      if (open) void loadNotifications();
    }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={items.length ? `Notifications, ${items.length} recent items` : "Notifications"}
          title="Notifications"
          className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
        >
          <Bell size={18} aria-hidden="true" />
          {items.length > 0 && (
            <span aria-hidden="true" className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white">
              {items.length}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] border border-slate-200 bg-white p-4 text-slate-900 shadow-xl">
        <h2 className="text-sm font-semibold">Notifications</h2>
        <p className="mt-1 text-xs text-slate-500">
          {scope === "platform" ? "Items needing platform attention" : "Recent notices for your school"}
        </p>
        {isLoading ? (
          <p role="status" className="mt-4 text-sm text-slate-600">Loading notifications…</p>
        ) : errorMessage ? (
          <div className="mt-4">
            <p role="alert" className="text-sm text-rose-700">{errorMessage}</p>
            <button type="button" onClick={() => void loadNotifications()} className="mt-2 text-sm font-semibold text-violet-700 hover:text-violet-900">
              Try again
            </button>
          </div>
        ) : items.length ? (
          <ul className="mt-3 max-h-[min(24rem,60vh)] space-y-2 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="block rounded-lg border border-slate-100 p-3 transition hover:border-violet-200 hover:bg-violet-50/50">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <time dateTime={item.date} className="shrink-0 text-[11px] text-slate-500">{formatDate(item.date)}</time>
                  </div>
                  <p className="mt-1 text-xs font-medium text-violet-700">{item.category}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{item.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-slate-600">No notifications right now.</p>
        )}
      </PopoverContent>
    </Popover>
  );
}
