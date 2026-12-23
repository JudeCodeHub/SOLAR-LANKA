import { apiFetch } from "./client";

export type MembershipRole = "company_admin" | "sales" | "technician";
export type MembershipStatus = "active" | "suspended";
export type InviteStatus = "active" | "used" | "revoked" | "expired";

export type Member = {
  userId: string;
  role: MembershipRole;
  status: MembershipStatus;
  createdAt: string;
  name: string | null;
  email: string | null;
};

export type Invite = {
  id: string;
  codeHint: string;
  status: InviteStatus;
  expiresAt: string;
  createdAt: string;
};

export type NewInvite = {
  id: string;
  code: string;
  expiresAt: string;
};

export function listTeamMembers(companyId: string, token: string | null) {
  return apiFetch<Member[]>(`/companies/${companyId}/members`, { token });
}

export function listTeamInvites(companyId: string, token: string | null) {
  return apiFetch<Invite[]>(`/companies/${companyId}/invites`, { token });
}

export function createTeamInvite(companyId: string, token: string | null) {
  return apiFetch<NewInvite>(`/companies/${companyId}/invites`, {
    method: "POST",
    token,
  });
}

export function revokeTeamInvite(companyId: string, inviteId: string, token: string | null) {
  return apiFetch<void>(`/companies/${companyId}/invites/${inviteId}`, {
    method: "DELETE",
    token,
  });
}
