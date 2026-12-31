import { apiFetch } from "./client";

export type SiteVisitStatus = "requested" | "alternatives_offered" | "confirmed" | "cancelled" | "completed";
export type VisitPurpose = "survey" | "installation" | "inspection" | "repair";
export type VisitOutcome = "completed" | "customer_unavailable" | "follow_up_needed";

export type SiteVisitSlot = { id: string; kind: "preferred" | "proposed"; position: number; startsAt: string; endsAt: string };

export type SiteVisit = {
  id: string;
  installationId: string;
  status: SiteVisitStatus;
  purpose: VisitPurpose;
  outcome: VisitOutcome | null;
  timezone: string;
  note: string | null;
  createdAt: string;
  confirmedStartsAt: string | null;
  confirmedEndsAt: string | null;
  completedAt: string | null;
  completionSummary: string | null;
  technicianId: string | null;
  helperIds: string[];
  slots: SiteVisitSlot[];
};

/** A visit as the calendar shows it, with whose job it is. */
export type CalendarVisit = SiteVisit & { customerName: string | null; district: string | null; capacityKwp: string | null };

export type VisitWork = {
  history: { action: string; reason: string | null; createdAt: string }[];
};

export type Technician = { userId: string; name: string | null; email: string | null };

export type SlotInput = { startsAt: string; endsAt: string };
export type Attendees = { technicianId: string; helperIds: string[] };

export function listCompanyTechnicians(companyId: string, token: string | null) {
  return apiFetch<Technician[]>(`/companies/${companyId}/technicians`, { token });
}

export function getCalendar(companyId: string, from: string, to: string, token: string | null) {
  return apiFetch<CalendarVisit[]>(`/companies/${companyId}/site-visits/calendar?${new URLSearchParams({ from, to })}`, { token });
}

export function getBusyTechnicians(companyId: string, slot: SlotInput, excludeVisitId: string | undefined, token: string | null) {
  const query = new URLSearchParams(slot);
  if (excludeVisitId) query.set("excludeVisitId", excludeVisitId);
  return apiFetch<{ busy: string[] }>(`/companies/${companyId}/site-visits/availability?${query}`, { token });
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
  body: SlotInput & Attendees & { purpose: VisitPurpose; note: string | null },
  token: string | null,
) {
  return apiFetch<SiteVisit>(base(companyId, installationId), { method: "POST", body, token });
}

/** One visit's address under its installation. */
export function visitActions(companyId: string, visit: { installationId: string; id: string }, token: () => string | null) {
  const path = `${base(companyId, visit.installationId)}/${visit.id}`;
  const post = (action: string, body: unknown) => apiFetch(`${path}/${action}`, { method: "POST", body, token: token() });
  return {
    confirm: (body: Attendees & { slotId: string; purpose: VisitPurpose }) => post("confirm", body),
    propose: (body: { slots: SlotInput[]; technicianId: string }) => post("propose", body),
    move: (body: SlotInput & Attendees & { reason: string }) => post("move", body),
    cancel: (reason: string) => post("cancel", { reason }),
    complete: (body: { outcome: VisitOutcome; summary: string }) => post("complete", body),
    work: () => apiFetch<VisitWork>(`${path}/work`, { token: token() }),
  };
}
