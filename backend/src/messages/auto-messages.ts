import { randomUUID } from 'node:crypto';

import { eq, inArray } from 'drizzle-orm';

import {
  appUsers,
  siteVisitHelpers,
  siteVisits,
  user,
} from '../db/schema/index.js';
import type { Tx } from '../installations/installation-scope.js';
import { jobFacts } from './job-facts.js';
import { postMessage } from './post-message.js';

/**
 * The messages the system sends by itself. Each is written in the same
 * transaction as the change it reports, so neither can happen without the other.
 */

const ZONE = 'Asia/Colombo';

const WORK: Record<string, string> = {
  survey: 'site survey',
  delivery: 'equipment delivery',
  installation: 'installation',
  inspection: 'inspection and testing',
  commissioning: 'commissioning',
  handover: 'handover',
  repair: 'service',
};

export const STEP_NAMES: Record<string, string> = {
  site_survey: 'Site survey',
  system_design: 'System design',
  permits_and_approvals: 'Permits and approvals',
  equipment_delivery: 'Equipment delivery',
  installation_work: 'Installation work',
  inspection_and_testing: 'Inspection and testing',
  commissioning: 'Commissioning',
  customer_handover: 'Customer handover',
};

export function dayName(at: string): string {
  return new Date(at).toLocaleDateString('en-GB', {
    timeZone: ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function whenText(startsAt: string, endsAt: string): string {
  const clock = (at: string) =>
    new Date(at).toLocaleTimeString('en-GB', {
      timeZone: ZONE,
      hour: '2-digit',
      minute: '2-digit',
    });
  return `${dayName(startsAt)}, ${clock(startsAt)} to ${clock(endsAt)}`;
}

export const workOf = (visit: {
  purpose: string;
  includesInstallation: boolean;
}) =>
  visit.includesInstallation
    ? 'equipment delivery and installation'
    : WORK[visit.purpose]!;

async function visitFacts(tx: Tx, visitId: string) {
  const [visit] = await tx
    .select()
    .from(siteVisits)
    .where(eq(siteVisits.id, visitId));
  const [job] = await jobFacts(tx, {
    installationId: visit!.installationId,
  });
  const helpers = (
    await tx
      .select({ id: siteVisitHelpers.technicianId })
      .from(siteVisitHelpers)
      .where(eq(siteVisitHelpers.visitId, visitId))
  ).map((row) => row.id);
  const crew = [visit!.technicianId, ...helpers].filter((id) => id !== null);
  const people = crew.length
    ? await tx
        .select({ id: appUsers.id, name: user.name })
        .from(appUsers)
        .leftJoin(user, eq(user.id, appUsers.clerkSubject))
        .where(inArray(appUsers.id, crew))
    : [];
  const nameOf = (id: string) =>
    people.find((person) => person.id === id)?.name ?? 'Technician';
  return { visit: visit!, job: job!, helpers, crew, nameOf };
}

export type VisitChange = 'booked' | 'changed' | 'cancelled' | 'reminder';

const HEADINGS: Record<VisitChange, string> = {
  booked: 'Visit booked',
  changed: 'Visit changed',
  cancelled: 'Visit cancelled',
  reminder: 'Visit tomorrow',
};

/** Tell the customer and everyone going about a visit. */
export async function announceVisit(
  tx: Tx,
  visitId: string,
  change: VisitChange,
  options: { removed?: string[]; customer?: boolean } = {},
): Promise<void> {
  const { visit, job, helpers, crew, nameOf } = await visitFacts(tx, visitId);
  if (!visit.confirmedStartsAt || !visit.confirmedEndsAt) return;
  const when = whenText(visit.confirmedStartsAt, visit.confirmedEndsAt);
  const work = workOf(visit);
  // A booking and a cancellation happen once; a change may happen again.
  const stamp =
    change === 'changed' ? randomUUID() : visit.confirmedStartsAt.slice(0, 16);
  const key = (personId: string) =>
    `visit:${visit.id}:${change}:${stamp}:${personId}`;

  if (options.customer !== false) {
    const text = {
      booked: `Your ${work} visit is booked for ${when}.`,
      changed: `Your ${work} visit is now on ${when}.`,
      cancelled: `Your ${work} visit on ${when} has been cancelled.`,
      reminder: `Reminder: your ${work} visit is on ${when}.`,
    }[change];
    await postMessage(
      tx,
      { companyId: job.companyId, personId: job.customerId, kind: 'customer' },
      { sender: 'system', body: text, eventKey: key(job.customerId) },
    );
  }

  const details = [
    HEADINGS[change],
    `Work: ${work}`,
    `Time: ${when}`,
    `Customer: ${job.customerName}`,
    job.district && `District: ${job.district}`,
    visit.technicianId && `Lead: ${nameOf(visit.technicianId)}`,
    helpers.length > 0 && `Helpers: ${helpers.map(nameOf).join(', ')}`,
    visit.note && `Note: ${visit.note}`,
  ]
    .filter(Boolean)
    .join('\n');
  for (const personId of crew) {
    await postMessage(
      tx,
      { companyId: job.companyId, personId, kind: 'technician' },
      { sender: 'system', body: details, eventKey: key(personId) },
    );
  }
  for (const personId of options.removed ?? []) {
    await postMessage(
      tx,
      { companyId: job.companyId, personId, kind: 'technician' },
      {
        sender: 'system',
        body: `You are no longer booked for the ${work} visit for ${job.customerName} on ${when}.`,
        eventKey: `visit:${visit.id}:removed:${randomUUID()}`,
      },
    );
  }
}

export async function tellCustomer(
  tx: Tx,
  installationId: string,
  eventKey: string,
  body: string,
): Promise<void> {
  const [job] = await jobFacts(tx, { installationId });
  await postMessage(
    tx,
    { companyId: job!.companyId, personId: job!.customerId, kind: 'customer' },
    { sender: 'system', body, eventKey },
  );
}

export async function tellTechnician(
  tx: Tx,
  installationId: string,
  personId: string,
  eventKey: string,
  body: (customerName: string) => string,
): Promise<void> {
  const [job] = await jobFacts(tx, { installationId });
  await postMessage(
    tx,
    { companyId: job!.companyId, personId, kind: 'technician' },
    { sender: 'system', body: body(job!.customerName), eventKey },
  );
}

/** A step is done: say so, and what follows. */
export async function announceStepDone(
  tx: Tx,
  step: { id: string; installationId: string; kind: string; position: number },
): Promise<void> {
  const next = Object.values(STEP_NAMES)[step.position];
  await tellCustomer(
    tx,
    step.installationId,
    `step:${step.id}:done`,
    next
      ? `${STEP_NAMES[step.kind]} has been completed. Next step: ${next}.`
      : 'Your installation has been completed.',
  );
}
