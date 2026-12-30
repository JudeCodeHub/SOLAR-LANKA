import type { QuotationListItem } from "@/lib/api/quotations";

export type PaymentStatus = "advance" | "balance" | "due" | "paid";

export const STATUS_LABEL: Record<PaymentStatus, string> = {
  advance: "Unpaid",
  balance: "Part paid",
  due: "Payment due",
  paid: "Paid in full",
};

/** Quotations issued before the advance was recorded on them ask for half. */
const DEFAULT_ADVANCE_PERCENT = 50;

/** Worked out in cents, so that repeated part payments leave no rounding remainder. */
export function paymentSummary(item: Pick<QuotationListItem, "total" | "received" | "advancePercent" | "workFinished">) {
  const total = Math.round(Number(item.total ?? 0) * 100);
  const received = Math.round(Number(item.received) * 100);
  const percent = item.advancePercent === null ? DEFAULT_ADVANCE_PERCENT : Number(item.advancePercent);
  const advance = Math.round((total * percent) / 100);
  const status: PaymentStatus = received >= total ? "paid" : item.workFinished ? "due" : received === 0 ? "advance" : "balance";
  return {
    status,
    percent,
    total: total / 100,
    received: received / 100,
    advance: advance / 100,
    due: (total - received) / 100,
    /** What the customer is expected to pay next. */
    next: (received < advance && !item.workFinished ? advance - received : total - received) / 100,
  };
}
