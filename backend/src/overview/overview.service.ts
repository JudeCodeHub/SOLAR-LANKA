import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, isNotNull, ne, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  appUsers,
  installationMilestoneEvents,
  installationMilestones,
  quotationPayments,
  quotationRequests,
  quotationRevisions,
  quotations as quotationsTable,
  requestDeliveries,
  user,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { InstallationsService } from '../installations/installations.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { CompanyInboxService } from '../quotations/company-inbox.service.js';
import { CompanyQuotationsService } from '../quotations/company-quotations.service.js';
import { RepairChargesService } from '../quotations/repair-charges.service.js';
import { localDay } from '../site-visits/site-visit-attention.js';
import { DEFAULT_TIMEZONE } from '../site-visits/site-visit-rules.js';
import { SiteVisitsService } from '../site-visits/site-visits.service.js';

/** The summary counts a whole company, so the lists are read in one page. */
const EVERYTHING = { limit: 10_000, offset: 0 };

/** The same grouping as the columns of the Installations board. */
const STAGES = {
  survey: ['site_survey', 'system_design', 'permits_and_approvals'],
  installation: ['equipment_delivery', 'installation_work'],
  handover: ['inspection_and_testing', 'commissioning', 'customer_handover'],
};

const cents = (amount: string | number | null) =>
  Math.round(Number(amount ?? 0) * 100);

const day = (at: string | number | Date) => localDay(at, DEFAULT_TIMEZONE);

/** How far back the money chart, sales path and activity look. */
const MONTHS = 6;
const ACTIVITY_SHOWN = 8;
const UPCOMING_SHOWN = 4;

/** The month that many before today's, as YYYY-MM. */
const monthsBefore = (today: string, count: number) => {
  const [year, month] = today.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1 - count, 1))
    .toISOString()
    .slice(0, 7);
};

const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / 86_400_000;

interface Enquiry {
  id: string;
  accepted: boolean;
  status: string;
  district: string | null;
}

const wasAccepted = (item: Enquiry) =>
  item.accepted && item.status !== 'cancelled';

/** Enquiry, quotation and acceptance for one set of enquiries. */
function pipelineOf(
  enquiries: Enquiry[],
  issued: { deliveryId: string; status: string; total: string | null }[],
) {
  // Later revisions come last, so each enquiry keeps its latest price.
  const quoted = new Map(issued.map((offer) => [offer.deliveryId, offer]));
  const value = (items: Enquiry[]) =>
    items.reduce((sum, item) => sum + cents(quoted.get(item.id)!.total), 0) /
    100;
  const priced = enquiries.filter((item) => quoted.has(item.id));
  const won = priced.filter(wasAccepted);
  return {
    enquiries: enquiries.length,
    quoted: priced.length,
    quotedValue: value(priced),
    accepted: won.length,
    acceptedValue: value(won),
  };
}

/** Where enquiries come from, busiest first. The map shows every one. */
function districtsOf(enquiries: Enquiry[]) {
  const found = new Map<string, { enquiries: number; accepted: number }>();
  for (const item of enquiries) {
    if (!item.district) continue;
    const district = found.get(item.district) ?? { enquiries: 0, accepted: 0 };
    district.enquiries += 1;
    if (wasAccepted(item)) district.accepted += 1;
    found.set(item.district, district);
  }
  return [...found]
    .map(([name, counts]) => ({ name, ...counts }))
    .sort((a, b) => b.enquiries - a.enquiries || a.name.localeCompare(b.name));
}

/**
 * Everything the office needs to see first. The figures are worked out by the
 * same services as each section, so the two can never disagree.
 */
@Injectable()
export class OverviewService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
    private readonly inbox: CompanyInboxService,
    private readonly installations: InstallationsService,
    private readonly visits: SiteVisitsService,
    private readonly messages: MessagesService,
    private readonly quotations: CompanyQuotationsService,
    private readonly charges: RepairChargesService,
  ) {}

  async summary(companyId: string, now = new Date()) {
    const today = day(now);
    const midnight = Date.parse(`${today}T00:00:00+05:30`);
    const [enquiries, jobs, visits, customers, technicians, bills] =
      await Promise.all([
        this.inbox.companyInbox(companyId, EVERYTHING),
        this.installations.listCompanyInstallations(companyId, EVERYTHING),
        this.visits.calendar(companyId, {
          from: new Date(midnight).toISOString(),
          to: new Date(midnight + 86_400_000).toISOString(),
        }),
        this.messages.people(companyId, 'customer'),
        this.messages.people(companyId, 'technician'),
        this.money(companyId, today),
      ]);
    const issued = await this.issued(companyId);

    const live = jobs.items.filter((job) => job.status !== 'cancelled');
    const inStage = (kinds: string[]) =>
      live.filter((job) => job.currentKind && kinds.includes(job.currentKind))
        .length;
    const since = monthsBefore(today, MONTHS - 1);
    const recent = enquiries.items.filter(
      (item) => day(item.createdAt).slice(0, 7) >= since,
    );
    const steps = await this.completedSteps(live.map((job) => job.id));
    const technician = (id: string | null) =>
      technicians.find((person) => person.personId === id)?.name ?? null;

    return {
      date: today,
      hasEnquiries: enquiries.total > 0,
      attention: {
        enquiries: enquiries.items
          .filter(
            (item) =>
              !item.accepted &&
              (item.status === 'submitted' || item.status === 'viewed'),
          )
          .map((item) => ({
            id: item.id,
            customerName: item.customerName,
            district: item.district,
            receivedAt: item.createdAt,
          })),
        reviews: live
          .filter((job) => job.awaitingReview)
          .map((job) => ({
            installationId: job.id,
            customerName: job.customerName,
          })),
        delayed: live
          .filter((job) => job.status === 'delayed')
          .map((job) => ({
            installationId: job.id,
            customerName: job.customerName,
            reason: job.delay?.reason ?? null,
          })),
        messages: [...customers, ...technicians]
          .filter((person) => person.unread)
          .map((person) => ({
            personId: person.personId,
            name: person.name,
            lastMessage: person.lastMessage,
            lastAt: person.lastAt,
          })),
        visits: visits
          .filter((visit) => visit.attention.length > 0)
          .map((visit) => ({
            visitId: visit.id,
            customerName: visit.customerName,
            startsAt: visit.confirmedStartsAt,
            problem: visit.attention[0],
          })),
        payments: bills.due,
      },
      // Every booked visit comes back, so the next one shows however far off.
      upcoming: visits
        .filter(
          (visit) =>
            visit.status === 'confirmed' &&
            visit.confirmedStartsAt &&
            day(visit.confirmedStartsAt) >= today,
        )
        .sort(
          (a, b) =>
            Date.parse(a.confirmedStartsAt!) - Date.parse(b.confirmedStartsAt!),
        )
        .slice(0, UPCOMING_SHOWN)
        .map((visit) => ({
          visitId: visit.id,
          date: day(visit.confirmedStartsAt!),
          customerName: visit.customerName,
          district: visit.district,
          purpose: visit.purpose,
          includesInstallation: visit.includesInstallation,
          startsAt: visit.confirmedStartsAt!,
          technicianName: technician(visit.technicianId),
        })),
      money: bills.money,
      jobs: {
        survey: inStage(STAGES.survey),
        installation: inStage(STAGES.installation),
        handover: inStage(STAGES.handover),
        completed: live.filter((job) => !job.currentKind).length,
      },
      inProgress: live
        .filter((job) => job.currentKind)
        .map((job) => ({
          installationId: job.id,
          customerName: job.customerName,
          district: job.district,
          capacityKwp: job.capacityKwp,
          currentKind: job.currentKind,
          completed: job.completedMilestones,
          total: job.totalMilestones,
          delayed: job.status === 'delayed',
        })),
      awaitingReply: issued
        .filter(
          (offer) =>
            offer.status === 'sent' &&
            offer.validUntil !== null &&
            Date.parse(offer.validUntil) > now.getTime() &&
            offer.delivery !== 'closed' &&
            offer.delivery !== 'cancelled',
        )
        .map((offer) => ({
          deliveryId: offer.deliveryId,
          customerName: offer.customerName,
          total: cents(offer.total) / 100,
          daysLeft: daysBetween(today, day(offer.validUntil!)),
        }))
        .sort((a, b) => a.daysLeft - b.daysLeft),
      pipeline: pipelineOf(recent, issued),
      districts: districtsOf(enquiries.items),
      activity: [
        ...enquiries.items.map((item) => ({
          kind: 'enquiry' as const,
          at: item.createdAt,
          customerName: item.customerName,
          amount: null,
          step: null,
          href: `requests/${item.id}`,
        })),
        ...issued.map((offer) => ({
          kind: 'quotation' as const,
          at: offer.sentAt!,
          customerName: offer.customerName,
          amount: cents(offer.total) / 100,
          step: null,
          href: `requests/${offer.deliveryId}`,
        })),
        ...jobs.items.map((job) => ({
          kind: 'accepted' as const,
          at: job.createdAt,
          customerName: job.customerName,
          amount: null,
          step: null,
          href: `installations/${job.id}`,
        })),
        ...bills.payments.map((payment) => ({
          kind: 'payment' as const,
          at: payment.createdAt,
          customerName: payment.customerName,
          amount: cents(payment.amount) / 100,
          step: null,
          href: 'payments',
        })),
        ...steps.map((done) => ({
          kind: 'step' as const,
          at: done.at,
          customerName:
            live.find((job) => job.id === done.installationId)?.customerName ??
            null,
          amount: null,
          step: done.step,
          href: `installations/${done.installationId}`,
        })),
      ]
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
        .slice(0, ACTIVITY_SHOWN),
    };
  }

  /** Every quotation this company has issued, oldest revision first. */
  private issued(companyId: string) {
    return this.db
      .select({
        deliveryId: requestDeliveries.id,
        delivery: requestDeliveries.status,
        status: quotationRevisions.status,
        total: quotationRevisions.total,
        sentAt: quotationRevisions.sentAt,
        validUntil: quotationRevisions.validUntil,
        customerName: user.name,
      })
      .from(quotationRevisions)
      .innerJoin(
        quotationsTable,
        eq(quotationsTable.id, quotationRevisions.quotationId),
      )
      .innerJoin(
        requestDeliveries,
        eq(requestDeliveries.id, quotationsTable.deliveryId),
      )
      .innerJoin(
        quotationRequests,
        eq(quotationRequests.id, requestDeliveries.requestId),
      )
      .leftJoin(appUsers, eq(appUsers.id, quotationRequests.customerId))
      .leftJoin(user, eq(user.id, appUsers.clerkSubject))
      .where(
        and(
          eq(requestDeliveries.companyId, companyId),
          isNotNull(quotationRevisions.sentAt),
        ),
      )
      .orderBy(quotationRevisions.revisionNumber);
  }

  /** The latest installation steps to be finished. */
  private async completedSteps(installationIds: string[]) {
    if (!installationIds.length) return [];
    return this.db
      .select({
        installationId: installationMilestones.installationId,
        step: installationMilestones.kind,
        at: installationMilestoneEvents.createdAt,
      })
      .from(installationMilestoneEvents)
      .innerJoin(
        installationMilestones,
        eq(installationMilestones.id, installationMilestoneEvents.milestoneId),
      )
      .where(
        and(
          inArray(installationMilestones.installationId, installationIds),
          eq(installationMilestoneEvents.toStatus, 'completed'),
          ne(installationMilestoneEvents.fromStatus, 'completed'),
        ),
      )
      .orderBy(desc(installationMilestoneEvents.createdAt))
      .limit(ACTIVITY_SHOWN);
  }

  /** What is still to be collected, what came in, and what is payable now. */
  private async money(companyId: string, today: string) {
    const [accepted, charges] = await Promise.all([
      this.quotations.companyQuotationsList(companyId, EVERYTHING),
      this.charges.list(companyId),
    ]);

    let outstanding = 0;
    const due = new Map<
      string,
      {
        customerId: string;
        customerName: string | null;
        amount: number;
        daysOverdue: number | null;
      }
    >();
    const owed = (
      bill: { customerId: string; customerName: string | null },
      amount: number,
      daysOverdue: number | null,
    ) => {
      const found = due.get(bill.customerId) ?? {
        customerId: bill.customerId,
        customerName: bill.customerName,
        amount: 0,
        daysOverdue: null,
      };
      found.amount += amount;
      if (daysOverdue !== null) {
        found.daysOverdue = Math.max(found.daysOverdue ?? 0, daysOverdue);
      }
      due.set(bill.customerId, found);
    };

    for (const item of accepted.items) {
      const left = cents(item.total) - cents(item.received);
      outstanding += left;
      if (item.workFinished && left > 0) owed(item, left, item.daysOverdue);
    }
    // A service charge follows the work, so an unpaid one is already due.
    for (const charge of charges) {
      const left = cents(charge.amount) - cents(charge.received);
      outstanding += left;
      if (left > 0) {
        owed(charge, left, daysBetween(day(charge.completedAt), today));
      }
    }

    const revisionIds = accepted.items.map((item) => item.revisionId);
    const visitIds = charges.map((charge) => charge.visitId);
    const payments =
      revisionIds.length || visitIds.length
        ? await this.db
            .select({
              revisionId: quotationPayments.revisionId,
              visitId: quotationPayments.visitId,
              createdAt: quotationPayments.createdAt,
              amount: quotationPayments.amount,
              paidOn: quotationPayments.paidOn,
            })
            .from(quotationPayments)
            .where(
              or(
                inArray(quotationPayments.revisionId, revisionIds),
                inArray(quotationPayments.visitId, visitIds),
              ),
            )
        : [];
    const receivedIn = (period: string) =>
      payments
        .filter((payment) => payment.paidOn.startsWith(period))
        .reduce((sum, payment) => sum + cents(payment.amount), 0) / 100;

    return {
      money: {
        toCollect: outstanding / 100,
        received: Array.from({ length: MONTHS }, (_, index) => {
          const month = monthsBefore(today, MONTHS - 1 - index);
          return { month, amount: receivedIn(month) };
        }),
      },
      payments: payments.map((payment) => ({
        ...payment,
        customerName:
          accepted.items.find((item) => item.revisionId === payment.revisionId)
            ?.customerName ??
          charges.find((charge) => charge.visitId === payment.visitId)
            ?.customerName ??
          null,
      })),
      due: [...due.values()]
        .map((item) => ({ ...item, amount: item.amount / 100 }))
        .sort((a, b) => (b.daysOverdue ?? 0) - (a.daysOverdue ?? 0)),
    };
  }
}
