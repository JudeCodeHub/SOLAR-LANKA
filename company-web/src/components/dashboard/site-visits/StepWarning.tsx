import { AlertTriangle } from "lucide-react";

import { MILESTONE_LABELS, type InstallationListItem, type MilestoneKind } from "@/lib/api/installations";
import type { VisitPurpose } from "@/lib/api/site-visits";

import { PURPOSE_STEP } from "./labels";

/** A caution, not a refusal: there are good reasons to go early or to return. */
export function StepWarning({ job, purpose }: { job: InstallationListItem | undefined; purpose: VisitPurpose }) {
  if (!job) return null;
  const step: MilestoneKind = PURPOSE_STEP[purpose];
  // A repair is expected once the work is finished.
  if (job.currentKind === step || (purpose === "repair" && !job.currentKind)) return null;

  return (
    <p role="status" className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
      <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
      {job.currentKind ? `Current installation step: ${MILESTONE_LABELS[job.currentKind]}` : "This installation is completed"}
    </p>
  );
}
