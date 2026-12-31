import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import * as schema from '../db/schema/index.js';
import { Decimal } from '../estimator/decimal.js';
import { quotationPayments, siteVisits } from '../db/schema/index.js';
import { jobFacts } from '../messages/job-facts.js';

/** What finished repairs are charged. */
@Injectable()
export class RepairChargesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async list(companyId: string) {
    const jobs = await jobFacts(this.db, { companyId });
    if (!jobs.length) return [];
    const visits = await this.db
      .select()
      .from(siteVisits)
      .where(
        and(
          inArray(
            siteVisits.installationId,
            jobs.map((job) => job.installationId),
          ),
          isNotNull(siteVisits.charge),
        ),
      )
      .orderBy(desc(siteVisits.completedAt));
    const payments = await this.db
      .select({
        visitId: quotationPayments.visitId,
        amount: quotationPayments.amount,
      })
      .from(quotationPayments)
      .where(
        inArray(
          quotationPayments.visitId,
          visits.map((visit) => visit.id),
        ),
      );
    return visits.map((visit) => {
      const job = jobs.find(
        (item) => item.installationId === visit.installationId,
      )!;
      const received = payments
        .filter((payment) => payment.visitId === visit.id)
        .reduce((sum, payment) => sum.add(payment.amount), new Decimal(0));
      return {
        visitId: visit.id,
        customerId: job.customerId,
        customerName: job.customerName,
        customerImage: job.customerImage,
        district: job.district,
        completedAt: visit.completedAt!,
        amount: visit.charge!,
        received: received.toFixed(2),
      };
    });
  }

  /**
   * An amount corrects the charge; none makes the repair free. It cannot drop
   * below what has been received.
   */
  async setAmount(companyId: string, visitId: string, amount: number | null) {
    const charge = (await this.list(companyId)).find(
      (item) => item.visitId === visitId,
    );
    if (!charge) throw new NotFoundException();
    await this.db.transaction(async (tx) => {
      // The lock a payment takes, so none can arrive between check and change.
      await tx
        .select({ id: siteVisits.id })
        .from(siteVisits)
        .where(eq(siteVisits.id, visitId))
        .for('update');
      const payments = await tx
        .select({ amount: quotationPayments.amount })
        .from(quotationPayments)
        .where(eq(quotationPayments.visitId, visitId));
      const received = payments.reduce(
        (sum, payment) => sum.add(payment.amount),
        new Decimal(0),
      );
      if (received.gt(amount ?? 0)) {
        throw new BusinessConflict(
          'The charge cannot be less than the amount received.',
        );
      }
      await tx
        .update(siteVisits)
        .set({ charge: amount === null ? null : amount.toFixed(2) })
        .where(eq(siteVisits.id, visitId));
    });
  }
}
