import { apiFetch } from "./client";
import type { Page } from "./enquiries";

export type RevisionStatus =
  | "draft"
  | "sent"
  | "revised"
  | "accepted"
  | "declined"
  | "expired"
  | "withdrawn";

export type QuotationLine = {
  position: number;
  kind: "equipment" | "charge";
  productId: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string | null;
};

export type QuotationTerms = {
  lines: QuotationLine[];
  discountKind: "none" | "fixed" | "percent";
  discountValue: string;
  taxRatePercent: string;
  capacityKwp: string | null;
  warrantyTerms: string | null;
  exclusions: string | null;
  validityDays: number | null;
  notes: string | null;
  subtotal: string | null;
  discount: string | null;
  tax: string | null;
  total: string | null;
};

export type CurrentQuotation = {
  quotationId: string;
  revisionId: string;
  revisionNumber: number;
  status: RevisionStatus;
  terms: QuotationTerms;
};

export type QuotationRevisionSummary = {
  id: string;
  quotationId: string;
  revisionNumber: number;
  status: RevisionStatus;
  createdAt: string;
  sentAt: string | null;
  validUntil: string | null;
  subtotal: string | null;
  discount: string | null;
  tax: string | null;
  total: string | null;
};

export type DraftLineInput = {
  kind: "equipment" | "charge";
  productId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
};

export type DraftTermsInput = {
  lines: DraftLineInput[];
  discountKind: "none" | "fixed" | "percent";
  discountValue: number;
  taxRatePercent: number;
  capacityKwp: number | null;
  warrantyTerms: string | null;
  exclusions: string | null;
  validityDays: number | null;
  notes: string | null;
};

export type QuotationListItem = {
  quotationId: string;
  deliveryId: string;
  deliveryStatus: string;
  district: string;
  revisionNumber: number | null;
  status: RevisionStatus | null;
  total: string | null;
  currency: string | null;
  sentAt: string | null;
  validUntil: string | null;
  createdAt: string;
};

function base(companyId: string, deliveryId: string) {
  return `/companies/${companyId}/request-deliveries/${deliveryId}/quotations`;
}

export function listCompanyQuotations(
  companyId: string,
  token: string | null,
  params?: { limit?: number; offset?: number },
) {
  const search = new URLSearchParams();
  if (params?.limit !== undefined) search.set("limit", String(params.limit));
  if (params?.offset !== undefined) search.set("offset", String(params.offset));
  const query = search.toString();
  return apiFetch<Page<QuotationListItem>>(
    `/companies/${companyId}/quotations${query ? `?${query}` : ""}`,
    { token },
  );
}

export function getCurrentQuotation(companyId: string, deliveryId: string, token: string | null) {
  return apiFetch<CurrentQuotation>(`${base(companyId, deliveryId)}/current`, { token });
}

export function createQuotationDraft(companyId: string, deliveryId: string, token: string | null) {
  return apiFetch<{
    id: string;
    deliveryId: string;
    revisionId: string;
    revisionNumber: number;
    status: RevisionStatus;
  }>(base(companyId, deliveryId), { method: "POST", token });
}

export function editQuotationDraft(
  companyId: string,
  deliveryId: string,
  quotationId: string,
  input: DraftTermsInput,
  token: string | null,
) {
  return apiFetch<{
    quotationId: string;
    revisionId: string;
    lineCount: number;
    subtotal: string;
    discount: string;
    tax: string;
    total: string;
    status: RevisionStatus;
  }>(`${base(companyId, deliveryId)}/${quotationId}/draft`, {
    method: "PUT",
    body: input,
    token,
  });
}

export function sendQuotation(
  companyId: string,
  deliveryId: string,
  quotationId: string,
  token: string | null,
) {
  return apiFetch(`${base(companyId, deliveryId)}/${quotationId}/send`, {
    method: "POST",
    token,
  });
}

export function listQuotationRevisions(
  companyId: string,
  deliveryId: string,
  quotationId: string,
  token: string | null,
) {
  return apiFetch<Page<QuotationRevisionSummary>>(
    `${base(companyId, deliveryId)}/${quotationId}/revisions`,
    { token },
  );
}

export function startQuotationRevision(
  companyId: string,
  deliveryId: string,
  quotationId: string,
  token: string | null,
) {
  return apiFetch(`${base(companyId, deliveryId)}/${quotationId}/revisions`, {
    method: "POST",
    token,
  });
}

export function withdrawQuotationRevision(
  companyId: string,
  deliveryId: string,
  quotationId: string,
  revisionId: string,
  token: string | null,
) {
  return apiFetch(`${base(companyId, deliveryId)}/${quotationId}/revisions/${revisionId}/withdraw`, {
    method: "POST",
    token,
  });
}
