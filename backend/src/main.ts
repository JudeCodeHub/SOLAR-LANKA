import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { serve } from 'inngest/express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { createGlobalValidationPipe } from './common/validation/global-validation-pipe.js';
import { WorkflowsService } from './workflows/workflows.service.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true,
  });
  // Webhook signature verification (Clerk) needs the exact bytes, up to 1 MiB.
  app.useBodyParser('json', { limit: 1_048_576 });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(createGlobalValidationPipe());

  // Signed machine traffic from Inngest, not part of the public API.
  const workflows = app.get(WorkflowsService);
  app.use(
    '/api/inngest',
    serve({ client: workflows.client, functions: workflows.functions }),
  );

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
