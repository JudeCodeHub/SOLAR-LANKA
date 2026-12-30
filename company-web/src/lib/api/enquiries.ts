import { apiFetch } from "./client";

export type EnquiryStatus = "submitted" | "viewed" | "responding" | "closed" | "cancelled";

export type EnquiryListItem = {
  id: string;
  requestId: string;
  status: EnquiryStatus;
  /** The customer has accepted a quotation for this request. */
  accepted: boolean;
  createdAt: string;
  customerName: string | null;
  customerEmail: string | null;
  customerImage: string | null;
  district: string;
  details: string;
  monthlyConsumptionKwh: number | null;
};

export type EnquiryDetail = EnquiryListItem & {
  viewedAt: string | null;
  requirements: Record<string, unknown>;
};

export type EnquiryNote = {
  id: string;
  deliveryId: string;
  authorId: string;
  /** Only returned when listing. */
  authorName: string | null;
  body: string;
  createdAt: string;
};

export type Page<T> = {
  limit: number;
  offset: number;
  total: number;
  items: T[];
};

export function listEnquiries(
  companyId: string,
  token: string | null,
  pagination: { limit?: number; offset?: number } = {},
) {
  const params = new URLSearchParams();
  if (pagination.limit) params.set("limit", String(pagination.limit));
  if (pagination.offset) params.set("offset", String(pagination.offset));
  const query = params.toString();
  return apiFetch<Page<EnquiryListItem>>(
    `/companies/${companyId}/request-deliveries${query ? `?${query}` : ""}`,
    { token },
  );
}

export function readEnquiry(companyId: string, deliveryId: string, token: string | null) {
  return apiFetch<EnquiryDetail>(`/companies/${companyId}/request-deliveries/${deliveryId}`, { token });
}

export function updateEnquiryProgress(
  companyId: string,
  deliveryId: string,
  status: "viewed" | "responding",
  token: string | null,
) {
  return apiFetch<{ status: EnquiryStatus }>(
    `/companies/${companyId}/request-deliveries/${deliveryId}/progress`,
    { method: "PATCH", body: { status }, token },
  );
}

export function closeEnquiry(companyId: string, deliveryId: string, token: string | null) {
  return apiFetch<{ id: string; status: EnquiryStatus; requestStatus: string }>(
    `/companies/${companyId}/request-deliveries/${deliveryId}/close`,
    { method: "POST", token },
  );
}

export function listEnquiryNotes(
  companyId: string,
  deliveryId: string,
  token: string | null,
  pagination: { limit?: number; offset?: number } = {},
) {
  const params = new URLSearchParams();
  if (pagination.limit) params.set("limit", String(pagination.limit));
  if (pagination.offset) params.set("offset", String(pagination.offset));
  const query = params.toString();
  return apiFetch<Page<EnquiryNote>>(
    `/companies/${companyId}/request-deliveries/${deliveryId}/notes${query ? `?${query}` : ""}`,
    { token },
  );
}

export function addEnquiryNote(
  companyId: string,
  deliveryId: string,
  body: string,
  token: string | null,
) {
  return apiFetch<EnquiryNote>(`/companies/${companyId}/request-deliveries/${deliveryId}/notes`, {
    method: "POST",
    body: { body },
    token,
  });
}
