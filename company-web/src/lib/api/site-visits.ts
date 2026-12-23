import { apiFetch } from "./client";
import type { Page } from "./enquiries";

export type SiteVisitStatus =
  | "requested"
  | "alternatives_offered"
  | "confirmed"
  | "cancelled"
  | "completed";

export type SiteVisitSlot = {
  id: string;
  kind: "preferred" | "proposed";
  position: number;
  startsAt: string;
  endsAt: string;
};

export type SiteVisit = {
  id: string;
  installationId: string;
  status: SiteVisitStatus;
  timezone: string;
  note: string | null;
  createdAt: string;
  confirmedStartsAt: string | null;
  confirmedEndsAt: string | null;
  technicianId: string | null;
  slots: SiteVisitSlot[];
};

export type SiteVisitListItem = SiteVisit & { district: string | null };

export type Technician = {
  userId: string;
  name: string | null;
  email: string | null;
};

export type SlotInput = { startsAt: string; endsAt: string };

export function listCompanySiteVisits(
  companyId: string,
  token: string | null,
  params?: { limit?: number; offset?: number },
) {
  const search = new URLSearchParams();
  if (params?.limit !== undefined) search.set("limit", String(params.limit));
  if (params?.offset !== undefined) search.set("offset", String(params.offset));
  const query = search.toString();
  return apiFetch<Page<SiteVisitListItem>>(
    `/companies/${companyId}/site-visits${query ? `?${query}` : ""}`,
    { token },
  );
}

export function listCompanyTechnicians(companyId: string, token: string | null) {
  return apiFetch<Technician[]>(`/companies/${companyId}/technicians`, { token });
}

function base(companyId: string, installationId: string) {
  return `/companies/${companyId}/installations/${installationId}/site-visits`;
}

export function confirmSiteVisit(
  companyId: string,
  installationId: string,
  visitId: string,
  input: { slotId: string; technicianId: string },
  token: string | null,
) {
  return apiFetch<SiteVisit>(`${base(companyId, installationId)}/${visitId}/confirm`, {
    method: "POST",
    body: input,
    token,
  });
}

export function proposeSiteVisitAlternatives(
  companyId: string,
  installationId: string,
  visitId: string,
  input: { slots: SlotInput[]; technicianId: string },
  token: string | null,
) {
  return apiFetch<SiteVisit>(`${base(companyId, installationId)}/${visitId}/propose`, {
    method: "POST",
    body: input,
    token,
  });
}

export function cancelSiteVisit(
  companyId: string,
  installationId: string,
  visitId: string,
  input: { reason: string | null },
  token: string | null,
) {
  return apiFetch<SiteVisit>(`${base(companyId, installationId)}/${visitId}/cancel`, {
    method: "POST",
    body: input,
    token,
  });
}
