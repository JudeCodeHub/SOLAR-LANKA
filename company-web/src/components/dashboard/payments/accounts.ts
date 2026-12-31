import type { QuotationListItem, RepairCharge } from "@/lib/api/quotations";

import { paymentSummary, type PaymentStatus } from "./payment-summary";

/** One thing a customer pays for: an installation or a repair. */
export type Bill = {
  id: string;
  date: string;
  district: string;
  total: number;
  received: number;
  due: number;
  status: PaymentStatus;
  daysOverdue: number | null;
} & ({ kind: "installation"; item: QuotationListItem; percent: number; advance: number; next: number } | { kind: "repair"; visitId: string });

export type Account = {
  customerId: string;
  name: string;
  image: string | null;
  districts: string;
  /** Oldest first, which is the order they are expected to be paid. */
  bills: Bill[];
  total: number;
  received: number;
  due: number;
  status: PaymentStatus;
  daysOverdue: number | null;
};

export const BILL_LABEL = { installation: "Installation", repair: "Service" };

const dayNumber = (value: string | number) => Date.parse(new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" })) / 86_400_000;

function installationBill(item: QuotationListItem): Bill {
  return { kind: "installation", item, id: item.quotationId, date: item.acceptedAt ?? "", district: item.district, daysOverdue: item.daysOverdue, ...paymentSummary(item) };
}

/** A repair is charged after the work, so an unpaid one is already due. */
function repairBill(charge: RepairCharge): Bill {
  const total = Math.round(Number(charge.amount) * 100);
  const received = Math.round(Number(charge.received) * 100);
  return {
    kind: "repair",
    visitId: charge.visitId,
    id: charge.visitId,
    date: charge.completedAt,
    district: charge.district ?? "",
    total: total / 100,
    received: received / 100,
    due: (total - received) / 100,
    status: received >= total ? "paid" : "due",
    daysOverdue: dayNumber(Date.now()) - dayNumber(charge.completedAt),
  };
}

const sum = (bills: Bill[], key: "total" | "received" | "due") => bills.reduce((cents, bill) => cents + Math.round(bill[key] * 100), 0) / 100;

export function accountsOf(items: QuotationListItem[], charges: RepairCharge[]): Account[] {
  const customers = new Map<string, { name: string; image: string | null; bills: Bill[] }>();
  const add = (customerId: string, name: string | null, image: string | null, bill: Bill) => {
    const found = customers.get(customerId) ?? { name: name ?? "Customer", image, bills: [] };
    found.bills.push(bill);
    customers.set(customerId, found);
  };
  for (const item of items) add(item.customerId, item.customerName, item.customerImage, installationBill(item));
  for (const charge of charges) add(charge.customerId, charge.customerName, charge.customerImage, repairBill(charge));

  return [...customers]
    .map(([customerId, { name, image, bills }]) => {
      bills.sort((a, b) => a.date.localeCompare(b.date));
      const due = sum(bills, "due");
      const overdue = bills.filter((bill) => bill.status === "due");
      const known = overdue.map((bill) => bill.daysOverdue).filter((days) => days !== null);
      const status: PaymentStatus = due <= 0 ? "paid" : overdue.length ? "due" : bills.some((bill) => bill.status !== "paid" && bill.received > 0) ? "balance" : "advance";
      return {
        customerId,
        name,
        image,
        districts: [...new Set(bills.map((bill) => bill.district).filter(Boolean))].join(", "),
        bills,
        total: sum(bills, "total"),
        received: sum(bills, "received"),
        due,
        status,
        daysOverdue: known.length ? Math.max(...known) : null,
      };
    })
    // Newest work first.
    .sort((a, b) => b.bills.at(-1)!.date.localeCompare(a.bills.at(-1)!.date));
}
