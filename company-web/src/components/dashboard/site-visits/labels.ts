import { ClipboardCheck, Hammer, Search, Wrench, type LucideIcon } from "lucide-react";

import type { MilestoneKind } from "@/lib/api/installations";
import type { VisitOutcome, VisitPurpose } from "@/lib/api/site-visits";

/** The installation step each kind of visit belongs to. */
export const PURPOSE_STEP: Record<VisitPurpose, MilestoneKind> = {
  survey: "site_survey",
  installation: "installation_work",
  inspection: "inspection_and_testing",
  repair: "customer_handover",
};

export const PURPOSES: Record<VisitPurpose, { label: string; Icon: LucideIcon; block: string }> = {
  survey: { label: "Survey", Icon: Search, block: "border-sky-300 bg-sky-50 text-sky-900" },
  installation: { label: "Installation", Icon: Hammer, block: "border-orange-300 bg-orange-50 text-orange-900" },
  inspection: { label: "Inspection", Icon: ClipboardCheck, block: "border-green-300 bg-green-50 text-green-900" },
  repair: { label: "Repair", Icon: Wrench, block: "border-red-300 bg-red-50 text-red-900" },
};

export const OUTCOMES: Record<VisitOutcome, string> = {
  completed: "Completed",
  customer_unavailable: "Customer unavailable",
  follow_up_needed: "Follow-up needed",
};

export const ACTIONS: Record<string, string> = {
  requested: "Visit requested",
  booked: "Visit booked",
  confirmed: "Visit confirmed",
  proposed_alternatives: "Other times proposed",
  accepted_alternative: "Proposed time accepted",
  rescheduled_by_customer: "New times requested by customer",
  moved: "Visit moved",
  cancelled: "Visit cancelled",
  completed: "Visit closed",
};

export const field =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100";
export const primary = "rounded-md px-4 py-1.5 text-sm font-semibold text-white shadow-sm disabled:opacity-40";
export const secondary = "rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40";
export const brand = { backgroundColor: "var(--brand-orange)" };
