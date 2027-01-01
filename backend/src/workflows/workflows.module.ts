import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getDrizzleToken } from '@nestjs/drizzle';
import { ScheduleModule } from '@nestjs/schedule';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { LocalPrivateStorage } from '../common/private-storage.js';
import type * as schema from '../db/schema/index.js';
import type { Mailer } from '../mail/email-delivery.js';
import { createMailer } from '../mail/email-delivery.js';
import { LiveModule } from '../live/live.module.js';
import { JOBS, JobsProcessor } from './jobs.js';
import { OutboxDispatchService } from './outbox-dispatch.service.js';
import { MAILER, PRIVATE_STORAGE } from './workflows.tokens.js';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          url: config.get<string>('REDIS_URL') ?? 'redis://127.0.0.1:6379',
        },
      }),
    }),
    BullModule.registerQueue({ name: JOBS }),
    LiveModule,
  ],
  providers: [
    OutboxDispatchService,
    JobsProcessor,
    {
      provide: MAILER,
      inject: [ConfigService, getDrizzleToken()],
      useFactory: (
        config: ConfigService,
        db: NodePgDatabase<typeof schema>,
      ): Mailer =>
        createMailer({
          mailBackend: (config.get<string>('SOLAR_MAIL_BACKEND') ?? 'sink') as
            'sink' | 'smtp',
          mailFrom:
            config.get<string>('SOLAR_MAIL_FROM') ??
            'Solar Lanka <no-reply@solarlanka.example>',
          environment: config.get<string>('NODE_ENV') ?? 'development',
          smtpHost: config.get<string>('SOLAR_SMTP_HOST'),
          smtpPort: Number(config.get<string>('SOLAR_SMTP_PORT') ?? 587),
          smtpUsername: config.get<string>('SOLAR_SMTP_USERNAME'),
          smtpPassword: config.get<string>('SOLAR_SMTP_PASSWORD'),
          smtpStarttls: config.get<string>('SOLAR_SMTP_STARTTLS') !== 'false',
          db,
        }),
    },
    {
      provide: PRIVATE_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService): LocalPrivateStorage | null => {
        const environment = config.get<string>('NODE_ENV') ?? 'development';
        if (environment !== 'development' && environment !== 'test')
          return null;
        return new LocalPrivateStorage({ environment });
      },
    },
  ],
  exports: [MAILER, PRIVATE_STORAGE],
})
export class WorkflowsModule {}
