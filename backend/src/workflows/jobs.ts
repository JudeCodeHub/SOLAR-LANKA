import {
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import { Inject, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { Job, Queue } from 'bullmq';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { LocalPrivateStorage } from '../common/private-storage.js';
import * as schema from '../db/schema/index.js';
import { LiveGateway } from '../live/live.gateway.js';
import type { Mailer } from '../mail/email-delivery.js';
import { cleanupExports } from './quotation-export.service.js';
import { runReminders } from './reminders.service.js';
import { MAILER, PRIVATE_STORAGE } from './workflows.tokens.js';
import { processWorkflowEvent } from './workflow-notifications.service.js';

export const JOBS = 'jobs';
const REMINDERS_CRON = '0 * * * *';
const CLEANUP_CRON = '0 3 * * *';

/** Does the background work: deliveries, reminders and clearing old exports. */
@Processor(JOBS)
export class JobsProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(JobsProcessor.name);

  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
    @InjectQueue(JOBS) private readonly queue: Queue,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(PRIVATE_STORAGE)
    private readonly storage: LocalPrivateStorage | null,
    private readonly live: LiveGateway,
    private readonly config: ConfigService,
  ) {
    super();
  }

  onModuleInit(): void {
    // Not awaited: the API must start even while Redis is unreachable.
    void this.schedule().catch((error: unknown) =>
      this.logger.error('Scheduled jobs could not be set up', error),
    );
  }

  private async schedule() {
    await this.queue.upsertJobScheduler(
      'reminders',
      {
        pattern: REMINDERS_CRON,
      },
      { name: 'reminders' },
    );
    const environment = this.config.get<string>('NODE_ENV') ?? 'development';
    if (environment === 'development' || environment === 'test') {
      await this.queue.upsertJobScheduler(
        'cleanup',
        {
          pattern: CLEANUP_CRON,
        },
        { name: 'cleanup' },
      );
    }
  }

  async process(job: Job<{ eventKey?: string }>): Promise<void> {
    if (job.name === 'reminders') {
      await runReminders(this.db, new Date(), this.mailer);
    } else if (job.name === 'cleanup') {
      if (this.storage) await cleanupExports(this.db, this.storage, new Date());
    } else if (job.data.eventKey) {
      await processWorkflowEvent(this.db, job.data.eventKey, {
        storage: this.storage ?? undefined,
        mailer: this.mailer,
        live: this.live,
      });
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    this.logger.warn(`Job ${job?.name} failed: ${error.message}`);
  }
}
