import { apiFetch } from "./client";

export type SiteVisitStatus = "confirmed" | "cancelled" | "completed";
export type VisitPurpose = "survey" | "delivery" | "installation" | "inspection" | "commissioning" | "handover" | "repair";
export type VisitOutcome = "completed" | "customer_unavailable" | "follow_up_needed";

export type Attention = "on_leave" | "outcome_due";

export type Leave = { id: string; technicianId: string; startsOn: string; endsOn: string };

export type SiteVisit = {
  id: string;
  installationId: string;
  status: SiteVisitStatus;
  purpose: VisitPurpose;
  /** A delivery visit that also carries the installation work. */
  includesInstallation: boolean;
  outcome: VisitOutcome | null;
  /** What a finished repair is charged; nothing when it is free. */
  charge: string | null;
  timezone: string;
  note: string | null;
  createdAt: string;
  confirmedStartsAt: string | null;
  confirmedEndsAt: string | null;
  completedAt: string | null;
  completionSummary: string | null;
  technicianId: string | null;
  helperIds: string[];
  attention: Attention[];
};

/** A visit as the calendar shows it, with whose job it is. */
export type CalendarVisit = SiteVisit & { customerName: string | null; district: string | null; capacityKwp: string | null };

export type VisitWork = {
  history: { action: string; reason: string | null; createdAt: string }[];
};

export type Technician = { userId: string; name: string | null; email: string | null };

export type SlotInput = { startsAt: string; endsAt: string };
export type Attendees = { technicianId: string; helperIds: string[]; includesInstallation: boolean };

export function listCompanyTechnicians(companyId: string, token: string | null) {
  return apiFetch<Technician[]>(`/companies/${companyId}/technicians`, { token });
}

export function getCalendar(companyId: string, from: string, to: string, token: string | null) {
  return apiFetch<CalendarVisit[]>(`/companies/${companyId}/site-visits/calendar?${new URLSearchParams({ from, to })}`, { token });
}

export function getBusyTechnicians(companyId: string, slot: SlotInput, excludeVisitId: string | undefined, token: string | null) {
  const query = new URLSearchParams(slot);
  if (excludeVisitId) query.set("excludeVisitId", excludeVisitId);
  return apiFetch<{ busy: string[]; onLeave: string[] }>(`/companies/${companyId}/site-visits/availability?${query}`, { token });
}

function base(companyId: string, installationId: string) {
  return `/companies/${companyId}/installations/${installationId}/site-visits`;
}

export function listInstallationVisits(companyId: string, installationId: string, token: string | null) {
  return apiFetch<SiteVisit[]>(base(companyId, installationId), { token });
}

export function bookVisit(
  companyId: string,
  installationId: string,
  body: SlotInput & Attendees & { note: string | null },
  token: string | null,
) {
  return apiFetch<SiteVisit>(base(companyId, installationId), { method: "POST", body, token });
}

/** One visit's address under its installation. */
export function visitActions(companyId: string, visit: { installationId: string; id: string }, token: () => string | null) {
  const path = `${base(companyId, visit.installationId)}/${visit.id}`;
  const post = (action: string, body: unknown) => apiFetch(`${path}/${action}`, { method: "POST", body, token: token() });
  return {
    move: (body: SlotInput & Attendees) => post("move", body),
    cancel: () => post("cancel", {}),
    complete: (body: { outcome: VisitOutcome; summary: string; charge: number | null }) => post("complete", body),
    work: () => apiFetch<VisitWork>(`${path}/work`, { token: token() }),
  };
}

const leave = (companyId: string) => `/companies/${companyId}/technician-leave`;

export function listLeave(companyId: string, token: string | null) {
  return apiFetch<Leave[]>(leave(companyId), { token });
}

export function addLeave(companyId: string, body: Omit<Leave, "id">, token: string | null) {
  return apiFetch<{ id: string }>(leave(companyId), { method: "POST", body, token });
}

export function removeLeave(companyId: string, id: string, token: string | null) {
  return apiFetch<void>(`${leave(companyId)}/${id}`, { method: "DELETE", token });
}
