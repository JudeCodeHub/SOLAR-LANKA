import { apiFetch } from "@/lib/api/client";

/** This app's name on the server; each app shows only its own items. */
const APP = "company_web";

export type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  targetKind: string | null;
  targetId: string | null;
  targetApps: string[];
  readAt: string | null;
  createdAt: string;
};

export type NotificationPage = { items: Notification[]; total: number };

export function listNotifications(token: string | null, cursor?: string) {
  const after = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
  return apiFetch<NotificationPage>(`/users/me/notifications?app=${APP}&limit=20${after}`, { token });
}

export function countUnread(token: string | null) {
  return apiFetch<{ count: number }>(`/users/me/notifications/unread-count?app=${APP}`, { token });
}

export function readNotification(id: string, token: string | null) {
  return apiFetch<Notification>(`/users/me/notifications/${encodeURIComponent(id)}/read`, { method: "PUT", token });
}

export function readAllNotifications(token: string | null) {
  return apiFetch<{ ids: string[] }>("/users/me/notifications/read-all", { method: "POST", body: { app: APP }, token });
}
