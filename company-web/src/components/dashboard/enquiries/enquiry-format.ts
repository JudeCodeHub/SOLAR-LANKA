import type { EnquiryListItem } from "@/lib/api/enquiries";

// Rough planning figure for Sri Lanka: about 4 kWh a day for each kWp installed.
const MONTHLY_KWH_PER_KWP = 120;

export function suggestedSizeKwp(monthlyKwh: number | null) {
  if (!monthlyKwh) return null;
  return Math.max(1, Math.round((monthlyKwh / MONTHLY_KWH_PER_KWP) * 2) / 2);
}

export function isWaiting(item: EnquiryListItem) {
  return !item.accepted && (item.status === "submitted" || item.status === "viewed");
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function waitingFor(iso: string, now: number) {
  const hours = Math.floor((now - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return { text: "under 1 hour", late: false };
  const days = Math.floor(hours / 24);
  const amount = days >= 1 ? days : hours;
  const unit = days >= 1 ? "day" : "hour";
  return { text: `${amount} ${unit}${amount === 1 ? "" : "s"}`, late: days >= 1 };
}
