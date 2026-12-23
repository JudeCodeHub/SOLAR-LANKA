import { apiFetch, apiUpload } from "./client";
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

/** Mirrors the backend's REQUIRED_EVIDENCE map (installation-milestones.ts) — display only. */
export const MILESTONE_SEQUENCE: MilestoneKind[] = [
  "site_survey",
  "system_design",
  "permits_and_approvals",
  "equipment_delivery",
  "installation_work",
  "inspection_and_testing",
  "commissioning",
  "customer_handover",
];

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

export type InstallationListItem = {
  id: string;
  acceptedRevisionId: string;
  createdAt: string;
  completedMilestones: number;
  totalMilestones: number;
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

export type InstallationDetail = {
  id: string;
  acceptedRevisionId: string;
  createdAt: string;
  milestones: Milestone[];
  history: MilestoneEvent[];
};

export type InstallationNote = {
  id: string;
  installationId: string;
  actorId: string;
  body: string;
  createdAt: string;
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

export function listInstallationNotes(companyId: string, installationId: string, token: string | null) {
  return apiFetch<InstallationNote[]>(`${base(companyId)}/${installationId}/internal-notes`, { token });
}

export function addInstallationNote(
  companyId: string,
  installationId: string,
  body: string,
  token: string | null,
) {
  return apiFetch<InstallationNote>(`${base(companyId)}/${installationId}/internal-notes`, {
    method: "POST",
    body: { body },
    token,
  });
}
