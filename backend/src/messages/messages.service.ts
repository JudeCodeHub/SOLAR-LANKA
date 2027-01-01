import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { AssetCategory } from '../common/media-policy.js';
import type { LocalPrivateStorage } from '../common/private-storage.js';
import * as schema from '../db/schema/index.js';
import { officeEvent } from '../notifications/office-events.js';
import {
  appUsers,
  companyMemberships,
  conversations,
  installationMilestones,
  messages,
  siteVisitHelpers,
  siteVisits,
  user,
} from '../db/schema/index.js';
import { jobFacts } from './job-facts.js';
import { conversationFor, postMessage } from './post-message.js';
import type { ChatWith } from './post-message.js';

export type Upload = { content: Buffer; mimeType: string; name: string };

const SHOWN = 500;

@Injectable()
export class MessagesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /** Customers with a job here, or the company's technicians. */
  private async roster(companyId: string, kind: ChatWith['kind']) {
    if (kind === 'customer') {
      const jobs = await jobFacts(this.db, { companyId });
      return [
        ...new Map(
          jobs.map((job) => [job.customerId, job.customerName]),
        ).entries(),
      ].map(([personId, name]) => ({ personId, name }));
    }
    const rows = await this.db
      .select({ personId: appUsers.id, name: user.name })
      .from(companyMemberships)
      .innerJoin(appUsers, eq(appUsers.id, companyMemberships.userId))
      .leftJoin(user, eq(user.id, appUsers.clerkSubject))
      .where(
        and(
          eq(companyMemberships.companyId, companyId),
          eq(companyMemberships.role, 'technician'),
          eq(companyMemberships.status, 'active'),
        ),
      );
    return rows.map((row) => ({ ...row, name: row.name ?? 'Technician' }));
  }

  /** Someone this company may talk to, or nothing is found. */
  private async chatWith(
    companyId: string,
    personId: string,
  ): Promise<ChatWith & { name: string }> {
    for (const kind of ['customer', 'technician'] as const) {
      const found = (await this.roster(companyId, kind)).find(
        (person) => person.personId === personId,
      );
      if (found) return { companyId, kind, ...found };
    }
    throw new NotFoundException();
  }

  /** Chats holding something from the other side that staff have not seen. */
  private unreadChats(companyId: string) {
    return this.db
      .selectDistinct({ personId: conversations.personId })
      .from(conversations)
      .innerJoin(messages, eq(messages.conversationId, conversations.id))
      .where(
        and(
          eq(conversations.companyId, companyId),
          eq(messages.sender, 'person'),
          or(
            sql`${conversations.staffReadAt} is null`,
            gt(messages.createdAt, conversations.staffReadAt),
          ),
        ),
      );
  }

  async unread(companyId: string) {
    return { unread: (await this.unreadChats(companyId)).length > 0 };
  }

  async people(companyId: string, kind: ChatWith['kind']) {
    const roster = await this.roster(companyId, kind);
    const latest = await this.db
      .selectDistinctOn([conversations.personId], {
        personId: conversations.personId,
        body: messages.body,
        fileName: messages.fileName,
        createdAt: messages.createdAt,
      })
      .from(conversations)
      .innerJoin(messages, eq(messages.conversationId, conversations.id))
      .where(eq(conversations.companyId, companyId))
      .orderBy(conversations.personId, desc(messages.createdAt));
    const unread = new Set(
      (await this.unreadChats(companyId)).map((row) => row.personId),
    );
    return roster
      .map((person) => {
        const last = latest.find((row) => row.personId === person.personId);
        return {
          ...person,
          lastMessage: last ? last.body || last.fileName : null,
          lastAt: last?.createdAt ?? null,
          unread: unread.has(person.personId),
        };
      })
      .sort(
        (a, b) =>
          (b.lastAt ? Date.parse(b.lastAt) : 0) -
            (a.lastAt ? Date.parse(a.lastAt) : 0) ||
          a.name.localeCompare(b.name),
      );
  }

  private async history(conversationId: string) {
    const rows = await this.db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(SHOWN);
    return rows.reverse().map((row) => ({
      id: row.id,
      sender: row.sender,
      body: row.body,
      fileName: row.fileName,
      fileType: row.fileType,
      createdAt: row.createdAt,
    }));
  }

  /** The person's chat and the work it is about. Opening it marks it read. */
  async thread(companyId: string, personId: string) {
    const who = await this.chatWith(companyId, personId);
    const conversation = await conversationFor(this.db, {
      companyId,
      personId,
      kind: who.kind,
    });
    const history = await this.history(conversation.id);
    await this.db
      .update(conversations)
      .set({ staffReadAt: sql`clock_timestamp()` })
      .where(eq(conversations.id, conversation.id));
    return {
      personId,
      name: who.name,
      kind: who.kind,
      messages: history,
      ...(who.kind === 'customer'
        ? { jobs: await this.customerJobs(companyId, personId), visits: [] }
        : {
            jobs: [],
            visits: await this.technicianVisits(companyId, personId),
          }),
    };
  }

  private async customerJobs(companyId: string, customerId: string) {
    const jobs = await jobFacts(this.db, { companyId, customerId });
    const ids = jobs.map((job) => job.installationId);
    if (!ids.length) return [];
    const steps = await this.db
      .select()
      .from(installationMilestones)
      .where(inArray(installationMilestones.installationId, ids))
      .orderBy(asc(installationMilestones.position));
    const booked = await this.db
      .select()
      .from(siteVisits)
      .where(
        and(
          inArray(siteVisits.installationId, ids),
          eq(siteVisits.status, 'confirmed'),
        ),
      )
      .orderBy(asc(siteVisits.confirmedStartsAt));
    return jobs.map((job) => {
      const visit = booked.find(
        (item) => item.installationId === job.installationId,
      );
      return {
        installationId: job.installationId,
        district: job.district,
        cancelled: job.cancelledAt !== null,
        currentKind:
          steps.find(
            (step) =>
              step.installationId === job.installationId &&
              step.status !== 'completed',
          )?.kind ?? null,
        nextVisit: visit
          ? {
              startsAt: visit.confirmedStartsAt!,
              endsAt: visit.confirmedEndsAt!,
              purpose: visit.purpose,
              includesInstallation: visit.includesInstallation,
            }
          : null,
      };
    });
  }

  private async technicianVisits(companyId: string, technicianId: string) {
    const helping = this.db
      .select({ id: siteVisitHelpers.visitId })
      .from(siteVisitHelpers)
      .where(eq(siteVisitHelpers.technicianId, technicianId));
    const rows = await this.db
      .select()
      .from(siteVisits)
      .where(
        and(
          eq(siteVisits.status, 'confirmed'),
          or(
            eq(siteVisits.technicianId, technicianId),
            inArray(siteVisits.id, helping),
          ),
        ),
      )
      .orderBy(asc(siteVisits.confirmedStartsAt));
    if (!rows.length) return [];
    const jobs = await jobFacts(this.db, {
      companyId,
      installationIds: rows.map((row) => row.installationId),
    });
    return rows.flatMap((visit) => {
      const job = jobs.find(
        (item) => item.installationId === visit.installationId,
      );
      if (!job) return [];
      return {
        installationId: visit.installationId,
        customerName: job.customerName,
        startsAt: visit.confirmedStartsAt!,
        endsAt: visit.confirmedEndsAt!,
        purpose: visit.purpose,
        includesInstallation: visit.includesInstallation,
        lead: visit.technicianId === technicianId,
      };
    });
  }

  private async add(
    who: ChatWith,
    sender: 'staff' | 'person',
    senderId: string,
    text: string,
    file: Upload | null,
    storage: LocalPrivateStorage,
  ) {
    const body = text.trim();
    if (!body && !file) throw new BusinessConflict('Write a message first.');
    let fileId: string | null = null;
    if (file) {
      try {
        fileId = storage.save({
          category: AssetCategory.MESSAGE_ATTACHMENT,
          content: file.content,
          mimeType: file.mimeType,
        });
      } catch {
        throw new BusinessConflict(
          'Attach a JPG, PNG, WEBP or PDF file of up to 8 MB.',
        );
      }
    }
    try {
      await postMessage(this.db, who, {
        sender,
        senderId,
        body,
        fileId,
        fileType: file?.mimeType ?? null,
        fileName: file?.name.slice(0, 200) ?? null,
      });
      if (sender === 'person') {
        const { id } = await conversationFor(this.db, who);
        // One email an hour for each chat, however many messages arrive.
        await officeEvent(this.db, {
          type: 'message.received',
          companyId: who.companyId,
          aggregateId: id,
          actorId: senderId,
          key: `${id}:${new Date().toISOString().slice(0, 13)}`,
        });
      }
    } catch (error) {
      if (fileId) storage.delete(fileId);
      throw error;
    }
  }

  async send(
    companyId: string,
    personId: string,
    actorId: string,
    text: string,
    file: Upload | null,
    storage: LocalPrivateStorage,
  ) {
    const { kind } = await this.chatWith(companyId, personId);
    await this.add(
      { companyId, personId, kind },
      'staff',
      actorId,
      text,
      file,
      storage,
    );
    return this.thread(companyId, personId);
  }

  async attachment(
    companyId: string,
    personId: string,
    messageId: string,
    storage: LocalPrivateStorage,
  ) {
    const [row] = await this.db
      .select({ message: messages })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(
        and(
          eq(messages.id, messageId),
          eq(conversations.companyId, companyId),
          eq(conversations.personId, personId),
        ),
      );
    const message = row?.message;
    if (!message?.fileId) throw new NotFoundException();
    let content: Buffer;
    try {
      content = storage.read(message.fileId);
    } catch {
      throw new NotFoundException();
    }
    return { content, mimeType: message.fileType! };
  }

  // ---- the customer and technician apps: their own chat with one company ----

  async myMessages(companyId: string, userId: string) {
    const { kind } = await this.chatWith(companyId, userId);
    const conversation = await conversationFor(this.db, {
      companyId,
      personId: userId,
      kind,
    });
    return this.history(conversation.id);
  }

  async myMessage(
    companyId: string,
    userId: string,
    text: string,
    file: Upload | null,
    storage: LocalPrivateStorage,
  ) {
    const { kind } = await this.chatWith(companyId, userId);
    await this.add(
      { companyId, personId: userId, kind },
      'person',
      userId,
      text,
      file,
      storage,
    );
    return this.myMessages(companyId, userId);
  }
}
