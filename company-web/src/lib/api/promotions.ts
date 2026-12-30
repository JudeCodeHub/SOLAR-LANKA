import { apiFetch } from "./client";
import type { Page } from "./enquiries";

export type PromotionStatus = "live" | "scheduled" | "ended" | "archived";

export type Promotion = {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  startsAt: string | null;
  endsAt: string | null;
  isArchived: boolean;
  createdAt: string;
  status: PromotionStatus;
};

export type PromotionCreateInput = {
  title: string;
  description: string | null;
  imageUrl: string;
  /** Left empty, the offer starts immediately. */
  startsAt: string | null;
  endsAt: string;
};

export type PromotionUpdateInput = Partial<Omit<PromotionCreateInput, "startsAt"> & { startsAt: string }>;

function base(companyId: string) {
  return `/companies/${companyId}/promotions`;
}

export function listPromotions(
  companyId: string,
  token: string | null,
  params?: { limit?: number; offset?: number },
) {
  const search = new URLSearchParams();
  if (params?.limit) search.set("limit", String(params.limit));
  if (params?.offset) search.set("offset", String(params.offset));
  const query = search.toString();
  return apiFetch<Page<Promotion>>(`${base(companyId)}${query ? `?${query}` : ""}`, { token });
}

export function createPromotion(
  companyId: string,
  input: PromotionCreateInput,
  token: string | null,
) {
  return apiFetch<Promotion>(base(companyId), { method: "POST", body: input, token });
}

export function updatePromotion(
  companyId: string,
  promotionId: string,
  input: PromotionUpdateInput,
  token: string | null,
) {
  return apiFetch<Promotion>(`${base(companyId)}/${promotionId}`, {
    method: "PATCH",
    body: input,
    token,
  });
}

export function archivePromotion(companyId: string, promotionId: string, token: string | null) {
  return apiFetch<Promotion>(`${base(companyId)}/${promotionId}/archive`, {
    method: "POST",
    token,
  });
}
