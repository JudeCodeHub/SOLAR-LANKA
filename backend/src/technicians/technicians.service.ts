import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AuditAction, recordAudit } from '../common/audit.js';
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
  user as userTable,
} from '../db/schema/index.js';
import { installationForScope } from '../installations/installation-scope.js';
import type { Tx } from '../installations/installation-scope.js';
import type { AssignmentCreate } from './technicians.schemas.js';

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

  async assignTechnician(
    installationId: string,
    companyId: string,
    actorId: string,
    body: AssignmentCreate,
  ) {
    return this.db.transaction(async (tx) => {
      await installationForScope(tx, installationId, {
        companyId,
        lock: true,
      });
      const technician = await eligibleTechnician(tx, companyId, body.userId);
      const [existing] = await tx
        .select({ id: installationAssignments.id })
        .from(installationAssignments)
        .where(
          and(
            eq(installationAssignments.installationId, installationId),
            eq(installationAssignments.technicianId, technician.id),
          ),
        );
      if (existing) {
        throw new ConflictException(
          'This technician is already assigned to the installation.',
        );
      }
      const id = randomUUID();
      await tx.insert(installationAssignments).values({
        id,
        installationId,
        technicianId: technician.id,
        assignedBy: actorId,
      });
      await recordAudit(tx, {
        actorId,
        companyId,
        targetId: installationId,
        action: AuditAction.INSTALLATION_TECHNICIAN_ASSIGNED,
      });
      const [row] = await tx
        .select()
        .from(installationAssignments)
        .where(eq(installationAssignments.id, id));
      return row!;
    });
  }

  /** A job has one supervisor, so choosing one replaces the last. */
  async makeSupervisor(
    installationId: string,
    technicianId: string,
    companyId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await installationForScope(tx, installationId, {
        companyId,
        lock: true,
      });
      await eligibleTechnician(tx, companyId, technicianId);
      const onJob = eq(installationAssignments.installationId, installationId);
      await tx
        .update(installationAssignments)
        .set({ isSupervisor: false })
        .where(onJob);
      const chosen = await tx
        .update(installationAssignments)
        .set({ isSupervisor: true })
        .where(
          and(onJob, eq(installationAssignments.technicianId, technicianId)),
        )
        .returning({ id: installationAssignments.id });
      // Thrown inside the transaction, so the previous supervisor is kept.
      if (chosen.length === 0) throw new NotFoundException();
    });
  }

  async unassignTechnician(
    installationId: string,
    technicianId: string,
    companyId: string,
    actorId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await installationForScope(tx, installationId, {
        companyId,
        lock: true,
      });
      const [row] = await tx
        .select()
        .from(installationAssignments)
        .where(
          and(
            eq(installationAssignments.installationId, installationId),
            eq(installationAssignments.technicianId, technicianId),
          ),
        );
      if (!row) throw new NotFoundException();
      await tx
        .delete(installationAssignments)
        .where(eq(installationAssignments.id, row.id));
      await recordAudit(tx, {
        actorId,
        companyId,
        targetId: installationId,
        action: AuditAction.INSTALLATION_TECHNICIAN_UNASSIGNED,
      });
    });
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
        isSupervisor: installationAssignments.isSupervisor,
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
      isSupervisor: row!.isSupervisor,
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
