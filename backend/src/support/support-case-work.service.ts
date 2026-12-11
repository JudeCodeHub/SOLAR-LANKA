import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { LocalPrivateStorage } from '../common/private-storage.js';
import { pgError } from '../common/pg-error.js';
import * as schema from '../db/schema/index.js';
import {
  companyMemberships,
  outboxEvents,
  products,
  supportCaseAssignments,
  supportCaseAttachments,
  supportCases,
  supportCaseUpdates,
} from '../db/schema/index.js';
import { eligibleTechnician } from '../technicians/technicians.service.js';
import type { Tx } from '../installations/installation-scope.js';
import {
  companyCase,
  ownedCase,
  readAttachment,
  viewCase,
} from './support-cases.service.js';
import type { SupportCaseRow } from './support-cases.service.js';
import { canMove, needsReason } from './support-states.js';
import type { SupportRole } from './support-states.js';
import type {
  AssignmentCreate,
  StatusChange,
  UpdateCreate,
} from './support-cases.schemas.js';

type SupportCaseUpdateRow = typeof supportCaseUpdates.$inferSelect;
type UpdateFields = {
  kind: 'message' | 'status' | 'assigned' | 'unassigned';
  body?: string | null;
  shared: boolean;
  fromStatus?: string | null;
  toStatus?: string | null;
  subjectId?: string | null;
};

function updateView(row: SupportCaseUpdateRow, companySide: boolean) {
  return {
    id: row.id,
    kind: row.kind,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    body: row.body,
    shared: row.shared,
    createdAt: row.createdAt,
    actorRole: companySide ? row.actorRole : null,
    actorId: companySide && row.actorRole !== 'customer' ? row.actorId : null,
    subjectId: companySide ? row.subjectId : null,
  };
}

/** Ported from the FastAPI backend's `app/api/routes/support_work.py`. */
@Injectable()
export class SupportCaseWorkService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  private async updates(tx: Tx, caseId: string, companySide: boolean) {
    const conditions = [eq(supportCaseUpdates.caseId, caseId)];
    if (!companySide) conditions.push(eq(supportCaseUpdates.shared, true));
    const rows = await tx
      .select()
      .from(supportCaseUpdates)
      .where(and(...conditions))
      .orderBy(asc(supportCaseUpdates.createdAt), asc(supportCaseUpdates.id));
    return rows.map((row) => updateView(row, companySide));
  }

  /** The update a retried request already made, so a replay changes nothing. */
  private async previous(
    tx: Tx,
    caseId: string,
    actorId: string,
    key: string | null,
  ): Promise<SupportCaseUpdateRow | null> {
    if (key === null) return null;
    const [row] = await tx
      .select()
      .from(supportCaseUpdates)
      .where(
        and(
          eq(supportCaseUpdates.caseId, caseId),
          eq(supportCaseUpdates.actorId, actorId),
          eq(supportCaseUpdates.idempotencyKey, key),
        ),
      );
    return row ?? null;
  }

  /** Write the update and its outbox event together, so notifications follow exactly once. */
  private async record(
    tx: Tx,
    caseId: string,
    actorId: string,
    role: SupportRole | 'technician',
    key: string | null,
    fields: UpdateFields,
  ): Promise<SupportCaseUpdateRow> {
    const id = randomUUID();
    await tx.insert(supportCaseUpdates).values({
      id,
      caseId,
      actorId,
      actorRole: role,
      idempotencyKey: key,
      kind: fields.kind,
      body: fields.body ?? null,
      shared: fields.shared,
      fromStatus: fields.fromStatus ?? null,
      toStatus: fields.toStatus ?? null,
      subjectId: fields.subjectId ?? null,
    });
    await tx.insert(outboxEvents).values({
      id: randomUUID(),
      eventKey: `support.case_updated:${id}`,
      eventType: 'support.case_updated',
      aggregateKind: 'support_case',
      aggregateId: caseId,
      payload: { version: 1, caseId, updateId: id },
    });
    const [row] = await tx
      .select()
      .from(supportCaseUpdates)
      .where(eq(supportCaseUpdates.id, id));
    return row!;
  }

  private async message(
    tx: Tx,
    caseId: string,
    actorId: string,
    role: SupportRole | 'technician',
    key: string | null,
    text: string,
    shared: boolean,
  ) {
    return this.record(tx, caseId, actorId, role, key, {
      kind: 'message',
      body: text,
      shared,
    });
  }

  /** Run a write; a retry with the same key (even a simultaneous one) returns the first result. */
  private async guarded(
    tx: Tx,
    caseId: string,
    actorId: string,
    key: string | null,
    write: (tx: Tx) => Promise<SupportCaseUpdateRow>,
  ): Promise<{ row: SupportCaseUpdateRow; created: boolean }> {
    const earlier = await this.previous(tx, caseId, actorId, key);
    if (earlier) return { row: earlier, created: false };
    try {
      const row = await tx.transaction((tx2) => write(tx2));
      return { row, created: true };
    } catch (error) {
      // A concurrent twin won the race for the same key.
      if (pgError(error)?.code === '23505') {
        const winner = await this.previous(tx, caseId, actorId, key);
        if (winner) return { row: winner, created: false };
      }
      throw error;
    }
  }

  private async locked(tx: Tx, caseId: string): Promise<SupportCaseRow> {
    const [row] = await tx
      .select()
      .from(supportCases)
      .where(eq(supportCases.id, caseId))
      .for('update');
    return row!;
  }

  private async changeStatus(
    tx: Tx,
    caseRow: SupportCaseRow,
    actorId: string,
    role: SupportRole,
    body: StatusChange,
    key: string | null,
  ) {
    const text = body.body?.trim() || null;
    if (!canMove(role, caseRow.status, body.to)) {
      throw new ConflictException(
        `A support request that is ${caseRow.status.replaceAll('_', ' ')} cannot move to ` +
          `${body.to.replaceAll('_', ' ')}.`,
      );
    }
    if (needsReason(role, caseRow.status, body.to) && !text) {
      throw new ConflictException(
        'Say why the request is being closed without a resolution.',
      );
    }
    const before = caseRow.status;
    await tx
      .update(supportCases)
      .set({ status: body.to })
      .where(eq(supportCases.id, caseRow.id));
    return this.record(tx, caseRow.id, actorId, role, key, {
      kind: 'status',
      fromStatus: before,
      toStatus: body.to,
      body: text,
      shared: true,
    });
  }

  // ---- the customer ----

  async customerUpdates(customerId: string, caseId: string) {
    const supportCase = await ownedCase(this.db, customerId, caseId);
    return this.updates(this.db, supportCase.id, false);
  }

  async customerMessage(
    customerId: string,
    caseId: string,
    key: string | null,
    body: UpdateCreate,
  ) {
    return this.db.transaction(async (tx) => {
      const supportCase = await ownedCase(tx, customerId, caseId, true);
      if (supportCase.status === 'closed') {
        throw new ConflictException('This support request is closed.');
      }
      const { row, created } = await this.guarded(
        tx,
        supportCase.id,
        customerId,
        key,
        (tx2) =>
          this.message(
            tx2,
            supportCase.id,
            customerId,
            'customer',
            key,
            body.body,
            true,
          ),
      );
      return { view: updateView(row, false), created };
    });
  }

  async customerStatus(
    customerId: string,
    caseId: string,
    key: string | null,
    body: StatusChange,
  ) {
    return this.db.transaction(async (tx) => {
      const supportCase = await ownedCase(tx, customerId, caseId, true);
      if ((await this.previous(tx, supportCase.id, customerId, key)) === null) {
        await this.guarded(tx, supportCase.id, customerId, key, (tx2) =>
          this.changeStatus(
            tx2,
            supportCase,
            customerId,
            'customer',
            body,
            key,
          ),
        );
      }
      const [updated] = await tx
        .select()
        .from(supportCases)
        .where(eq(supportCases.id, supportCase.id));
      return viewCase(tx, updated!);
    });
  }

  // ---- the installing company ----

  async companyUpdates(companyId: string, caseId: string) {
    const supportCase = await companyCase(this.db, companyId, caseId);
    return this.updates(this.db, supportCase.id, true);
  }

  async companyMessage(
    companyId: string,
    caseId: string,
    actorId: string,
    key: string | null,
    body: UpdateCreate,
  ) {
    return this.db.transaction(async (tx) => {
      const scoped = await companyCase(tx, companyId, caseId);
      const supportCase = await this.locked(tx, scoped.id);
      if (supportCase.status === 'closed') {
        throw new ConflictException('This support request is closed.');
      }
      const { row, created } = await this.guarded(
        tx,
        supportCase.id,
        actorId,
        key,
        (tx2) =>
          this.message(
            tx2,
            supportCase.id,
            actorId,
            'staff',
            key,
            body.body,
            body.shared,
          ),
      );
      return { view: updateView(row, true), created };
    });
  }

  async companyStatus(
    companyId: string,
    caseId: string,
    actorId: string,
    key: string | null,
    body: StatusChange,
  ) {
    return this.db.transaction(async (tx) => {
      const scoped = await companyCase(tx, companyId, caseId);
      const supportCase = await this.locked(tx, scoped.id);
      if ((await this.previous(tx, supportCase.id, actorId, key)) === null) {
        await this.guarded(tx, supportCase.id, actorId, key, (tx2) =>
          this.changeStatus(tx2, supportCase, actorId, 'staff', body, key),
        );
      }
      const [updated] = await tx
        .select()
        .from(supportCases)
        .where(eq(supportCases.id, supportCase.id));
      return viewCase(tx, updated!);
    });
  }

  async companyAssignments(companyId: string, caseId: string) {
    const supportCase = await companyCase(this.db, companyId, caseId);
    const rows = await this.db
      .select({ technicianId: supportCaseAssignments.technicianId })
      .from(supportCaseAssignments)
      .where(eq(supportCaseAssignments.caseId, supportCase.id))
      .orderBy(
        asc(supportCaseAssignments.createdAt),
        asc(supportCaseAssignments.id),
      );
    return rows.map((row) => row.technicianId);
  }

  async assign(
    companyId: string,
    caseId: string,
    actorId: string,
    key: string | null,
    body: AssignmentCreate,
  ) {
    return this.db.transaction(async (tx) => {
      const scoped = await companyCase(tx, companyId, caseId);
      const supportCase = await this.locked(tx, scoped.id);
      if (supportCase.status === 'closed') {
        throw new ConflictException('This support request is closed.');
      }
      const earlier = await this.previous(tx, supportCase.id, actorId, key);
      if (earlier) return { view: updateView(earlier, true), created: false };
      const technician = await eligibleTechnician(tx, companyId, body.userId);
      const [exists] = await tx
        .select({ id: supportCaseAssignments.id })
        .from(supportCaseAssignments)
        .where(
          and(
            eq(supportCaseAssignments.caseId, supportCase.id),
            eq(supportCaseAssignments.technicianId, technician.id),
          ),
        );
      if (exists) {
        throw new ConflictException(
          'This technician is already assigned to the support request.',
        );
      }
      await tx.insert(supportCaseAssignments).values({
        id: randomUUID(),
        caseId: supportCase.id,
        technicianId: technician.id,
        assignedBy: actorId,
      });
      const row = await this.record(tx, supportCase.id, actorId, 'staff', key, {
        kind: 'assigned',
        subjectId: technician.id,
        shared: false,
      });
      return { view: updateView(row, true), created: true };
    });
  }

  async unassign(
    companyId: string,
    caseId: string,
    technicianId: string,
    actorId: string,
  ) {
    return this.db.transaction(async (tx) => {
      const scoped = await companyCase(tx, companyId, caseId);
      const supportCase = await this.locked(tx, scoped.id);
      const [row] = await tx
        .select()
        .from(supportCaseAssignments)
        .where(
          and(
            eq(supportCaseAssignments.caseId, supportCase.id),
            eq(supportCaseAssignments.technicianId, technicianId),
          ),
        );
      if (!row) throw new NotFoundException();
      await tx
        .delete(supportCaseAssignments)
        .where(eq(supportCaseAssignments.id, row.id));
      const update = await this.record(
        tx,
        supportCase.id,
        actorId,
        'staff',
        null,
        {
          kind: 'unassigned',
          subjectId: technicianId,
          shared: false,
        },
      );
      return updateView(update, true);
    });
  }

  // ---- the assigned technician ----

  /** Cases assigned to this person while they still hold an active technician role there. */
  private async assigned(
    userId: string,
    caseId?: string,
  ): Promise<SupportCaseRow[]> {
    const conditions = [
      eq(supportCaseAssignments.technicianId, userId),
      eq(companyMemberships.status, 'active'),
      eq(companyMemberships.role, 'technician'),
    ];
    if (caseId !== undefined) conditions.push(eq(supportCases.id, caseId));
    return this.db
      .select({
        id: supportCases.id,
        customerId: supportCases.customerId,
        companyId: supportCases.companyId,
        installationId: supportCases.installationId,
        productId: supportCases.productId,
        symptom: supportCases.symptom,
        observedCode: supportCases.observedCode,
        unsafeNow: supportCases.unsafeNow,
        status: supportCases.status,
        createdAt: supportCases.createdAt,
      })
      .from(supportCases)
      .innerJoin(
        supportCaseAssignments,
        eq(supportCaseAssignments.caseId, supportCases.id),
      )
      .innerJoin(
        companyMemberships,
        and(
          eq(companyMemberships.companyId, supportCases.companyId),
          eq(companyMemberships.userId, userId),
        ),
      )
      .where(and(...conditions))
      .orderBy(
        desc(supportCases.unsafeNow),
        desc(supportCases.createdAt),
        desc(supportCases.id),
      );
  }

  private async assignedOne(
    userId: string,
    caseId: string,
  ): Promise<SupportCaseRow> {
    const [found] = await this.assigned(userId, caseId);
    // An unassigned case and one that does not exist look the same.
    if (!found) throw new NotFoundException();
    return found;
  }

  private async equipment(supportCase: SupportCaseRow) {
    if (!supportCase.productId) return null;
    const [product] = await this.db
      .select()
      .from(products)
      .where(eq(products.id, supportCase.productId));
    if (!product) return null;
    return {
      id: product.id,
      kind: product.kind,
      brand: product.brand,
      model: product.model,
    };
  }

  async myCases(userId: string) {
    const rows = await this.assigned(userId);
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        equipment: await this.equipment(row),
        symptom: row.symptom,
        unsafeNow: row.unsafeNow,
        status: row.status,
        createdAt: row.createdAt,
      })),
    );
  }

  async myCase(userId: string, caseId: string) {
    const supportCase = await this.assignedOne(userId, caseId);
    const attachments = await this.db
      .select()
      .from(supportCaseAttachments)
      .where(eq(supportCaseAttachments.caseId, supportCase.id))
      .orderBy(
        asc(supportCaseAttachments.createdAt),
        asc(supportCaseAttachments.id),
      );
    return {
      id: supportCase.id,
      equipment: await this.equipment(supportCase),
      symptom: supportCase.symptom,
      unsafeNow: supportCase.unsafeNow,
      status: supportCase.status,
      createdAt: supportCase.createdAt,
      observedCode: supportCase.observedCode,
      attachments: attachments.map((item) => ({
        assetId: item.assetId,
        createdAt: item.createdAt,
      })),
      updates: await this.updates(this.db, supportCase.id, true),
    };
  }

  async technicianUpdate(
    userId: string,
    caseId: string,
    key: string | null,
    body: UpdateCreate,
  ) {
    const supportCase = await this.assignedOne(userId, caseId);
    return this.db.transaction(async (tx) => {
      const locked = await this.locked(tx, supportCase.id);
      if (locked.status === 'closed') {
        throw new ConflictException('This support request is closed.');
      }
      const { row, created } = await this.guarded(
        tx,
        locked.id,
        userId,
        key,
        (tx2) =>
          this.message(
            tx2,
            locked.id,
            userId,
            'technician',
            key,
            body.body,
            body.shared,
          ),
      );
      return { view: updateView(row, true), created };
    });
  }

  async technicianPhoto(
    userId: string,
    caseId: string,
    assetId: string,
    storage: LocalPrivateStorage,
  ) {
    const supportCase = await this.assignedOne(userId, caseId);
    return readAttachment(this.db, supportCase, assetId, storage);
  }
}
