import { apiFetch } from "./client";
import type { MilestoneKind } from "./installations";
import type { Attention, VisitPurpose } from "./site-visits";

export type Overview = {
  /** Today's date in Sri Lanka, as YYYY-MM-DD. */
  date: string;
  hasEnquiries: boolean;
  attention: {
    enquiries: { id: string; customerName: string | null; district: string | null; receivedAt: string }[];
    reviews: { installationId: string; customerName: string | null }[];
    delayed: { installationId: string; customerName: string | null; reason: string | null }[];
    messages: { personId: string; name: string; lastMessage: string | null; lastAt: string | null }[];
    visits: { visitId: string; customerName: string | null; startsAt: string | null; problem: Attention }[];
    payments: { customerId: string; customerName: string | null; amount: number; daysOverdue: number | null }[];
  };
  /** The next booked visits, earliest first. */
  upcoming: {
    visitId: string;
    date: string;
    customerName: string | null;
    district: string | null;
    purpose: VisitPurpose;
    includesInstallation: boolean;
    startsAt: string;
    technicianName: string | null;
  }[];
  money: { toCollect: number; received: { month: string; amount: number }[] };
  jobs: { survey: number; installation: number; handover: number; completed: number };
  inProgress: {
    installationId: string;
    customerName: string | null;
    district: string | null;
    capacityKwp: string | null;
    currentKind: MilestoneKind;
    completed: number;
    total: number;
    delayed: boolean;
  }[];
  awaitingReply: { deliveryId: string; customerName: string | null; total: number; daysLeft: number }[];
  pipeline: { enquiries: number; quoted: number; quotedValue: number; accepted: number; acceptedValue: number };
  districts: { name: string; enquiries: number; accepted: number }[];
  activity: {
    kind: "enquiry" | "quotation" | "accepted" | "payment" | "step";
    at: string;
    customerName: string | null;
    amount: number | null;
    step: MilestoneKind | null;
    /** Path under /dashboard. */
    href: string;
  }[];
};

export function readOverview(companyId: string, token: string | null) {
  return apiFetch<Overview>(`/companies/${companyId}/overview`, { token });
}
