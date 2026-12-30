import { apiBlob, apiFetch, apiUpload } from "./client";
import type { Page } from "./enquiries";

export type MilestoneKind =
  | "site_survey"
  | "system_design"
  | "permits_and_approvals"
  | "equipment_delivery"
  | "installation_work"
  | "inspection_and_testing"
  | "commissioning"
  | "customer_handover";

export type MilestoneStatus = "pending" | "in_progress" | "completed";

export const MILESTONE_LABELS: Record<MilestoneKind, string> = {
  site_survey: "Site survey",
  system_design: "System design",
  permits_and_approvals: "Permits & approvals",
  equipment_delivery: "Equipment delivery",
  installation_work: "Installation work",
  inspection_and_testing: "Inspection & testing",
  commissioning: "Commissioning",
  customer_handover: "Customer handover",
};

export const MILESTONE_REQUIRED_EVIDENCE: Record<MilestoneKind, { kind: string; label: string }> = {
  site_survey: { kind: "site_survey_record", label: "Site survey record" },
  system_design: { kind: "approved_system_design", label: "Approved system design" },
  permits_and_approvals: { kind: "approval_record", label: "Approval record" },
  equipment_delivery: { kind: "delivery_record", label: "Delivery record" },
  installation_work: { kind: "installation_photos", label: "Installation photos" },
  inspection_and_testing: { kind: "inspection_test_record", label: "Inspection/test record" },
  commissioning: { kind: "commissioning_record", label: "Commissioning record" },
  customer_handover: { kind: "handover_acknowledgement", label: "Handover acknowledgement" },
};

export type JobStatus = "not_started" | "in_progress" | "delayed" | "completed";

/** Whose installation it is, where, and how large. */
export type Job = {
  customerName: string | null;
  district: string | null;
  capacityKwp: string | null;
};

export type InstallationListItem = Job & {
  id: string;
  acceptedRevisionId: string;
  createdAt: string;
  status: JobStatus;
  currentKind: MilestoneKind | null;
  completedMilestones: number;
  totalMilestones: number;
  awaitingReview: boolean;
  delay: { reason: string | null; delayUntil: string | null; nextAction: string | null } | null;
};

export type Milestone = {
  id: string;
  position: number;
  kind: MilestoneKind;
  status: MilestoneStatus;
  evidence: Array<{ kind: string; assetId: string }>;
};

export type MilestoneEvent = {
  id: string;
  milestoneId: string;
  actorId: string;
  fromStatus: MilestoneStatus;
  toStatus: MilestoneStatus;
  reason: string | null;
  delayUntil: string | null;
  nextAction: string | null;
  createdAt: string;
};

/** Proof a technician has sent for a step. */
export type Submission = {
  id: string;
  milestoneId: string;
  status: "waiting" | "approved" | "returned";
  note: string | null;
  assetIds: string[];
  returnReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  submittedByName: string | null;
};

export type InstallationDetail = Job & {
  id: string;
  acceptedRevisionId: string;
  createdAt: string;
  milestones: Milestone[];
  history: MilestoneEvent[];
  submissions: Submission[];
};

function base(companyId: string) {
  return `/companies/${companyId}/installations`;
}

export function listInstallations(
  companyId: string,
  token: string | null,
  params?: { limit?: number; offset?: number },
) {
  const search = new URLSearchParams();
  if (params?.limit) search.set("limit", String(params.limit));
  if (params?.offset) search.set("offset", String(params.offset));
  const query = search.toString();
  return apiFetch<Page<InstallationListItem>>(`${base(companyId)}${query ? `?${query}` : ""}`, { token });
}

export function getInstallation(companyId: string, installationId: string, token: string | null) {
  return apiFetch<InstallationDetail>(`${base(companyId)}/${installationId}`, { token });
}

export function transitionMilestone(
  companyId: string,
  installationId: string,
  milestoneId: string,
  body: {
    status: MilestoneStatus;
    evidence: Array<{ kind: string; assetId: string }>;
    reason: string | null;
    delayUntil: string | null;
    nextAction: string | null;
  },
  token: string | null,
) {
  return apiFetch<{ id: string; position: number; kind: MilestoneKind; status: MilestoneStatus }>(
    `${base(companyId)}/${installationId}/milestones/${milestoneId}`,
    { method: "PUT", body, token },
  );
}

export function recordMilestoneUpdate(
  companyId: string,
  installationId: string,
  milestoneId: string,
  body: { reason: string; delayUntil: string | null; nextAction: string | null },
  token: string | null,
) {
  return apiFetch(`${base(companyId)}/${installationId}/milestones/${milestoneId}/updates`, {
    method: "POST",
    body,
    token,
  });
}

export function uploadEvidence(
  companyId: string,
  installationId: string,
  file: File,
  token: string | null,
) {
  return apiUpload<{ id: string }>(`${base(companyId)}/${installationId}/evidence`, { file, token });
}

export function downloadEvidence(companyId: string, installationId: string, assetId: string, token: string | null) {
  return apiBlob(`${base(companyId)}/${installationId}/evidence/${assetId}`, token);
}

export type Technician = { userId: string; name: string | null; email: string | null };

export function listTechnicians(companyId: string, token: string | null) {
  return apiFetch<Technician[]>(`/companies/${companyId}/technicians`, { token });
}

export function listAssignments(companyId: string, installationId: string, token: string | null) {
  return apiFetch<{ id: string; technicianId: string; isSupervisor: boolean }[]>(`${base(companyId)}/${installationId}/assignments`, { token });
}

export function assignTechnician(companyId: string, installationId: string, userId: string, token: string | null) {
  return apiFetch(`${base(companyId)}/${installationId}/assignments`, { method: "POST", token, body: { userId } });
}

export function unassignTechnician(companyId: string, installationId: string, technicianId: string, token: string | null) {
  return apiFetch<void>(`${base(companyId)}/${installationId}/assignments/${technicianId}`, { method: "DELETE", token });
}

export function approveSubmission(companyId: string, installationId: string, submissionId: string, token: string | null) {
  return apiFetch(`${base(companyId)}/${installationId}/submissions/${submissionId}/approve`, { method: "POST", token });
}

export function returnSubmission(companyId: string, installationId: string, submissionId: string, reason: string, token: string | null) {
  return apiFetch(`${base(companyId)}/${installationId}/submissions/${submissionId}/return`, { method: "POST", token, body: { reason } });
}

export function makeSupervisor(companyId: string, installationId: string, technicianId: string, token: string | null) {
  return apiFetch<void>(`${base(companyId)}/${installationId}/assignments/${technicianId}/supervisor`, { method: "PUT", token });
}
