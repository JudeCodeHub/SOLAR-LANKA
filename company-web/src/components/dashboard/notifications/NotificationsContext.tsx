"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { io } from "socket.io-client";
import { toast } from "sonner";

import { countUnread, listNotifications, readAllNotifications, readNotification, type Notification } from "@/lib/api/notifications";
import { getAuthToken } from "@/lib/auth-client";

type Value = {
  /** Newest first; null until the first answer. */
  items: Notification[] | null;
  unread: number;
  hasMore: boolean;
  failed: boolean;
  online: boolean;
  refresh: () => void;
  loadMore: () => Promise<void>;
  markRead: (item: Notification) => void;
  markAllRead: () => void;
};

const Context = createContext<Value | null>(null);

export function useNotifications() {
  const value = useContext(Context);
  if (!value) throw new Error("useNotifications needs NotificationsProvider");
  return value;
}

/** Keeps items already loaded, takes the newer copy of each, newest first. */
function merge(before: Notification[] | null, after: Notification[]) {
  const byId = new Map([...(before ?? []), ...after].map((item) => [item.id, item]));
  return [...byId.values()].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt) || b.id.localeCompare(a.id));
}

const watchOnline = (changed: () => void) => {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
};

const markedRead = (items: Notification[] | null, ids: string[]) => items?.map((item) => (ids.includes(item.id) && !item.readAt ? { ...item, readAt: new Date().toISOString() } : item)) ?? null;

/** One list and one live connection, shared by the bell and the page. */
export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine, () => true);

  const recount = useCallback(() => {
    void countUnread(getAuthToken()).then(({ count }) => setUnread(count)).catch(() => {});
  }, []);

  // The database is the truth: this is read again whenever something may have been missed.
  const refresh = useCallback(() => {
    if (!getAuthToken()) return;
    recount();
    void listNotifications(getAuthToken())
      .then((page) => {
        setItems((before) => merge(before, page.items));
        setTotal(page.total);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [recount]);

  useEffect(() => {
    refresh();
    const socket = io(process.env.NEXT_PUBLIC_API_BASE_URL!, { auth: (send) => send({ token: getAuthToken() }) });
    // Also runs after every reconnection.
    socket.on("connect", refresh);
    socket.on("notification.new", (item: Notification) => {
      if (item.targetApps.includes("company_web")) refresh();
    });
    socket.on("notification.read", ({ id }: { id: string }) => {
      setItems((before) => markedRead(before, [id]));
      recount();
    });
    socket.on("notification.read_all", ({ ids }: { ids: string[] }) => {
      setItems((before) => markedRead(before, ids));
      recount();
    });
    const resume = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", refresh);
      socket.close();
    };
  }, [refresh, recount]);

  const value = useMemo<Value>(
    () => ({
      items,
      unread,
      failed,
      online,
      refresh,
      hasMore: (items?.length ?? 0) < total,
      async loadMore() {
        const last = items?.at(-1);
        if (!last) return;
        try {
          const page = await listNotifications(getAuthToken(), last.id);
          setItems((before) => merge(before, page.items));
          setTotal(page.total);
        } catch {
          toast.error("Older notifications could not be loaded.");
        }
      },
      markRead(item) {
        if (item.readAt) return;
        setItems((before) => markedRead(before, [item.id]));
        setUnread((n) => Math.max(0, n - 1));
        void readNotification(item.id, getAuthToken()).catch(refresh);
      },
      markAllRead() {
        void readAllNotifications(getAuthToken())
          .then(({ ids }) => {
            setItems((before) => markedRead(before, ids));
            recount();
          })
          .catch(() => toast.error("Notifications could not be marked as read."));
      },
    }),
    [items, total, unread, failed, online, refresh, recount],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
