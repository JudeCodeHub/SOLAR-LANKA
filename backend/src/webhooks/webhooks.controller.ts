import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';

import { WebhooksService } from './webhooks.service.js';

/** Ported from the FastAPI backend's `app/api/routes/webhooks.py`. */
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post('clerk')
  @HttpCode(204)
  async clerk(@Req() request: RawBodyRequest<Request>): Promise<void> {
    const eventId = request.headers['svix-id'];
    await this.webhooks.handleClerkWebhook(
      request.rawBody ?? Buffer.alloc(0),
      request.headers,
      typeof eventId === 'string' ? eventId : undefined,
    );
  }
}
