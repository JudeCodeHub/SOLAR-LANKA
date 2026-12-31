import { apiBlob, apiFetch, apiUpload } from "./client";
import type { MilestoneKind } from "./installations";
import type { VisitPurpose } from "./site-visits";

export type ChatKind = "customer" | "technician";

export type ChatPerson = {
  personId: string;
  name: string;
  lastMessage: string | null;
  lastAt: string | null;
  unread: boolean;
};

export type ChatMessage = {
  id: string;
  /** "staff" and "system" speak for the company; "person" is the other side. */
  sender: "staff" | "person" | "system";
  body: string;
  fileName: string | null;
  fileType: string | null;
  createdAt: string;
};

type ChatVisit = { startsAt: string; endsAt: string; purpose: VisitPurpose; includesInstallation: boolean };

export type ChatJob = {
  installationId: string;
  district: string | null;
  cancelled: boolean;
  /** Null once every step is completed. */
  currentKind: MilestoneKind | null;
  nextVisit: ChatVisit | null;
};

export type Thread = {
  personId: string;
  name: string;
  kind: ChatKind;
  messages: ChatMessage[];
  /** A customer's installations. */
  jobs: ChatJob[];
  /** A technician's booked visits. */
  visits: (ChatVisit & { installationId: string; customerName: string; lead: boolean })[];
};

const base = (companyId: string) => `/companies/${companyId}/messages`;

export function listChatPeople(companyId: string, kind: ChatKind, token: string | null) {
  return apiFetch<ChatPerson[]>(`${base(companyId)}?kind=${kind}`, { token });
}

export function hasUnreadMessages(companyId: string, token: string | null) {
  return apiFetch<{ unread: boolean }>(`${base(companyId)}/unread`, { token });
}

/** Reading a chat marks it as read. */
export function getThread(companyId: string, personId: string, token: string | null) {
  return apiFetch<Thread>(`${base(companyId)}/${personId}`, { token });
}

export function sendMessage(companyId: string, personId: string, input: { body: string; file: File | null }, token: string | null) {
  return apiUpload<Thread>(`${base(companyId)}/${personId}`, { file: input.file, fields: { body: input.body }, token });
}

export function getMessageFile(companyId: string, personId: string, messageId: string, token: string | null) {
  return apiBlob(`${base(companyId)}/${personId}/files/${messageId}`, token);
}
