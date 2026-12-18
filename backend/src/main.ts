import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import { serve } from 'inngest/express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { BETTER_AUTH } from './auth/better-auth.tokens.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { createGlobalValidationPipe } from './common/validation/global-validation-pipe.js';
import { WorkflowsService } from './workflows/workflows.service.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    bodyParser: false,
  });

  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? 'http://localhost:3001').split(','),
    credentials: true,
  });

  // Better Auth reads the raw request body itself, so it must be mounted
  // before any JSON body parser consumes the stream.
  const auth = app.get(BETTER_AUTH);
  app.use('/api/auth', toNodeHandler(auth));

  app.useBodyParser('json', { limit: 1_048_576 });
  app.useBodyParser('urlencoded', { extended: true });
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
