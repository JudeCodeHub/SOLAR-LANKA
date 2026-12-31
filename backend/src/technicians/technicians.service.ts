import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../db/schema/index.js';
import {
  appUsers,
  companyMemberships,
  installationAssignments,
  installationMilestones,
  installationSubmissions,
  installations,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  siteVisits,
  user as userTable,
} from '../db/schema/index.js';
import { installationForScope } from '../installations/installation-scope.js';
import type { Tx } from '../installations/installation-scope.js';
import { canSendFrom } from '../site-visits/visit-steps.js';

/** Only an active technician of this company, with an active account, can be assigned. */
export async function eligibleTechnician(
  tx: Tx,
  companyId: string,
  userId: string,
) {
  const [user] = await tx
    .select()
    .from(appUsers)
    .where(eq(appUsers.id, userId));
  const [membership] = await tx
    .select()
    .from(companyMemberships)
    .where(
      and(
        eq(companyMemberships.userId, userId),
        eq(companyMemberships.companyId, companyId),
        eq(companyMemberships.status, 'active'),
        eq(companyMemberships.role, 'technician'),
      ),
    );
  if (
    !user ||
    !membership ||
    user.isSuspended ||
    user.providerState !== 'active'
  ) {
    throw new ConflictException(
      'Only an active technician of this company can be assigned.',
    );
  }
  return user;
}

function district(requirements: unknown): string | null {
  if (requirements && typeof requirements === 'object') {
    const value = (requirements as Record<string, unknown>).district;
    if (typeof value === 'string') return value;
  }
  return null;
}

/** Ported from the FastAPI backend's `app/api/routes/technician.py`. */
@Injectable()
export class TechniciansService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async listAssignments(installationId: string, companyId: string) {
    await installationForScope(this.db, installationId, { companyId });
    return this.db
      .select()
      .from(installationAssignments)
      .where(eq(installationAssignments.installationId, installationId))
      .orderBy(
        asc(installationAssignments.createdAt),
        asc(installationAssignments.id),
      );
  }

  /** Installations assigned to this person where they still hold an active technician role. */
  private async assignedRows(userId: string, installationId?: string) {
    const conditions = [
      eq(installationAssignments.technicianId, userId),
      eq(companyMemberships.status, 'active'),
      eq(companyMemberships.role, 'technician'),
    ];
    if (installationId !== undefined) {
      conditions.push(eq(installations.id, installationId));
    }
    return this.db
      .select({
        installation: installations,
        companyId: requestDeliveries.companyId,
        requirements: quotationRequests.requirements,
      })
      .from(installations)
      .innerJoin(
        installationAssignments,
        eq(installationAssignments.installationId, installations.id),
      )
      .innerJoin(
        quotationRevisions,
        eq(installations.acceptedRevisionId, quotationRevisions.id),
      )
      .innerJoin(quotations, eq(quotationRevisions.quotationId, quotations.id))
      .innerJoin(
        requestDeliveries,
        eq(quotations.deliveryId, requestDeliveries.id),
      )
      .innerJoin(
        quotationRequests,
        eq(requestDeliveries.requestId, quotationRequests.id),
      )
      .innerJoin(
        companyMemberships,
        and(
          eq(companyMemberships.companyId, requestDeliveries.companyId),
          eq(companyMemberships.userId, userId),
        ),
      )
      .where(and(...conditions))
      .orderBy(desc(installations.createdAt), desc(installations.id));
  }

  private async steps(installationId: string) {
    return this.db
      .select()
      .from(installationMilestones)
      .where(eq(installationMilestones.installationId, installationId))
      .orderBy(asc(installationMilestones.position));
  }

  async myAssignedJobs(userId: string) {
    const rows = await this.assignedRows(userId);
    return Promise.all(
      rows.map(async (row) => {
        const steps = await this.steps(row.installation.id);
        return {
          id: row.installation.id,
          companyId: row.companyId,
          district: district(row.requirements),
          createdAt: row.installation.createdAt,
          completedSteps: steps.filter((step) => step.status === 'completed')
            .length,
          totalSteps: steps.length,
        };
      }),
    );
  }

  async myAssignedJob(userId: string, installationId: string) {
    const rows = await this.assignedRows(userId, installationId);
    // An unassigned job and a job that does not exist look the same.
    if (rows.length === 0) throw new NotFoundException();
    const [row] = rows;
    const steps = await this.steps(row!.installation.id);
    const led = await this.db
      .select()
      .from(siteVisits)
      .where(
        and(
          eq(siteVisits.installationId, installationId),
          eq(siteVisits.technicianId, userId),
          eq(siteVisits.status, 'confirmed'),
        ),
      );
    // The latest proof sent for each step, so a return reason reaches the sender.
    const sent = await this.db
      .select({
        milestoneId: installationSubmissions.milestoneId,
        status: installationSubmissions.status,
        returnReason: installationSubmissions.returnReason,
      })
      .from(installationSubmissions)
      .where(
        inArray(
          installationSubmissions.milestoneId,
          steps.map((step) => step.id),
        ),
      )
      .orderBy(asc(installationSubmissions.createdAt));
    const latest = new Map(
      sent.map(({ milestoneId, ...rest }) => [milestoneId, rest]),
    );
    return {
      id: row!.installation.id,
      companyId: row!.companyId,
      district: district(row!.requirements),
      createdAt: row!.installation.createdAt,
      completedSteps: steps.filter((step) => step.status === 'completed')
        .length,
      totalSteps: steps.length,
      steps: steps.map((step) => ({
        id: step.id,
        submission: latest.get(step.id) ?? null,
        position: step.position,
        kind: step.kind,
        status: step.status,
        canUpload:
          step.status === 'in_progress' &&
          led.some((visit) => canSendFrom(visit, step.kind)),
      })),
    };
  }

  /** The people who can be booked: active technicians of this company with active accounts. */
  async companyTechnicians(companyId: string) {
    const rows = await this.db
      .select({
        id: appUsers.id,
        name: userTable.name,
        email: userTable.email,
      })
      .from(appUsers)
      .innerJoin(companyMemberships, eq(companyMemberships.userId, appUsers.id))
      .leftJoin(userTable, eq(userTable.id, appUsers.clerkSubject))
      .where(
        and(
          eq(companyMemberships.companyId, companyId),
          eq(companyMemberships.status, 'active'),
          eq(companyMemberships.role, 'technician'),
          eq(appUsers.isSuspended, false),
          eq(appUsers.providerState, 'active'),
        ),
      )
      .orderBy(asc(appUsers.createdAt), asc(appUsers.id));
    return rows.map((row) => ({
      userId: row.id,
      name: row.name ?? null,
      email: row.email ?? null,
    }));
  }
}
