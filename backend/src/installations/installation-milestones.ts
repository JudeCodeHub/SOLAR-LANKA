/** Ported from the FastAPI backend's `app/core/installation_milestones.py`. */
export enum InstallationMilestone {
  SITE_SURVEY = 'site_survey',
  SYSTEM_DESIGN = 'system_design',
  PERMITS_AND_APPROVALS = 'permits_and_approvals',
  EQUIPMENT_DELIVERY = 'equipment_delivery',
  INSTALLATION_WORK = 'installation_work',
  INSPECTION_AND_TESTING = 'inspection_and_testing',
  COMMISSIONING = 'commissioning',
  CUSTOMER_HANDOVER = 'customer_handover',
}

export const SEQUENCE: readonly InstallationMilestone[] = Object.values(
  InstallationMilestone,
);

export enum MilestoneStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
}

/** Evidence is private to the installation. */
export const REQUIRED_EVIDENCE: Readonly<
  Record<InstallationMilestone, ReadonlySet<string>>
> = {
  [InstallationMilestone.SITE_SURVEY]: new Set(['site_survey_record']),
  [InstallationMilestone.SYSTEM_DESIGN]: new Set(['approved_system_design']),
  [InstallationMilestone.PERMITS_AND_APPROVALS]: new Set(['approval_record']),
  [InstallationMilestone.EQUIPMENT_DELIVERY]: new Set(['delivery_record']),
  [InstallationMilestone.INSTALLATION_WORK]: new Set(['installation_photos']),
  [InstallationMilestone.INSPECTION_AND_TESTING]: new Set([
    'inspection_test_record',
  ]),
  [InstallationMilestone.COMMISSIONING]: new Set(['commissioning_record']),
  [InstallationMilestone.CUSTOMER_HANDOVER]: new Set([
    'handover_acknowledgement',
  ]),
};

function isSubsetOf(
  subset: ReadonlySet<string>,
  superset: ReadonlySet<string>,
): boolean {
  for (const item of subset) {
    if (!superset.has(item)) return false;
  }
  return true;
}

/** A started milestone completes only with all required verified evidence. */
export function canComplete(
  milestone: InstallationMilestone,
  params: { status: MilestoneStatus; verifiedEvidence: ReadonlySet<string> },
): boolean {
  return (
    params.status === MilestoneStatus.IN_PROGRESS &&
    isSubsetOf(REQUIRED_EVIDENCE[milestone], params.verifiedEvidence)
  );
}

/** Check order and evidence; the caller must separately enforce permissions. */
export function canTransition(
  current: MilestoneStatus,
  target: MilestoneStatus,
  params: {
    milestone: InstallationMilestone;
    predecessorCompleted: boolean;
    verifiedEvidence?: ReadonlySet<string>;
    resetReason?: string | null;
  },
): boolean {
  if (
    current === MilestoneStatus.PENDING &&
    target === MilestoneStatus.IN_PROGRESS
  ) {
    return params.predecessorCompleted;
  }
  if (
    current === MilestoneStatus.IN_PROGRESS &&
    target === MilestoneStatus.PENDING
  ) {
    return !!params.resetReason && params.resetReason.trim().length > 0;
  }
  if (
    current === MilestoneStatus.IN_PROGRESS &&
    target === MilestoneStatus.COMPLETED
  ) {
    return canComplete(params.milestone, {
      status: current,
      verifiedEvidence: params.verifiedEvidence ?? new Set(),
    });
  }
  return false;
}
