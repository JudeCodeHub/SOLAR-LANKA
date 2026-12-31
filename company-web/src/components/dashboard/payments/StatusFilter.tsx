import { Circle, CircleAlert, CircleCheck, CircleDashed, Layers, ListFilter } from "lucide-react";

import { FilterDropdown } from "@/components/dashboard/FilterDropdown";

import { STATUS_LABEL, type PaymentStatus } from "./payment-summary";

/** "outstanding" is every account that still owes something. */
export type StatusFilterValue = PaymentStatus | "outstanding" | "all";

const OPTIONS = [
  { value: "outstanding", label: "Outstanding", Icon: ListFilter },
  { value: "advance", label: STATUS_LABEL.advance, Icon: Circle },
  { value: "balance", label: STATUS_LABEL.balance, Icon: CircleDashed },
  { value: "due", label: STATUS_LABEL.due, Icon: CircleAlert },
  { value: "paid", label: STATUS_LABEL.paid, Icon: CircleCheck },
  { value: "all", label: "All", Icon: Layers },
] as const;

export function StatusFilter({ value, onChange }: { value: StatusFilterValue; onChange: (value: StatusFilterValue) => void }) {
  return <FilterDropdown<StatusFilterValue> heading="Payment status" options={OPTIONS} value={value} onChange={onChange} />;
}
