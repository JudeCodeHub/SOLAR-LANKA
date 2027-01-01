import { waitingFor } from "@/components/dashboard/enquiries/enquiry-format";
import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";
import { ATTENTION } from "@/components/dashboard/site-visits/labels";
import type { Company } from "@/lib/api/companies";
import type { Overview } from "@/lib/api/overview";

import { nameOf } from "./shared";

export type Task = {
  key: string;
  href: string;
  title: string;
  name: string;
  detail: string;
  /** What the button says when this is the first thing to do. */
  action: string;
  urgency: "urgent" | "soon" | "new";
};

export const isProfileComplete = (company: Company) =>
  Boolean(company.logo && company.description && company.contactEmail && company.contactPhone && company.website && company.officeAddress);

/** Everything waiting on the office, most pressing first. */
export function tasksOf({ attention }: Overview, company: Company, now: number): Task[] {
  return [
    ...attention.visits.map((item): Task => ({
      key: `visit-${item.visitId}`,
      href: "/dashboard/site-visits",
      title: ATTENTION[item.problem],
      name: nameOf(item.customerName),
      detail: "Site visit",
      action: "Open site visits",
      urgency: "urgent",
    })),
    ...attention.delayed.map((item): Task => ({
      key: `delay-${item.installationId}`,
      href: `/dashboard/installations/${item.installationId}`,
      title: "Installation delayed",
      name: nameOf(item.customerName),
      detail: item.reason ?? "",
      action: "Open installation",
      urgency: "urgent",
    })),
    ...attention.payments.map((item): Task => ({
      key: `payment-${item.customerId}`,
      href: "/dashboard/payments",
      title: item.daysOverdue ? `Payment overdue by ${item.daysOverdue} ${item.daysOverdue === 1 ? "day" : "days"}` : "Payment due",
      name: nameOf(item.customerName),
      detail: `LKR ${formatLkr(item.amount)}`,
      action: "View payment",
      urgency: "urgent",
    })),
    ...attention.reviews.map((item): Task => ({
      key: `review-${item.installationId}`,
      href: `/dashboard/installations/${item.installationId}`,
      title: "Photographs awaiting review",
      name: nameOf(item.customerName),
      detail: "Installation",
      action: "Review photographs",
      urgency: "soon",
    })),
    ...attention.messages.map((item): Task => ({
      key: `message-${item.personId}`,
      href: `/dashboard/messages?person=${item.personId}`,
      title: "Unread message",
      name: item.name,
      detail: item.lastMessage ?? "",
      action: "Reply",
      urgency: "soon",
    })),
    ...attention.enquiries.map((item): Task => ({
      key: `enquiry-${item.id}`,
      href: `/dashboard/requests/${item.id}`,
      title: "New enquiry",
      name: nameOf(item.customerName),
      detail: [item.district, `Waiting ${waitingFor(item.receivedAt, now).text}`].filter(Boolean).join(" · "),
      action: "Open enquiry",
      urgency: "new",
    })),
    ...(isProfileComplete(company)
      ? []
      : [{ key: "profile", href: "/dashboard/settings", title: "Profile incomplete", name: "Public listing", detail: "", action: "Edit profile", urgency: "new" } satisfies Task]),
  ];
}
