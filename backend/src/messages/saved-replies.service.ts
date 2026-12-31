import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import * as schema from '../db/schema/index.js';
import { companies, supportSavedReplies } from '../db/schema/index.js';
import type { SavedReply } from './messages.schemas.js';

const MAX_REPLIES = 30;

const STARTING_REPLIES: SavedReply[] = [
  {
    title: 'Acknowledgement',
    body: 'Thank you for reporting this matter. Our team is reviewing it and will contact you shortly.',
  },
  {
    title: 'Safety instruction',
    body: 'For your safety, please do not touch the equipment. Switch off the system at the main isolator only if it is safe to do so. Our team will contact you as a priority.',
  },
  {
    title: 'Request for photographs',
    body: 'To assist our assessment, kindly send photographs of the inverter display and the affected equipment.',
  },
  {
    title: 'Visit arranged',
    body: 'A technician visit has been arranged to inspect your system. Please ensure that access to the equipment is available.',
  },
  {
    title: 'Issue resolved',
    body: 'The reported issue has been resolved. Should the problem recur, please reply to this message.',
  },
];

@Injectable()
export class SavedRepliesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async list(companyId: string) {
    await this.db.transaction(async (tx) => {
      // Only the request that flips the flag adds the starting replies.
      const [first] = await tx
        .update(companies)
        .set({ supportRepliesAdded: true })
        .where(
          and(
            eq(companies.id, companyId),
            eq(companies.supportRepliesAdded, false),
          ),
        )
        .returning({ id: companies.id });
      if (first) {
        await tx.insert(supportSavedReplies).values(
          STARTING_REPLIES.map((reply) => ({
            id: randomUUID(),
            companyId,
            ...reply,
          })),
        );
      }
    });
    return this.db
      .select({
        id: supportSavedReplies.id,
        title: supportSavedReplies.title,
        body: supportSavedReplies.body,
      })
      .from(supportSavedReplies)
      .where(eq(supportSavedReplies.companyId, companyId))
      .orderBy(asc(supportSavedReplies.createdAt), asc(supportSavedReplies.id));
  }

  async create(companyId: string, reply: SavedReply) {
    const existing = await this.db
      .select({ id: supportSavedReplies.id })
      .from(supportSavedReplies)
      .where(eq(supportSavedReplies.companyId, companyId));
    if (existing.length >= MAX_REPLIES) {
      throw new BusinessConflict(
        `At most ${MAX_REPLIES} saved replies can be kept.`,
      );
    }
    const id = randomUUID();
    await this.db
      .insert(supportSavedReplies)
      .values({ id, companyId, ...reply });
    return { id, ...reply };
  }

  private owned(companyId: string, id: string) {
    return and(
      eq(supportSavedReplies.id, id),
      eq(supportSavedReplies.companyId, companyId),
    );
  }

  async update(companyId: string, id: string, reply: SavedReply) {
    const [row] = await this.db
      .update(supportSavedReplies)
      .set(reply)
      .where(this.owned(companyId, id))
      .returning({ id: supportSavedReplies.id });
    if (!row) throw new NotFoundException();
    return { id, ...reply };
  }

  async remove(companyId: string, id: string) {
    const [row] = await this.db
      .delete(supportSavedReplies)
      .where(this.owned(companyId, id))
      .returning({ id: supportSavedReplies.id });
    if (!row) throw new NotFoundException();
  }
}
