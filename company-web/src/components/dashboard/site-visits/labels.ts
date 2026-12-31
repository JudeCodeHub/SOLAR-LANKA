import { BadgeCheck, ClipboardCheck, Hammer, KeyRound, Search, Truck, Wrench, type LucideIcon } from "lucide-react";

import type { MilestoneKind } from "@/lib/api/installations";
import type { Attention, VisitOutcome, VisitPurpose } from "@/lib/api/site-visits";

export const PURPOSES: Record<VisitPurpose, { label: string; Icon: LucideIcon; block: string }> = {
  survey: { label: "Survey", Icon: Search, block: "border-sky-300 bg-sky-50 text-sky-900" },
  delivery: { label: "Delivery", Icon: Truck, block: "border-amber-300 bg-amber-50 text-amber-900" },
  installation: { label: "Installation", Icon: Hammer, block: "border-orange-300 bg-orange-50 text-orange-900" },
  inspection: { label: "Inspection", Icon: ClipboardCheck, block: "border-green-300 bg-green-50 text-green-900" },
  commissioning: { label: "Commissioning", Icon: BadgeCheck, block: "border-teal-300 bg-teal-50 text-teal-900" },
  handover: { label: "Handover", Icon: KeyRound, block: "border-violet-300 bg-violet-50 text-violet-900" },
  repair: { label: "Service", Icon: Wrench, block: "border-red-300 bg-red-50 text-red-900" },
};

/** The kind of visit each installation step takes; design and permits take none. */
export const STEP_PURPOSE: Partial<Record<MilestoneKind, VisitPurpose>> = {
  site_survey: "survey",
  equipment_delivery: "delivery",
  installation_work: "installation",
  inspection_and_testing: "inspection",
  commissioning: "commissioning",
  customer_handover: "handover",
};

export const visitLabel = (visit: { purpose: VisitPurpose; includesInstallation: boolean }) =>
  visit.includesInstallation ? "Delivery and installation" : PURPOSES[visit.purpose].label;

/** A delivery visit may also carry the installation work. */
export const servesStep = (visit: { purpose: VisitPurpose; includesInstallation: boolean }, kind: MilestoneKind) =>
  visit.purpose === STEP_PURPOSE[kind] || (visit.includesInstallation && kind === "installation_work");

export const OUTCOMES: Record<VisitOutcome, string> = {
  completed: "Completed",
  customer_unavailable: "Customer unavailable",
  follow_up_needed: "Follow-up needed",
};

export const ACTIONS: Record<string, string> = {
  booked: "Visit booked",
  confirmed: "Visit confirmed",
  moved: "Visit changed",
  cancelled: "Visit cancelled",
  completed: "Visit completed",
};

export const field =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100";
export const primary = "rounded-md px-4 py-1.5 text-sm font-semibold text-white shadow-sm disabled:opacity-40";
export const secondary = "rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40";
export const brand = { backgroundColor: "var(--brand-orange)" };

export const ATTENTION: Record<Attention, string> = {
  on_leave: "Technician on leave",
  removed: "Technician removed",
  outcome_due: "Outcome due",
};
