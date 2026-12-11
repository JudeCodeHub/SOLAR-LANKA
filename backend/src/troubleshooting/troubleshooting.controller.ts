import { Controller, Get, Header, Query } from '@nestjs/common';

import { LookupQuerySchema } from './troubleshooting.schemas.js';
import type { LookupQuery } from './troubleshooting.schemas.js';
import { TroubleshootingService } from './troubleshooting.service.js';

/** Ported from the FastAPI backend's `app/api/routes/troubleshooting.py` (`public_router`). */
@Controller('troubleshooting')
export class TroubleshootingController {
  constructor(private readonly troubleshooting: TroubleshootingService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async lookUp(@Query({ schema: LookupQuerySchema }) query: LookupQuery) {
    return this.troubleshooting.lookUp(query);
  }
}
