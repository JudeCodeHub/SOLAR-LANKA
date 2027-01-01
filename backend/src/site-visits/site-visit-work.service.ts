import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AssetCategory, Visibility } from '../common/media-policy.js';
import type { LocalPrivateStorage } from '../common/private-storage.js';
import * as schema from '../db/schema/index.js';
import {
  companyMemberships,
  installations,
  mediaAssets,
  quotationRequests,
  quotationRevisions,
  quotations,
  requestDeliveries,
  siteVisitEvents,
  siteVisitEvidence,
  siteVisitHelpers,
  siteVisitNotes,
  siteVisits,
} from '../db/schema/index.js';
import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { imageType } from '../installations/installations.service.js';
import { installationForScope } from '../installations/installation-scope.js';
import type { Tx } from '../installations/installation-scope.js';
import type { CompleteBody, NoteBody } from './site-visit-work.schemas.js';
import { officeEvent } from '../notifications/office-events.js';

const EVIDENCE_CATEGORY = AssetCategory.INSTALLATION_EVIDENCE;
const MAX_EVIDENCE = 10;

type SiteVisitRow = typeof siteVisits.$inferSelect;

/** Ported from the FastAPI backend's `app/api/routes/site_visit_work.py`. */
@Injectable()
export class SiteVisitWorkService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /** The owning company and the district; nothing else about the customer's request. */
  private async installationFacts(
    tx: Tx,
    installationId: string,
  ): Promise<{ companyId: string; district: string | null }> {
    const [row] = await tx
      .select({
        companyId: requestDeliveries.companyId,
        requirements: quotationRequests.requirements,
      })
      .from(installations)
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
      .where(eq(installations.id, installationId));
    const requirements = row!.requirements as unknown;
    const district =
      requirements && typeof requirements === 'object'
        ? (requirements as Record<string, unknown>).district
        : null;
    return {
      companyId: row!.companyId,
      district: typeof district === 'string' ? district : null,
    };
  }

  private async isActiveTechnician(
    tx: Tx,
    userId: string,
    companyId: string,
  ): Promise<boolean> {
    const [row] = await tx
      .select({ id: companyMemberships.id })
      .from(companyMemberships)
      .where(
        and(
          eq(companyMemberships.userId, userId),
          eq(companyMemberships.companyId, companyId),
          eq(companyMemberships.status, 'active'),
          eq(companyMemberships.role, 'technician'),
        ),
      );
    return row !== undefined;
  }

  /** Visits this technician leads or helps on. */
  private goingTo(tx: Tx, userId: string) {
    return or(
      eq(siteVisits.technicianId, userId),
      inArray(
        siteVisits.id,
        tx
          .select({ id: siteVisitHelpers.visitId })
          .from(siteVisitHelpers)
          .where(eq(siteVisitHelpers.technicianId, userId)),
      ),
    );
  }

  /** The visit this technician is booked for, while they still work for the company. */
  private async lookupMyVisit(
    tx: Tx,
    userId: string,
    visitId: string,
  ): Promise<SiteVisitRow> {
    const [visit] = await tx
      .select()
      .from(siteVisits)
      .where(and(eq(siteVisits.id, visitId), this.goingTo(tx, userId)));
    if (
      !visit ||
      (visit.status !== 'confirmed' && visit.status !== 'completed')
    ) {
      throw new NotFoundException();
    }
    const { companyId } = await this.installationFacts(
      tx,
      visit.installationId,
    );
    if (!(await this.isActiveTechnician(tx, userId, companyId))) {
      throw new NotFoundException();
    }
    return visit;
  }

  private async work(tx: Tx, visit: SiteVisitRow, showActors: boolean) {
    const { district } = await this.installationFacts(tx, visit.installationId);
    const notes = await tx
      .select()
      .from(siteVisitNotes)
      .where(eq(siteVisitNotes.visitId, visit.id))
      .orderBy(desc(siteVisitNotes.createdAt), desc(siteVisitNotes.id));
    const evidence = await tx
      .select()
      .from(siteVisitEvidence)
      .where(eq(siteVisitEvidence.visitId, visit.id))
      .orderBy(asc(siteVisitEvidence.createdAt), asc(siteVisitEvidence.id));
    const events = await tx
      .select()
      .from(siteVisitEvents)
      .where(eq(siteVisitEvents.visitId, visit.id))
      .orderBy(asc(siteVisitEvents.createdAt), asc(siteVisitEvents.id));
    return {
      id: visit.id,
      installationId: visit.installationId,
      district,
      status: visit.status,
      timezone: visit.timezone,
      customerNote: visit.note,
      confirmedStartsAt: visit.confirmedStartsAt,
      confirmedEndsAt: visit.confirmedEndsAt,
      completedAt: visit.completedAt,
      completedBy: visit.completedBy,
      completionSummary: visit.completionSummary,
      purpose: visit.purpose,
      outcome: visit.outcome,
      notes: notes.map((note) => ({
        id: note.id,
        actorId: note.actorId,
        body: note.body,
        createdAt: note.createdAt,
      })),
      evidence: evidence.map((item) => ({
        assetId: item.assetId,
        actorId: item.actorId,
        createdAt: item.createdAt,
      })),
      history: events.map((event) => ({
        action: event.action,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        reason: event.reason,
        createdAt: event.createdAt,
        // The customer's identity is never shown to the company's field staff.
        actorId:
          showActors && event.actorId !== visit.requestedBy
            ? event.actorId
            : null,
      })),
    };
  }

  private async complete(
    tx: Tx,
    visit: SiteVisitRow,
    actorId: string,
    {
      summary,
      outcome,
      charge = null,
    }: CompleteBody & { charge?: number | null },
  ): Promise<void> {
    if (visit.status !== 'confirmed') {
      throw new BusinessConflict(
        `This visit is ${visit.status.replaceAll('_', ' ')}, so it cannot be completed.`,
      );
    }
    if (
      !visit.confirmedStartsAt ||
      new Date(visit.confirmedStartsAt).getTime() > Date.now()
    ) {
      throw new BusinessConflict(
        'The visit has not started yet, so it cannot be completed.',
      );
    }
    const text = summary.trim();
    if (!text) {
      throw new BusinessConflict(
        'Say what was done: a completed visit needs a summary.',
      );
    }
    // A step visit is completed by approving its photographs.
    if (outcome === 'completed' && visit.purpose !== 'repair') {
      throw new BusinessConflict(
        'This visit is completed by approving its photographs.',
      );
    }
    if (
      charge !== null &&
      (visit.purpose !== 'repair' || outcome !== 'completed')
    ) {
      throw new BusinessConflict(
        'Only a completed service visit can be charged.',
      );
    }
    const before = visit.status;
    await tx
      .update(siteVisits)
      .set({
        charge: charge?.toFixed(2) ?? null,
        status: 'completed',
        completedAt: new Date().toISOString(),
        completedBy: actorId,
        completionSummary: text,
        outcome,
      })
      .where(eq(siteVisits.id, visit.id));
    await tx.insert(siteVisitEvents).values({
      id: randomUUID(),
      visitId: visit.id,
      actorId,
      action: 'completed',
      fromStatus: before,
      toStatus: 'completed',
      reason: text,
    });
  }

  private async addNote(
    tx: Tx,
    visit: SiteVisitRow,
    actorId: string,
    body: string,
  ) {
    if (visit.status !== 'confirmed' && visit.status !== 'completed') {
      throw new BusinessConflict(
        'Notes can be added once a visit is confirmed.',
      );
    }
    const text = body.trim();
    if (!text) throw new BusinessConflict('Write the note first.');
    const id = randomUUID();
    await tx
      .insert(siteVisitNotes)
      .values({ id, visitId: visit.id, actorId, body: text });
    const [note] = await tx
      .select()
      .from(siteVisitNotes)
      .where(eq(siteVisitNotes.id, id));
    return {
      id: note!.id,
      actorId: note!.actorId,
      body: note!.body,
      createdAt: note!.createdAt,
    };
  }

  private async readEvidence(
    tx: Tx,
    visit: SiteVisitRow,
    assetId: string,
    storage: LocalPrivateStorage,
  ) {
    const [asset] = await tx
      .select({
        id: mediaAssets.id,
        providerFileId: mediaAssets.providerFileId,
      })
      .from(mediaAssets)
      .innerJoin(
        siteVisitEvidence,
        eq(siteVisitEvidence.assetId, mediaAssets.id),
      )
      .where(
        and(
          eq(mediaAssets.id, assetId),
          eq(siteVisitEvidence.visitId, visit.id),
          eq(mediaAssets.visibility, Visibility.PRIVATE),
          eq(mediaAssets.provider, 'local_private'),
        ),
      );
    if (!asset) throw new NotFoundException();
    let content: Buffer;
    try {
      content = storage.read(asset.providerFileId);
    } catch {
      throw new NotFoundException();
    }
    const type = imageType(content);
    if (!type) throw new NotFoundException();
    return { content, mimeType: type.mime, extension: type.extension };
  }

  // ---- the assigned technician ----

  async myVisits(userId: string) {
    const visits = await this.db
      .select()
      .from(siteVisits)
      .where(
        and(
          this.goingTo(this.db, userId),
          inArray(siteVisits.status, ['confirmed', 'completed']),
        ),
      )
      .orderBy(asc(siteVisits.confirmedStartsAt), asc(siteVisits.id));
    const mine = [];
    for (const visit of visits) {
      const { companyId, district } = await this.installationFacts(
        this.db,
        visit.installationId,
      );
      if (await this.isActiveTechnician(this.db, userId, companyId)) {
        mine.push({
          id: visit.id,
          installationId: visit.installationId,
          district,
          status: visit.status,
          confirmedStartsAt: visit.confirmedStartsAt,
          confirmedEndsAt: visit.confirmedEndsAt,
        });
      }
    }
    return mine;
  }

  async myVisit(userId: string, visitId: string) {
    const visit = await this.lookupMyVisit(this.db, userId, visitId);
    return this.work(this.db, visit, true);
  }

  async technicianComplete(
    userId: string,
    visitId: string,
    body: CompleteBody,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.lockedMyVisit(tx, userId, visitId);
      await this.complete(tx, visit, userId, body);
      // Only a technician's report is news to the office.
      const { companyId } = await this.installationFacts(
        tx,
        visit.installationId,
      );
      await officeEvent(tx, {
        type: 'site_visit.completed',
        companyId,
        aggregateId: visit.id,
        actorId: userId,
        key: visit.id,
      });
      const [updated] = await tx
        .select()
        .from(siteVisits)
        .where(eq(siteVisits.id, visit.id));
      return this.work(tx, updated!, true);
    });
  }

  async technicianNote(userId: string, visitId: string, body: NoteBody) {
    const visit = await this.lookupMyVisit(this.db, userId, visitId);
    return this.addNote(this.db, visit, userId, body.body);
  }

  async technicianUpload(
    userId: string,
    visitId: string,
    file: { content: Buffer; mimeType: string },
    storage: LocalPrivateStorage,
  ) {
    const visit = await this.lookupMyVisit(this.db, userId, visitId);
    await this.ensureRoom(visit.id);
    return this.uploadEvidence(visit, userId, file, storage);
  }

  private async uploadEvidence(
    visit: SiteVisitRow,
    actorId: string,
    file: { content: Buffer; mimeType: string },
    storage: LocalPrivateStorage,
  ) {
    let fileId: string;
    try {
      fileId = storage.save({
        category: EVIDENCE_CATEGORY,
        content: file.content,
        mimeType: file.mimeType,
      });
    } catch {
      throw new BusinessConflict('Unsupported evidence file');
    }
    try {
      return await this.db.transaction(async (tx) => {
        const assetId = randomUUID();
        await tx.insert(mediaAssets).values({
          id: assetId,
          provider: 'local_private',
          providerFileId: fileId,
          ownerUserId: actorId,
          category: EVIDENCE_CATEGORY,
          parentKind: 'installation',
          parentId: visit.installationId,
          visibility: Visibility.PRIVATE,
        });
        const linkId = randomUUID();
        await tx.insert(siteVisitEvidence).values({
          id: linkId,
          visitId: visit.id,
          assetId,
          actorId,
        });
        const [link] = await tx
          .select()
          .from(siteVisitEvidence)
          .where(eq(siteVisitEvidence.id, linkId));
        return {
          assetId,
          actorId,
          createdAt: link!.createdAt,
        };
      });
    } catch (error) {
      storage.delete(fileId);
      throw error;
    }
  }

  async technicianDownload(
    userId: string,
    visitId: string,
    assetId: string,
    storage: LocalPrivateStorage,
  ) {
    const visit = await this.lookupMyVisit(this.db, userId, visitId);
    return this.readEvidence(this.db, visit, assetId, storage);
  }

  private async lockedMyVisit(tx: Tx, userId: string, visitId: string) {
    const visit = await this.lookupMyVisit(tx, userId, visitId);
    const [locked] = await tx
      .select()
      .from(siteVisits)
      .where(eq(siteVisits.id, visit.id))
      .for('update');
    return locked!;
  }

  // ---- company staff ----

  private async ensureRoom(visitId: string): Promise<void> {
    const existing = await this.db
      .select({ id: siteVisitEvidence.id })
      .from(siteVisitEvidence)
      .where(eq(siteVisitEvidence.visitId, visitId));
    if (existing.length >= MAX_EVIDENCE) {
      throw new BusinessConflict(
        `A visit can have at most ${MAX_EVIDENCE} photographs.`,
      );
    }
  }

  private async companyVisit(
    tx: Tx,
    installationId: string,
    companyId: string,
    visitId: string,
  ): Promise<SiteVisitRow> {
    await installationForScope(tx, installationId, { companyId });
    const [visit] = await tx
      .select()
      .from(siteVisits)
      .where(
        and(
          eq(siteVisits.id, visitId),
          eq(siteVisits.installationId, installationId),
        ),
      )
      .for('update');
    if (!visit) throw new NotFoundException();
    return visit;
  }

  async companyWork(
    installationId: string,
    visitId: string,
    companyId: string,
  ) {
    const visit = await this.companyVisit(
      this.db,
      installationId,
      companyId,
      visitId,
    );
    return this.work(this.db, visit, true);
  }

  async companyComplete(
    installationId: string,
    visitId: string,
    companyId: string,
    actorId: string,
    body: CompleteBody,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.companyVisit(
        tx,
        installationId,
        companyId,
        visitId,
      );
      await this.complete(tx, visit, actorId, body);
      const [updated] = await tx
        .select()
        .from(siteVisits)
        .where(eq(siteVisits.id, visit.id));
      return this.work(tx, updated!, true);
    });
  }

  async companyNote(
    installationId: string,
    visitId: string,
    companyId: string,
    actorId: string,
    body: NoteBody,
  ) {
    return this.db.transaction(async (tx) => {
      const visit = await this.companyVisit(
        tx,
        installationId,
        companyId,
        visitId,
      );
      return this.addNote(tx, visit, actorId, body.body);
    });
  }

  async companyDownload(
    installationId: string,
    visitId: string,
    companyId: string,
    assetId: string,
    storage: LocalPrivateStorage,
  ) {
    const visit = await this.companyVisit(
      this.db,
      installationId,
      companyId,
      visitId,
    );
    return this.readEvidence(this.db, visit, assetId, storage);
  }

  // ---- the customer: the outcome and a history without names ----

  /** The visit's outcome and history. Working notes, photos and names stay with the company. */
  async customerHistory(
    installationId: string,
    visitId: string,
    customerId: string,
  ) {
    await installationForScope(this.db, installationId, { customerId });
    const [visit] = await this.db
      .select()
      .from(siteVisits)
      .where(
        and(
          eq(siteVisits.id, visitId),
          eq(siteVisits.installationId, installationId),
        ),
      )
      .for('update');
    if (!visit) throw new NotFoundException();
    const full = await this.work(this.db, visit, false);
    return { ...full, notes: [], evidence: [], completedBy: null };
  }
}
