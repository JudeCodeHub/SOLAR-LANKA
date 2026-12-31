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
  advancePercent: string | null;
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
  advancePercent: number;
};

/** A quotation the customer has accepted. */
export type QuotationListItem = {
  quotationId: string;
  deliveryId: string;
  revisionId: string;
  revisionNumber: number;
  customerId: string;
  customerName: string | null;
  customerImage: string | null;
  district: string;
  total: string | null;
  currency: string | null;
  sentAt: string | null;
  acceptedAt: string | null;
  advancePercent: string | null;
  /** Every installation step is completed. */
  workFinished: boolean;
  /** Days since the last step was completed; null when that date is unknown. */
  daysOverdue: number | null;
  /** Total of the payments recorded so far. */
  received: string;
};

export type PaymentMethod = "cash" | "bank_transfer" | "cheque";

export type Payment = {
  id: string;
  amount: string;
  paidOn: string;
  method: PaymentMethod;
  reference: string | null;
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

export type QuotationRevisionDetail = Omit<QuotationRevisionSummary, "createdAt"> & {
  capacityKwp: string | null;
  warrantyTerms: string | null;
  exclusions: string | null;
  advancePercent: string | null;
  lines: QuotationLine[];
};

export function getQuotationRevision(
  companyId: string,
  deliveryId: string,
  quotationId: string,
  revisionId: string,
  token: string | null,
) {
  return apiFetch<QuotationRevisionDetail>(`${base(companyId, deliveryId)}/${quotationId}/revisions/${revisionId}`, {
    token,
  });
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

/** Removes a new price that was opened but not changed. */
export function discardQuotationDraft(
  companyId: string,
  deliveryId: string,
  quotationId: string,
  revisionId: string,
  token: string | null,
) {
  return apiFetch(`${base(companyId, deliveryId)}/${quotationId}/revisions/${revisionId}`, { method: "DELETE", token });
}

const payments = (companyId: string, quotationId: string) => `/companies/${companyId}/quotations/${quotationId}/payments`;

export function listPayments(companyId: string, quotationId: string, token: string | null) {
  return apiFetch<Payment[]>(payments(companyId, quotationId), { token });
}

export function recordPayment(
  companyId: string,
  quotationId: string,
  input: { amount: number; paidOn: string; method: PaymentMethod; reference: string | null },
  token: string | null,
) {
  return apiFetch<{ id: string }>(payments(companyId, quotationId), { method: "POST", body: input, token });
}

export function removePayment(companyId: string, quotationId: string, paymentId: string, token: string | null) {
  return apiFetch<void>(`${payments(companyId, quotationId)}/${paymentId}`, { method: "DELETE", token });
}

/** The charge for a finished repair. */
export type RepairCharge = {
  visitId: string;
  customerId: string;
  customerName: string;
  customerImage: string | null;
  district: string | null;
  completedAt: string;
  amount: string;
  /** Total of the payments recorded so far. */
  received: string;
};

const repairs = (companyId: string) => `/companies/${companyId}/repair-charges`;

export function listRepairCharges(companyId: string, token: string | null) {
  return apiFetch<RepairCharge[]>(repairs(companyId), { token });
}

/** No amount makes the repair free. */
export function setRepairCharge(companyId: string, visitId: string, amount: number | null, token: string | null) {
  return apiFetch<void>(`${repairs(companyId)}/${visitId}`, { method: "PATCH", body: { amount }, token });
}

export function listRepairPayments(companyId: string, visitId: string, token: string | null) {
  return apiFetch<Payment[]>(`${repairs(companyId)}/${visitId}/payments`, { token });
}

export function recordRepairPayment(companyId: string, visitId: string, body: { amount: number; paidOn: string; method: PaymentMethod; reference: string | null }, token: string | null) {
  return apiFetch<{ id: string }>(`${repairs(companyId)}/${visitId}/payments`, { method: "POST", body, token });
}

export function removeRepairPayment(companyId: string, visitId: string, paymentId: string, token: string | null) {
  return apiFetch<void>(`${repairs(companyId)}/${visitId}/payments/${paymentId}`, { method: "DELETE", token });
}
