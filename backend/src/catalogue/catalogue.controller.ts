import { Controller, Get } from '@nestjs/common';

import { CatalogueService } from './catalogue.service.js';

@Controller('catalogue')
export class CatalogueController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get('panels')
  async panels() {
    const items = await this.catalogue.listPanels();
    return { limit: 20, offset: 0, total: items.length, items };
  }

  @Get('inverters')
  async inverters() {
    const items = await this.catalogue.listInverters();
    return { limit: 20, offset: 0, total: items.length, items };
  }
}
