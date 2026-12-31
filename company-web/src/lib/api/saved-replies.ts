import { apiFetch } from "./client";

export type SavedReply = { id: string; title: string; body: string };

const replies = (companyId: string) => `/companies/${companyId}/saved-replies`;

export function listSavedReplies(companyId: string, token: string | null) {
  return apiFetch<SavedReply[]>(replies(companyId), { token });
}

export function saveReply(
  companyId: string,
  reply: { id?: string; title: string; body: string },
  token: string | null,
) {
  const { id, ...body } = reply;
  return apiFetch<SavedReply>(id ? `${replies(companyId)}/${id}` : replies(companyId), {
    method: id ? "PATCH" : "POST",
    body,
    token,
  });
}

export function deleteReply(companyId: string, id: string, token: string | null) {
  return apiFetch<void>(`${replies(companyId)}/${id}`, { method: "DELETE", token });
}
