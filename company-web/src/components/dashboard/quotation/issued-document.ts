import type { QuotationRevisionDetail } from "@/lib/api/quotations";

import type { DocumentData } from "./QuotationDocument";

/** An issued revision in the shape the quotation document prints. */
export function issuedDocument(detail: QuotationRevisionDetail, companyName: string, stamp?: string): DocumentData {
  const validityDays =
    detail.sentAt && detail.validUntil
      ? Math.round((Date.parse(detail.validUntil) - Date.parse(detail.sentAt)) / 86_400_000)
      : null;
  return { ...detail, companyName, issuedAt: detail.sentAt, validityDays, stamp };
}
