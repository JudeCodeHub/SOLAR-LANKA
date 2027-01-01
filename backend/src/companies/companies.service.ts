import { randomUUID } from 'node:crypto';

import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AuditAction, recordAudit } from '../common/audit.js';
import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { publicMediaFor } from '../common/public-media.js';
import {
  companies,
  companyMemberships,
  companyReviews,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { emailOnce } from '../mail/email-delivery.js';
import type { Mailer } from '../mail/email-delivery.js';
import { MAILER } from '../workflows/workflows.tokens.js';
import type {
  CompanyCreate,
  CompanyProfileUpdate,
} from './companies.schemas.js';

@Injectable()
export class CompaniesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  /** Start a private draft company and become its administrator; one per account. */
  async createCompany(userId: string, body: CompanyCreate) {
    return this.db.transaction(async (tx) => {
      const [{ value: already }] = await tx
        .select({ value: count() })
        .from(companyMemberships)
        .where(eq(companyMemberships.userId, userId));
      if (already > 0) {
        throw new BusinessConflict(
          'This account already belongs to a company.',
        );
      }
      const companyId = randomUUID();
      await tx.insert(companies).values({
        id: companyId,
        name: body.name,
        publicationStatus: 'draft',
        serviceDistricts: body.serviceDistricts,
        services: body.services,
        declaredCredentials: body.declaredCredentials,
        description: body.description,
        contactEmail: body.contactEmail,
        contactPhone: body.contactPhone,
        website: body.website,
        officeAddress: body.officeAddress,
      });
      await tx.insert(companyMemberships).values({
        id: randomUUID(),
        userId,
        companyId,
        role: 'company_admin',
        status: 'active',
      });
      await recordAudit(tx, {
        actorId: userId,
        companyId,
        targetId: companyId,
        action: AuditAction.COMPANY_CREATED,
      });
      const [company] = await tx
        .select()
        .from(companies)
        .where(eq(companies.id, companyId));
      return company!;
    });
  }

  async readCompanyProfile(companyId: string) {
    const [company] = await this.db
      .select()
      .from(companies)
      .where(eq(companies.id, companyId));
    if (!company) throw new NotFoundException();
    const logos = await publicMediaFor(this.db, {
      parentKind: 'company',
      parentIds: [company.id],
      categories: ['company_logo'],
    });
    return { ...company, logo: logos.get(company.id)?.[0] ?? null };
  }

  async editCompanyProfile(
    companyId: string,
    actorId: string,
    changes: CompanyProfileUpdate,
  ) {
    return this.db.transaction(async (tx) => {
      const [company] = await tx
        .select()
        .from(companies)
        .where(eq(companies.id, companyId));
      if (!company) throw new NotFoundException();

      const differs = ([field, value]: [string, unknown]) =>
        JSON.stringify((company as Record<string, unknown>)[field]) !==
        JSON.stringify(value);
      const changed = Object.entries(changes).filter(differs);
      const approved = company.publicationStatus === 'approved';
      // The name and credentials are what was approved. Nothing else needs a new review.
      if (
        approved &&
        changed.some(([field]) =>
          ['name', 'declaredCredentials'].includes(field),
        )
      ) {
        throw new BusinessConflict(
          'The company name and credentials cannot be changed after approval.',
        );
      }
      const needsReview = !approved && changed.length > 0;
      const update: Record<string, unknown> = { ...changes };
      if (needsReview) {
        if (company.publicationStatus !== 'draft') {
          await tx.insert(companyReviews).values({
            id: randomUUID(),
            companyId,
            actorId,
            outcome: 'returned_to_draft',
          });
        }
        update.publicationStatus = 'draft';
      }
      if (changed.length > 0) {
        await recordAudit(tx, {
          actorId,
          companyId,
          targetId: companyId,
          action: AuditAction.COMPANY_UPDATED,
        });
      }
      await tx.update(companies).set(update).where(eq(companies.id, companyId));
      const [updated] = await tx
        .select()
        .from(companies)
        .where(eq(companies.id, companyId));
      return updated!;
    });
  }

  async submitCompany(companyId: string, actorId: string) {
    return this.db.transaction(async (tx) => {
      const [company] = await tx
        .select()
        .from(companies)
        .where(eq(companies.id, companyId));
      if (!company) throw new NotFoundException();
      if (!['draft', 'rejected'].includes(company.publicationStatus)) {
        throw new BusinessConflict(
          'Only draft or rejected companies can be submitted.',
        );
      }
      await tx
        .update(companies)
        .set({ publicationStatus: 'pending' })
        .where(eq(companies.id, companyId));
      const reviewId = randomUUID();
      await tx
        .insert(companyReviews)
        .values({ id: reviewId, companyId, actorId, outcome: 'submitted' });
      await recordAudit(tx, {
        actorId,
        companyId,
        targetId: companyId,
        action: AuditAction.COMPANY_SUBMITTED,
      });
      const [entry] = await tx
        .select()
        .from(companyReviews)
        .where(eq(companyReviews.id, reviewId));
      return entry!;
    });
  }

  async reviewCompany(
    companyId: string,
    reviewerId: string,
    outcome: 'approved' | 'rejected',
  ) {
    return this.db.transaction(async (tx) => {
      const [company] = await tx
        .select()
        .from(companies)
        .where(eq(companies.id, companyId));
      if (!company) throw new NotFoundException();
      if (company.publicationStatus !== 'pending') {
        throw new BusinessConflict('Only pending submissions can be reviewed.');
      }
      await tx
        .update(companies)
        .set({ publicationStatus: outcome })
        .where(eq(companies.id, companyId));
      const reviewId = randomUUID();
      await tx
        .insert(companyReviews)
        .values({ id: reviewId, companyId, actorId: reviewerId, outcome });
      await recordAudit(tx, {
        actorId: reviewerId,
        companyId,
        targetId: companyId,
        action:
          outcome === 'approved'
            ? AuditAction.COMPANY_APPROVED
            : AuditAction.COMPANY_REJECTED,
      });

      const admins = await tx
        .select({ userId: companyMemberships.userId })
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.companyId, companyId),
            eq(companyMemberships.role, 'company_admin'),
            eq(companyMemberships.status, 'active'),
          ),
        );
      const { subject, body } =
        outcome === 'approved'
          ? {
              subject: 'Your company is now live on Solar Lanka',
              body: `${company.name} has been approved and is now visible to customers on Solar Lanka.`,
            }
          : {
              subject: 'Your company submission needs changes',
              body: `${company.name} was reviewed and returned for changes. Sign in to update your details and resubmit.`,
            };
      for (const admin of admins) {
        await emailOnce(tx, this.mailer, {
          recipientId: admin.userId,
          dedupeKey: `company.${outcome}:${reviewId}`,
          kind: `company.${outcome}`,
          subject,
          body,
        });
      }

      const [entry] = await tx
        .select()
        .from(companyReviews)
        .where(eq(companyReviews.id, reviewId));
      return entry!;
    });
  }

  async reviewHistory(
    companyId: string,
    pagination: PaginationParams,
    requireExists = false,
  ) {
    if (requireExists) {
      const [company] = await this.db
        .select()
        .from(companies)
        .where(eq(companies.id, companyId));
      if (!company) throw new NotFoundException();
    }
    return this.db
      .select()
      .from(companyReviews)
      .where(eq(companyReviews.companyId, companyId))
      .orderBy(desc(companyReviews.createdAt), desc(companyReviews.id))
      .limit(pagination.limit)
      .offset(pagination.offset);
  }

  async listPublicCompanies(
    pagination: PaginationParams,
    filters: { district?: string; service?: string },
  ) {
    const conditions = [eq(companies.publicationStatus, 'approved')];
    if (filters.district) {
      conditions.push(
        sql`${companies.serviceDistricts} @> ${JSON.stringify([filters.district])}::jsonb`,
      );
    }
    if (filters.service) {
      conditions.push(
        sql`${companies.services} @> ${JSON.stringify([filters.service])}::jsonb`,
      );
    }
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(companies)
      .where(and(...conditions));
    const rows = await this.db
      .select()
      .from(companies)
      .where(and(...conditions))
      .orderBy(companies.name, companies.id)
      .limit(pagination.limit)
      .offset(pagination.offset);
    const logos = await publicMediaFor(this.db, {
      parentKind: 'company',
      parentIds: rows.map((row) => row.id),
      categories: ['company_logo'],
    });
    return pageResponse(
      pagination,
      total,
      rows.map((row) => ({ ...row, logo: logos.get(row.id)?.[0] ?? null })),
    );
  }

  async readPublicCompany(companyId: string) {
    const [company] = await this.db
      .select()
      .from(companies)
      .where(
        and(
          eq(companies.id, companyId),
          eq(companies.publicationStatus, 'approved'),
        ),
      );
    if (!company) throw new NotFoundException();
    const logos = await publicMediaFor(this.db, {
      parentKind: 'company',
      parentIds: [company.id],
      categories: ['company_logo'],
    });
    return { ...company, logo: logos.get(company.id)?.[0] ?? null };
  }

  async pendingCompanies(pagination: PaginationParams) {
    return this.db
      .select()
      .from(companies)
      .where(eq(companies.publicationStatus, 'pending'))
      .orderBy(companies.createdAt, companies.id)
      .limit(pagination.limit)
      .offset(pagination.offset);
  }

  async adminCompanyProfile(companyId: string) {
    const [company] = await this.db
      .select()
      .from(companies)
      .where(eq(companies.id, companyId));
    if (!company) throw new NotFoundException();
    return company;
  }
}
