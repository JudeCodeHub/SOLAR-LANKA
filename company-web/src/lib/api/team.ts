import { apiFetch } from "./client";
import type { VisitPurpose } from "./site-visits";

export type TeamVisit = {
  id: string;
  startsAt: string;
  endsAt: string;
  purpose: VisitPurpose;
  includesInstallation: boolean;
  customerName: string;
  district: string | null;
  lead: boolean;
};

export type TeamLeave = { id: string; technicianId: string; startsOn: string; endsOn: string };

export type Technician = {
  userId: string;
  name: string;
  mobile: string | null;
  joinedAt: string;
  visits: TeamVisit[];
  leave: TeamLeave[];
};

export type Invitation = {
  id: string;
  name: string | null;
  mobile: string | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
};

export type Team = { technicians: Technician[]; invited: Invitation[] };

/** The code is only ever returned here; the server keeps a hash of it. */
export type NewInvite = { id: string; code: string; expiresAt: string };

export function getTeam(companyId: string, token: string | null) {
  return apiFetch<Team>(`/companies/${companyId}/team`, { token });
}

export function createTeamInvite(companyId: string, body: { name: string; mobile: string }, token: string | null) {
  return apiFetch<NewInvite>(`/companies/${companyId}/invites`, { method: "POST", body, token });
}

export function revokeTeamInvite(companyId: string, inviteId: string, token: string | null) {
  return apiFetch<void>(`/companies/${companyId}/invites/${inviteId}`, { method: "DELETE", token });
}

export function removeTechnician(companyId: string, userId: string, token: string | null) {
  return apiFetch<void>(`/companies/${companyId}/members/${userId}`, { method: "DELETE", token });
}
