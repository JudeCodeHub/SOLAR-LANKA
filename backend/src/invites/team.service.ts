import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AuditAction, recordAudit } from '../common/audit.js';
import * as schema from '../db/schema/index.js';
import {
  companyMemberships,
  siteVisitHelpers,
  siteVisits,
} from '../db/schema/index.js';
import { jobFacts } from '../messages/job-facts.js';
import { localDay } from '../site-visits/site-visit-attention.js';
import { DEFAULT_TIMEZONE } from '../site-visits/site-visit-rules.js';
import { companyLeave } from '../site-visits/technician-leave.js';
import { InvitesService } from './invites.service.js';

/** The company's technicians: who has joined, who is invited, and their days. */
@Injectable()
export class TeamService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
    private readonly invites: InvitesService,
  ) {}

  async team(companyId: string) {
    const today = localDay(Date.now(), DEFAULT_TIMEZONE);
    const [members, invites, leave] = await Promise.all([
      this.invites.listMembers(companyId),
      this.invites.listInvites(companyId),
      companyLeave(this.db, companyId, today),
    ]);
    const active = members.filter(
      (member) => member.role === 'technician' && member.status === 'active',
    );
    const visits = await this.visitsFrom(companyId, today);
    return {
      technicians: active.map((member) => ({
        userId: member.userId,
        name: member.name ?? member.email ?? 'Technician',
        mobile: member.mobile,
        joinedAt: member.createdAt,
        visits: visits
          .filter((visit) => visit.crew.includes(member.userId))
          .map(({ crew, ...visit }) => ({
            ...visit,
            lead: crew[0] === member.userId,
          })),
        leave: leave.filter((row) => row.technicianId === member.userId),
      })),
      // An expired invitation stays until it is sent again or cancelled.
      invited: invites
        .filter(
          (invite) =>
            invite.status === 'active' ||
            (invite.status === 'expired' && invite.name !== null),
        )
        .map((invite) => ({
          id: invite.id,
          name: invite.name,
          mobile: invite.mobile,
          createdAt: invite.createdAt,
          expiresAt: invite.expiresAt,
          expired: invite.status === 'expired',
        })),
    };
  }

  /** Booked visits from today on, the lead first in each crew. */
  private async visitsFrom(companyId: string, today: string) {
    const jobs = await jobFacts(this.db, { companyId });
    if (!jobs.length) return [];
    const rows = await this.db
      .select()
      .from(siteVisits)
      .where(
        and(
          inArray(
            siteVisits.installationId,
            jobs.map((job) => job.installationId),
          ),
          eq(siteVisits.status, 'confirmed'),
          gte(siteVisits.confirmedStartsAt, `${today}T00:00:00+05:30`),
        ),
      )
      .orderBy(asc(siteVisits.confirmedStartsAt));
    const helpers = await this.db
      .select()
      .from(siteVisitHelpers)
      .where(
        inArray(
          siteVisitHelpers.visitId,
          rows.map((row) => row.id),
        ),
      );
    return rows.map((visit) => {
      const job = jobs.find(
        (item) => item.installationId === visit.installationId,
      )!;
      return {
        id: visit.id,
        startsAt: visit.confirmedStartsAt!,
        endsAt: visit.confirmedEndsAt!,
        purpose: visit.purpose,
        includesInstallation: visit.includesInstallation,
        customerName: job.customerName,
        district: job.district,
        crew: [
          visit.technicianId,
          ...helpers
            .filter((helper) => helper.visitId === visit.id)
            .map((helper) => helper.technicianId),
        ],
      };
    });
  }

  /** Past work stays; booked visits are flagged for the office to reassign. */
  async removeTechnician(companyId: string, userId: string, actorId: string) {
    await this.db.transaction(async (tx) => {
      const [removed] = await tx
        .update(companyMemberships)
        .set({ status: 'suspended' })
        .where(
          and(
            eq(companyMemberships.companyId, companyId),
            eq(companyMemberships.userId, userId),
            eq(companyMemberships.role, 'technician'),
            eq(companyMemberships.status, 'active'),
          ),
        )
        .returning({ id: companyMemberships.id });
      if (!removed) throw new NotFoundException();
      await recordAudit(tx, {
        actorId,
        companyId,
        targetId: removed.id,
        action: AuditAction.MEMBERSHIP_REMOVED,
      });
    });
  }
}
