import { MilestoneStatus } from './installation-milestones.js';

interface Step {
  id: string;
  position: number;
  kind: string;
  status: string;
}

interface Event {
  milestoneId: string;
  fromStatus: string;
  toStatus: string;
  reason: string | null;
  delayUntil: string | null;
  nextAction: string | null;
  createdAt: string;
}

export type JobStatus =
  'not_started' | 'in_progress' | 'delayed' | 'completed' | 'cancelled';

/** Where a job stands. `events` must be in the order they happened. */
export function summarise(steps: Step[], events: Event[], cancelled = false) {
  const ordered = [...steps].sort((a, b) => a.position - b.position);
  const done = ordered.filter(
    (s) => s.status === MilestoneStatus.COMPLETED,
  ).length;
  const current = ordered.find((s) => s.status !== MilestoneStatus.COMPLETED);
  // A delay is an update that left the status as it was; a later move clears it.
  const latest = events.filter((e) => e.milestoneId === current?.id).at(-1);
  const delay =
    latest && latest.fromStatus === latest.toStatus
      ? {
          reason: latest.reason,
          delayUntil: latest.delayUntil,
          nextAction: latest.nextAction,
        }
      : null;

  let status: JobStatus = 'in_progress';
  if (cancelled) status = 'cancelled';
  else if (!current) status = 'completed';
  else if (delay) status = 'delayed';
  else if (done === 0 && current.status === MilestoneStatus.PENDING) {
    status = 'not_started';
  }

  return {
    status,
    currentKind: current?.kind ?? null,
    completedMilestones: done,
    totalMilestones: ordered.length,
    delay,
  };
}
