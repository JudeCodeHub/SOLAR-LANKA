"use client";

import { Bell, CalendarCheck, Camera, CircleCheck, FileText, type LucideIcon } from "lucide-react";
import Link from "next/link";

import type { Notification } from "@/lib/api/notifications";

import { useNotifications } from "./NotificationsContext";

const ICONS: Record<string, LucideIcon> = {
  "request.submitted": FileText,
  "quotation.accepted": CircleCheck,
  "installation.submitted": Camera,
  "site_visit.completed": CalendarCheck,
};

function hrefOf({ targetKind, targetId }: Notification) {
  if (targetKind === "request" && targetId) return `/dashboard/requests/${targetId}`;
  if (targetKind === "installation" && targetId) return `/dashboard/installations/${targetId}`;
  if (targetKind === "site_visit") return "/dashboard/site-visits";
  return "/dashboard/notifications";
}

function timeOf(value: string, today: boolean) {
  const date = new Date(value);
  return today ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Notifications under Today and Earlier. Opening one marks it read. */
export function NotificationList({ items, onOpen }: { items: Notification[]; onOpen?: () => void }) {
  const { markRead } = useNotifications();
  const now = new Date().toDateString();
  const isToday = (item: Notification) => new Date(item.createdAt).toDateString() === now;
  const groups = [
    { title: "Today", items: items.filter(isToday) },
    { title: "Earlier", items: items.filter((item) => !isToday(item)) },
  ].filter((group) => group.items.length > 0);

  return groups.map((group) => (
    <section key={group.title}>
      <h3 className="px-3 pt-3 pb-1 text-[10px] font-semibold tracking-wider text-gray-500 uppercase">{group.title}</h3>
      <ul>
        {group.items.map((item) => {
          const Icon = ICONS[item.kind] ?? Bell;
          return (
            <li key={item.id}>
              <Link
                href={hrefOf(item)}
                onClick={() => {
                  markRead(item);
                  onOpen?.();
                }}
                className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-[var(--brand-orange)]"
              >
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${item.readAt ? "bg-gray-100 text-gray-500" : "bg-[#fff0e0] text-orange-700"}`}>
                  <Icon aria-hidden className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${item.readAt ? "text-gray-700" : "font-semibold text-gray-900"}`}>{item.title}</span>
                  <span className="block truncate text-xs text-gray-600">{item.body}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-[11px] text-gray-500">{timeOf(item.createdAt, isToday(item))}</span>
                  {!item.readAt && <span role="img" aria-label="Unread" className="h-2 w-2 rounded-full bg-[var(--brand-orange)]" />}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

/** What stands in the list's place while there is nothing to list. */
export function NotificationState({ empty }: { empty: string }) {
  const { items, failed, refresh } = useNotifications();
  if (failed && !items) {
    return (
      <div role="alert" className="flex flex-col items-center gap-2 px-3 py-10 text-sm">
        <span className="text-red-700">Notifications could not be loaded.</span>
        <button type="button" onClick={refresh} className="font-semibold text-orange-700 hover:underline">
          Retry
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 px-3 py-10 text-sm text-gray-600">
      <Bell aria-hidden className="h-6 w-6 text-gray-300" />
      {items ? empty : "Loading"}
    </div>
  );
}
