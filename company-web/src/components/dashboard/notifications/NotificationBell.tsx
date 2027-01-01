"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { NotificationList, NotificationState } from "./NotificationList";
import { useNotifications } from "./NotificationsContext";

const ID = "notification-menu";
const SHOWN = 5;

/**
 * The bell and its popup: beside the button on a wide screen, up from the
 * bottom on a phone. The browser closes it on Escape or an outside press.
 */
export function NotificationBell() {
  const { items, unread, online, markAllRead } = useNotifications();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = () => menu.current?.hidePopover();

  // The popup sits in the top layer, so it is told where its button is.
  function place() {
    const box = button.current?.getBoundingClientRect();
    if (!box) return;
    menu.current?.style.setProperty("--top", `${box.bottom + 10}px`);
    menu.current?.style.setProperty("--right", `${document.documentElement.clientWidth - box.right}px`);
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={ID}
        onClick={place}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative grid h-9 w-9 place-items-center rounded-lg text-gray-500 transition-[background-color,color,scale] hover:bg-amber-100/60 hover:text-gray-900 active:scale-95"
      >
        <Bell aria-hidden className="h-5 w-5" />
        {unread > 0 && (
          <span aria-hidden className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--brand-orange)] px-1 text-[10px] font-bold text-gray-950 ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      <div
        ref={menu}
        id={ID}
        popover="auto"
        role="dialog"
        aria-label="Notifications"
        data-no-scrollbar
        className="fixed inset-auto inset-x-0 bottom-0 m-0 max-h-[80dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-[#eadfd3] bg-white p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-gray-900 shadow-[0_24px_50px_-20px_rgba(60,30,10,.35)] transition-[opacity,translate] duration-150 ease-out backdrop:bg-black/30 motion-reduce:transition-none sm:inset-x-auto sm:top-[var(--top)] sm:right-[var(--right)] sm:bottom-auto sm:w-96 sm:rounded-2xl sm:pb-2 sm:backdrop:bg-transparent starting:open:translate-y-1 starting:open:opacity-0"
      >
        <div className="flex items-center justify-between gap-3 px-3 py-2">
          <h2 className="text-sm font-semibold">
            Notifications
            {!online && <span className="ml-2 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-700">Offline</span>}
          </h2>
          {unread > 0 && (
            <button type="button" onClick={markAllRead} className="text-xs font-semibold text-orange-700 hover:underline">
              Mark all as read
            </button>
          )}
        </div>
        {items?.length ? <NotificationList items={items.slice(0, SHOWN)} onOpen={close} /> : <NotificationState empty="No notifications" />}
        <Link href="/dashboard/notifications" onClick={close} className="mt-1 block border-t border-[#f0e7dc] py-2.5 text-center text-sm font-semibold text-gray-800 hover:text-orange-700">
          View all
        </Link>
      </div>
    </>
  );
}
