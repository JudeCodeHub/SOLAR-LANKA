import { apiFetch } from "@/lib/api/client";

/** Warranty and exclusions every new quotation of the company starts with. */
export type QuotationDefaults = { warrantyTerms: string | null; exclusions: string | null };

export type EmailKind = "request.submitted" | "quotation.accepted" | "message.received" | "installation.submitted" | "site_visit.completed";

export type NotificationPreferences = { remindersEnabled: boolean; emailEnabled: boolean; mutedKinds: EmailKind[]; mutedScreenKinds: EmailKind[] };

export type SentEmail = { id: string; kind: string; createdAt: string };

export function readSentEmails(token: string | null) {
  return apiFetch<SentEmail[]>("/users/me/notification-preferences/sent", { token });
}

export function readQuotationDefaults(companyId: string, token: string | null) {
  return apiFetch<QuotationDefaults>(`/companies/${companyId}/quotation-defaults`, { token });
}

export function saveQuotationDefaults(companyId: string, body: QuotationDefaults, token: string | null) {
  return apiFetch<QuotationDefaults>(`/companies/${companyId}/quotation-defaults`, { method: "PUT", body, token });
}

export function readPreferences(token: string | null) {
  return apiFetch<NotificationPreferences>("/users/me/notification-preferences", { token });
}

export function savePreferences(body: NotificationPreferences, token: string | null) {
  return apiFetch<NotificationPreferences>("/users/me/notification-preferences", { method: "PUT", body, token });
}

/** One place the account is signed in. No sign-in token is sent to the browser. */
export type Device = { id: string; userAgent: string | null; createdAt: string; current: boolean };

export function readDevices(token: string | null) {
  return apiFetch<Device[]>("/users/me/sessions", { token });
}

export function signOutDevice(id: string, token: string | null) {
  return apiFetch<void>(`/users/me/sessions/${encodeURIComponent(id)}`, { method: "DELETE", token });
}

export function signOutOtherDevices(token: string | null) {
  return apiFetch<void>("/users/me/sessions", { method: "DELETE", token });
}
