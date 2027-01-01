import { Test } from '@nestjs/testing';
import { getDrizzleToken } from '@nestjs/drizzle';

import { InstallationsService } from '../installations/installations.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { CompanyInboxService } from '../quotations/company-inbox.service.js';
import { CompanyQuotationsService } from '../quotations/company-quotations.service.js';
import { RepairChargesService } from '../quotations/repair-charges.service.js';
import { SiteVisitsService } from '../site-visits/site-visits.service.js';
import { OverviewService } from './overview.service.js';

/** 1 January 2027, 09:30 in Sri Lanka. */
const NOW = new Date('2027-01-01T04:00:00Z');

interface Given {
  enquiries?: object[];
  jobs?: object[];
  visits?: object[];
  customers?: object[];
  technicians?: object[];
  quotations?: object[];
  charges?: object[];
  payments?: object[];
  issued?: object[];
  steps?: object[];
}

async function summary(given: Given = {}) {
  const page = (items: object[]) => ({ items, total: items.length });
  // Each query is recognised by the columns it asks for.
  const select = (columns: object) => {
    const rows =
      'paidOn' in columns
        ? given.payments
        : 'validUntil' in columns
          ? given.issued
          : given.steps;
    const chain: object = new Proxy(
      {},
      {
        get: (_, name) =>
          name === 'then'
            ? (done: (value: object[]) => void) => done(rows ?? [])
            : () => chain,
      },
    );
    return chain;
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      OverviewService,
      { provide: getDrizzleToken(), useValue: { select } },
      {
        provide: CompanyInboxService,
        useValue: { companyInbox: async () => page(given.enquiries ?? []) },
      },
      {
        provide: InstallationsService,
        useValue: {
          listCompanyInstallations: async () => page(given.jobs ?? []),
        },
      },
      {
        provide: SiteVisitsService,
        useValue: { calendar: async () => given.visits ?? [] },
      },
      {
        provide: MessagesService,
        useValue: {
          people: async (_company: string, kind: string) =>
            (kind === 'customer' ? given.customers : given.technicians) ?? [],
        },
      },
      {
        provide: CompanyQuotationsService,
        useValue: {
          companyQuotationsList: async () => page(given.quotations ?? []),
        },
      },
      {
        provide: RepairChargesService,
        useValue: { list: async () => given.charges ?? [] },
      },
    ],
  }).compile();
  return moduleRef.get(OverviewService).summary('company', NOW);
}

const enquiry = (id: string, over: object = {}) => ({
  id,
  status: 'submitted',
  accepted: false,
  createdAt: '2027-01-01T03:00:00Z',
  customerName: id,
  district: 'Colombo',
  ...over,
});

const quotation = (over: object = {}) => ({
  revisionId: 'r1',
  customerId: 'c1',
  customerName: 'Perera',
  total: '1000.00',
  received: '400.00',
  workFinished: false,
  daysOverdue: null,
  ...over,
});

const visit = (id: string, startsAt: string, over: object = {}) => ({
  id,
  status: 'confirmed',
  attention: [],
  confirmedStartsAt: startsAt,
  confirmedEndsAt: startsAt,
  technicianId: 't1',
  ...over,
});

describe('OverviewService', () => {
  it('is empty for a company with nothing yet', async () => {
    const result = await summary();

    expect(result.hasEnquiries).toBe(false);
    expect(result.upcoming).toEqual([]);
    expect(result.activity).toEqual([]);
    expect(result.money.toCollect).toBe(0);
    expect(result.money.received.map((month) => month.amount)).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
    expect(Object.values(result.attention).flat()).toEqual([]);
  });

  it('lists unanswered enquiries and follows them to acceptance', async () => {
    const result = await summary({
      enquiries: [
        enquiry('new'),
        enquiry('replying', { status: 'responding' }),
        enquiry('won', { accepted: true, status: 'responding' }),
        // 23:00 on 31 December in Sri Lanka.
        enquiry('old', { createdAt: '2026-12-31T17:30:00Z' }),
      ],
      issued: [
        { deliveryId: 'won', status: 'superseded', total: '900.00' },
        { deliveryId: 'won', status: 'accepted', total: '800.00' },
        { deliveryId: 'replying', status: 'sent', total: '500.00' },
      ].map((offer) => ({
        ...offer,
        delivery: 'responding',
        customerName: offer.deliveryId,
        sentAt: '2026-12-20T03:00:00Z',
        validUntil: '2027-01-08T04:00:00Z',
      })),
    });

    expect(result.attention.enquiries.map((item) => item.id)).toEqual([
      'new',
      'old',
    ]);
    expect(result.pipeline).toEqual({
      enquiries: 4,
      quoted: 2,
      quotedValue: 1300,
      accepted: 1,
      acceptedValue: 800,
    });
    expect(result.awaitingReply).toEqual([
      {
        deliveryId: 'replying',
        customerName: 'replying',
        total: 500,
        daysLeft: 7,
      },
    ]);
    expect(result.districts).toEqual([
      { name: 'Colombo', enquiries: 4, accepted: 1 },
    ]);
  });

  it('lists the next visits in order and raises those with a problem', async () => {
    const result = await summary({
      technicians: [{ personId: 't1', name: 'Nimal', unread: false }],
      visits: [
        visit('afternoon', '2027-01-01T08:00:00Z'),
        visit('morning', '2027-01-01T03:30:00Z'),
        visit('thursday', '2027-01-07T03:30:00Z'),
        visit('done', '2027-01-01T03:00:00Z', { status: 'completed' }),
        visit('missed', '2026-12-28T03:30:00Z', {
          attention: ['outcome_due'],
        }),
      ],
    });

    expect(result.upcoming.map((item) => item.visitId)).toEqual([
      'morning',
      'afternoon',
      'thursday',
    ]);
    expect(result.upcoming[0]).toMatchObject({
      date: '2027-01-01',
      technicianName: 'Nimal',
    });
    expect(result.attention.visits).toMatchObject([
      { visitId: 'missed', problem: 'outcome_due' },
    ]);
  });

  it('counts jobs by stage and leaves out cancelled ones', async () => {
    const job = (id: string, over: object) => ({
      id,
      status: 'in_progress',
      currentKind: 'site_survey',
      delay: null,
      ...over,
    });
    const result = await summary({
      jobs: [
        job('a', { awaitingReview: true }),
        job('b', {
          status: 'delayed',
          currentKind: 'installation_work',
          delay: { reason: 'Rain' },
        }),
        job('c', { status: 'completed', currentKind: null }),
        job('d', { status: 'cancelled' }),
      ],
    });

    expect(result.jobs).toEqual({
      survey: 1,
      installation: 1,
      handover: 0,
      completed: 1,
    });
    expect(result.attention.reviews).toHaveLength(1);
    expect(result.attention.delayed).toMatchObject([{ reason: 'Rain' }]);
  });

  it('adds up money and asks only for what is payable now', async () => {
    const result = await summary({
      quotations: [
        quotation(),
        quotation({
          revisionId: 'r2',
          customerId: 'c2',
          total: '500.10',
          received: '0.00',
          workFinished: true,
          daysOverdue: 4,
        }),
      ],
      charges: [
        {
          visitId: 'v1',
          customerId: 'c2',
          customerName: 'Silva',
          amount: '100.20',
          received: '0.00',
          completedAt: '2026-12-22T04:00:00Z',
        },
      ],
      payments: [
        { amount: '100.00', paidOn: '2027-01-01' },
        { amount: '300.00', paidOn: '2026-12-15' },
        { amount: '999.00', paidOn: '2026-06-30' },
      ].map((payment) => ({
        ...payment,
        revisionId: 'r1',
        visitId: null,
        createdAt: `${payment.paidOn}T04:00:00Z`,
      })),
    });

    expect(result.money.toCollect).toBe(1200.3);
    expect(result.money.received.slice(-2)).toEqual([
      { month: '2026-12', amount: 300 },
      { month: '2027-01', amount: 100 },
    ]);
    expect(result.activity[0]).toMatchObject({
      kind: 'payment',
      customerName: 'Perera',
      amount: 100,
    });
    expect(result.attention.payments).toMatchObject([
      { customerId: 'c2', amount: 600.3, daysOverdue: 10 },
    ]);
  });
});
