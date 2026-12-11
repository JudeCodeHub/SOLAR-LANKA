import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Inngest, InngestFunction } from 'inngest';

import type { LocalPrivateStorage } from '../common/private-storage.js';
import * as schema from '../db/schema/index.js';
import type { Mailer } from '../mail/email-delivery.js';
import {
  createCleanupFunction,
  createNotificationFunction,
  createReminderFunction,
} from './inngest-functions.js';
import { INNGEST_CLIENT, MAILER, PRIVATE_STORAGE } from './workflows.tokens.js';

/** Builds the Inngest client/functions once, for `main.ts` to mount at `/api/inngest`. */
@Injectable()
export class WorkflowsService {
  readonly client: Inngest;
  readonly functions: InngestFunction.Like[];

  constructor(
    @InjectDrizzle() db: NodePgDatabase<typeof schema>,
    @Inject(INNGEST_CLIENT) client: Inngest,
    @Inject(MAILER) mailer: Mailer,
    @Inject(PRIVATE_STORAGE) storage: LocalPrivateStorage | null,
    config: ConfigService,
  ) {
    this.client = client;
    const environment = config.get<string>('NODE_ENV') ?? 'development';
    this.functions = [
      createNotificationFunction(client, db, {
        storage: storage ?? undefined,
        mailer,
      }),
      createReminderFunction(client, db, mailer),
    ];
    if ((environment === 'development' || environment === 'test') && storage) {
      this.functions.push(createCleanupFunction(client, db, storage));
    }
  }
}
