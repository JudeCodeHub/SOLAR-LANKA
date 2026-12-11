import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { ConfigService } from '@nestjs/config';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Webhook, WebhookVerificationError } from 'svix';

import * as schema from '../db/schema/index.js';
import { ProviderAccountState } from './account-lifecycle.js';
import { synchronizeAccount } from './lifecycle.service.js';
import { LifecyclePayloadSchema } from './webhooks.schemas.js';

/** Clerk lifecycle ingress authenticated by Svix signatures, never bearer claims. */
@Injectable()
export class WebhooksService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
    private readonly config: ConfigService,
  ) {}

  async handleClerkWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
    eventId: string | undefined,
  ): Promise<void> {
    const signingSecret = this.config.get<string>(
      'SOLAR_CLERK_WEBHOOK_SIGNING_SECRET',
    );
    const instanceId = this.config.get<string>('SOLAR_CLERK_INSTANCE_ID');
    if (!signingSecret || !instanceId) {
      throw new ServiceUnavailableException();
    }
    if (!eventId || eventId.length > 255) {
      throw new BadRequestException();
    }

    const singleValued: Record<string, string> = {};
    for (const [key, value] of Object.entries(headers)) {
      if (typeof value === 'string') singleValued[key] = value;
    }
    try {
      new Webhook(signingSecret).verify(rawBody, singleValued);
    } catch (error) {
      if (error instanceof WebhookVerificationError) {
        throw new BadRequestException();
      }
      throw error;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException();
    }
    if (
      typeof payload !== 'object' ||
      payload === null ||
      (payload as Record<string, unknown>).instance_id !== instanceId
    ) {
      throw new BadRequestException();
    }
    const type = (payload as Record<string, unknown>).type;
    if (
      type !== 'user.created' &&
      type !== 'user.updated' &&
      type !== 'user.deleted'
    ) {
      return;
    }

    const parsed = LifecyclePayloadSchema.safeParse(payload);
    if (!parsed.success) throw new BadRequestException();
    const event = parsed.data;

    let state: ProviderAccountState;
    if (event.type === 'user.deleted') {
      state = ProviderAccountState.DELETED;
    } else {
      if (event.data.banned == null || event.data.locked == null) {
        throw new BadRequestException();
      }
      state =
        event.data.banned || event.data.locked
          ? ProviderAccountState.SUSPENDED
          : ProviderAccountState.ACTIVE;
    }

    await this.db.transaction((tx) =>
      synchronizeAccount(tx, eventId, event.data.id, event.timestamp, state),
    );
  }
}
