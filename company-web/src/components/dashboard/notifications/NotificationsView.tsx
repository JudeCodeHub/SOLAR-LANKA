"use client";

import { useState } from "react";

import { NotificationList, NotificationState } from "./NotificationList";
import { useNotifications } from "./NotificationsContext";

const FILTERS = ["All", "Unread"] as const;

/** Every notification, newest first. */
export function NotificationsView() {
  const { items, unread, hasMore, online, loadMore, markAllRead } = useNotifications();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [busy, setBusy] = useState(false);
  const shown = (items ?? []).filter((item) => filter === "All" || !item.readAt);

  async function older() {
    setBusy(true);
    await loadMore();
    setBusy(false);
  }

  return (
    <div className="pb-24 md:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-900">Notifications</h1>
        {unread > 0 && (
          <button type="button" onClick={markAllRead} className="text-sm font-semibold text-orange-700 hover:underline">
            Mark all as read
          </button>
        )}
      </div>
      <div className="mt-4 flex items-center gap-2">
        {FILTERS.map((name) => (
          <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${filter === name ? "bg-gray-900 text-white" : "bg-white text-gray-700 ring-1 ring-[#eadfd3] hover:bg-orange-50"}`}>
            {name}
          </button>
        ))}
        {!online && <span className="rounded-md bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-700">Offline</span>}
      </div>
      <div className="mt-4 rounded-[1.75rem] border border-[#eadfd3] bg-white p-2 sm:p-3">
        {shown.length ? <NotificationList items={shown} /> : <NotificationState empty={filter === "All" ? "No notifications" : unread > 0 ? "Unread notifications are further back" : "No unread notifications"} />}
        {hasMore && (
          <button type="button" disabled={busy} onClick={() => void older()} className="mt-2 block w-full border-t border-[#f0e7dc] py-2.5 text-sm font-semibold text-gray-800 hover:text-orange-700 disabled:opacity-50">
            {busy ? "Loading" : "Load older"}
          </button>
        )}
      </div>
    </div>
  );
}
