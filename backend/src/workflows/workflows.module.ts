import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getDrizzleToken } from '@nestjs/drizzle';
import { ScheduleModule } from '@nestjs/schedule';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { LocalPrivateStorage } from '../common/private-storage.js';
import type * as schema from '../db/schema/index.js';
import type { Mailer } from '../mail/email-delivery.js';
import { createMailer } from '../mail/email-delivery.js';
import { createInngestClient } from './inngest-client.js';
import { OutboxDispatchService } from './outbox-dispatch.service.js';
import { INNGEST_CLIENT, MAILER, PRIVATE_STORAGE } from './workflows.tokens.js';
import { WorkflowsService } from './workflows.service.js';

@Module({
  imports: [ScheduleModule.forRoot()],
  providers: [
    OutboxDispatchService,
    WorkflowsService,
    {
      provide: INNGEST_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createInngestClient({
          environment: config.get<string>('NODE_ENV') ?? 'development',
          eventKey: config.get<string>('SOLAR_INNGEST_EVENT_KEY'),
          signingKey: config.get<string>('SOLAR_INNGEST_SIGNING_KEY'),
        }),
    },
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
  exports: [INNGEST_CLIENT, MAILER, PRIVATE_STORAGE, WorkflowsService],
})
export class WorkflowsModule {}
