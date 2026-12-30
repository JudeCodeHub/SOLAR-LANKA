import { apiBlob, apiFetch } from "./client";

export type SupportStatus = "open" | "in_progress" | "resolved" | "closed";

export type SupportCase = {
  id: string;
  installationId: string;
  equipment: { id: string; kind: string; brand: string; model: string } | null;
  symptom: string;
  observedCode: string | null;
  unsafeNow: boolean;
  status: SupportStatus;
  createdAt: string;
  attachments: { assetId: string; createdAt: string }[];
};

export type SupportUpdate = {
  id: string;
  kind: "message" | "status" | "assigned" | "unassigned";
  fromStatus: SupportStatus | null;
  toStatus: SupportStatus | null;
  body: string | null;
  shared: boolean;
  createdAt: string;
  actorRole: "customer" | "staff" | "technician" | null;
  subjectId: string | null;
};

const base = (companyId: string) => `/companies/${companyId}/support-cases`;

export function listSupportCases(companyId: string, token: string | null) {
  return apiFetch<SupportCase[]>(base(companyId), { token });
}

export function listSupportUpdates(companyId: string, caseId: string, token: string | null) {
  return apiFetch<SupportUpdate[]>(`${base(companyId)}/${caseId}/updates`, { token });
}

export function listSupportAssignments(companyId: string, caseId: string, token: string | null) {
  return apiFetch<string[]>(`${base(companyId)}/${caseId}/assignments`, { token });
}

export function postSupportMessage(
  companyId: string,
  caseId: string,
  input: { body: string; shared: boolean },
  token: string | null,
) {
  return apiFetch<SupportUpdate>(`${base(companyId)}/${caseId}/updates`, {
    method: "POST",
    body: input,
    token,
  });
}

export function changeSupportStatus(
  companyId: string,
  caseId: string,
  input: { to: SupportStatus; body: string | null },
  token: string | null,
) {
  return apiFetch<SupportCase>(`${base(companyId)}/${caseId}/status`, {
    method: "POST",
    body: input,
    token,
  });
}

export function assignSupportTechnician(
  companyId: string,
  caseId: string,
  userId: string,
  token: string | null,
) {
  return apiFetch<SupportUpdate>(`${base(companyId)}/${caseId}/assignments`, {
    method: "POST",
    body: { userId },
    token,
  });
}

export function unassignSupportTechnician(
  companyId: string,
  caseId: string,
  technicianId: string,
  token: string | null,
) {
  return apiFetch<SupportUpdate>(`${base(companyId)}/${caseId}/assignments/${technicianId}`, {
    method: "DELETE",
    token,
  });
}

export function getSupportPhoto(companyId: string, caseId: string, assetId: string, token: string | null) {
  return apiBlob(`${base(companyId)}/${caseId}/attachments/${assetId}`, token);
}
