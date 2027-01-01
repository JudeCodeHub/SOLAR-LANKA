import { createHash, randomUUID } from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, asc, desc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import {
  companies,
  quotationRequests,
  requestDeliveries,
  savedEstimates,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { officeEvent } from '../notifications/office-events.js';
import type { QuotationRequestCreate } from './quotation-requests.schemas.js';

type RequestDelivery = typeof requestDeliveries.$inferSelect;

function progress(delivery: RequestDelivery) {
  return {
    id: delivery.id,
    companyId: delivery.companyId,
    status: delivery.status,
    createdAt: delivery.createdAt,
    viewedAt: delivery.viewedAt,
  };
}

function fingerprintOf(body: QuotationRequestCreate): string {
  const payload = {
    district: body.district,
    details: body.details,
    monthlyConsumptionKwh: body.monthlyConsumptionKwh,
    savedEstimateId: body.savedEstimateId,
    companyIds: [...body.companyIds].sort(),
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

/** Ported from the FastAPI backend's `app/api/routes/quotation_requests.py`. */
@Injectable()
export class QuotationRequestsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async withdrawRequest(userId: string, requestId: string) {
    return this.db.transaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(quotationRequests)
        .where(
          and(
            eq(quotationRequests.id, requestId),
            eq(quotationRequests.customerId, userId),
          ),
        )
        .for('update');
      if (!request) throw new NotFoundException();
      if (request.status !== 'submitted') {
        throw new BusinessConflict('Only an active request can be withdrawn.');
      }
      const deliveries = await tx
        .select()
        .from(requestDeliveries)
        .where(eq(requestDeliveries.requestId, request.id))
        .orderBy(requestDeliveries.id)
        .for('update');
      if (
        deliveries.some(
          (d) => d.status === 'responding' || d.status === 'closed',
        )
      ) {
        throw new BusinessConflict(
          'A request with a company response cannot be withdrawn.',
        );
      }
      await tx
        .update(quotationRequests)
        .set({ status: 'cancelled' })
        .where(eq(quotationRequests.id, requestId));
      if (deliveries.length > 0) {
        await tx
          .update(requestDeliveries)
          .set({ status: 'cancelled' })
          .where(
            inArray(
              requestDeliveries.id,
              deliveries.map((d) => d.id),
            ),
          );
      }
      return { id: requestId, status: 'cancelled' };
    });
  }

  async listRequests(userId: string, pagination: PaginationParams) {
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(quotationRequests)
      .where(eq(quotationRequests.customerId, userId));
    const requests = await this.db
      .select()
      .from(quotationRequests)
      .where(eq(quotationRequests.customerId, userId))
      .orderBy(desc(quotationRequests.createdAt), desc(quotationRequests.id))
      .limit(pagination.limit)
      .offset(pagination.offset);

    const deliveriesByRequest = new Map<string, ReturnType<typeof progress>[]>(
      requests.map((r) => [r.id, []]),
    );
    if (requests.length > 0) {
      const deliveries = await this.db
        .select()
        .from(requestDeliveries)
        .where(
          inArray(
            requestDeliveries.requestId,
            requests.map((r) => r.id),
          ),
        )
        .orderBy(asc(requestDeliveries.createdAt), asc(requestDeliveries.id));
      for (const delivery of deliveries) {
        deliveriesByRequest.get(delivery.requestId)?.push(progress(delivery));
      }
    }
    return pageResponse(
      pagination,
      total,
      requests.map((r) => ({
        id: r.id,
        status: r.status,
        createdAt: r.createdAt,
        deliveries: deliveriesByRequest.get(r.id) ?? [],
      })),
    );
  }

  async requestDetail(userId: string, requestId: string) {
    const [request] = await this.db
      .select()
      .from(quotationRequests)
      .where(
        and(
          eq(quotationRequests.id, requestId),
          eq(quotationRequests.customerId, userId),
        ),
      );
    if (!request) throw new NotFoundException();
    const deliveries = await this.db
      .select()
      .from(requestDeliveries)
      .where(eq(requestDeliveries.requestId, request.id))
      .orderBy(asc(requestDeliveries.createdAt), asc(requestDeliveries.id));
    return {
      id: request.id,
      status: request.status,
      createdAt: request.createdAt,
      deliveries: deliveries.map(progress),
      requirements: request.requirements,
      savedEstimateId: request.savedEstimateId,
    };
  }

  private async replay(
    userId: string,
    idempotencyKey: string,
    fingerprint: string,
  ): Promise<{ id: string; status: string; deliveries: unknown[] } | null> {
    const [existing] = await this.db
      .select()
      .from(quotationRequests)
      .where(
        and(
          eq(quotationRequests.customerId, userId),
          eq(quotationRequests.idempotencyKey, idempotencyKey),
        ),
      );
    if (!existing) return null;
    if (existing.submissionFingerprint !== fingerprint) {
      throw new BusinessConflict(
        'This submission key was already used for a different request.',
      );
    }
    return existing.submissionResponse as {
      id: string;
      status: string;
      deliveries: unknown[];
    };
  }

  async submitRequest(
    userId: string,
    idempotencyKey: string,
    body: QuotationRequestCreate,
  ) {
    const fingerprint = fingerprintOf(body);
    const existing = await this.replay(userId, idempotencyKey, fingerprint);
    if (existing) return { body: existing, alreadyExisted: true };

    if (body.savedEstimateId !== null) {
      const [estimate] = await this.db
        .select()
        .from(savedEstimates)
        .where(
          and(
            eq(savedEstimates.id, body.savedEstimateId),
            eq(savedEstimates.userId, userId),
          ),
        );
      if (!estimate) throw new NotFoundException();
      const inputSnapshot = estimate.inputSnapshot as { district?: string };
      if (inputSnapshot.district !== body.district)
        throw new BadRequestException();
    }

    const matchingCompanies = await this.db
      .select()
      .from(companies)
      .where(inArray(companies.id, body.companyIds));
    const valid =
      matchingCompanies.length === body.companyIds.length &&
      matchingCompanies.every(
        (company) =>
          company.publicationStatus === 'approved' &&
          (company.serviceDistricts as string[]).includes(body.district) &&
          (company.services as string[]).includes('installation'),
      );
    if (!valid) throw new BadRequestException();

    const requestId = randomUUID();
    const deliveries = body.companyIds.map((companyId) => ({
      id: randomUUID(),
      requestId,
      companyId,
    }));
    const created = {
      id: requestId,
      status: 'submitted',
      deliveries: deliveries.map((d) => ({
        id: d.id,
        companyId: d.companyId,
        status: 'submitted',
      })),
    };
    const requirements = {
      district: body.district,
      details: body.details,
      monthlyConsumptionKwh: body.monthlyConsumptionKwh,
    };

    return this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(quotationRequests)
        .values({
          id: requestId,
          customerId: userId,
          savedEstimateId: body.savedEstimateId,
          requirements,
          status: 'submitted',
          idempotencyKey,
          submissionFingerprint: fingerprint,
          submissionResponse: created,
        })
        .onConflictDoNothing({
          target: [
            quotationRequests.customerId,
            quotationRequests.idempotencyKey,
          ],
        })
        .returning({ id: quotationRequests.id });

      if (inserted.length === 0) {
        // A concurrent request with this key won; the unique index settled the race.
        const replayed = await this.replay(userId, idempotencyKey, fingerprint);
        if (!replayed) throw new ServiceUnavailableException();
        return { body: replayed, alreadyExisted: true };
      }
      await tx.insert(requestDeliveries).values(deliveries);
      for (const delivery of deliveries) {
        await officeEvent(tx, {
          type: 'request.submitted',
          companyId: delivery.companyId,
          aggregateId: requestId,
          actorId: userId,
          key: delivery.id,
        });
      }
      return { body: created, alreadyExisted: false };
    });
  }
}
