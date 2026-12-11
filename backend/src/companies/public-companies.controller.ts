import { Controller, Get, Header, Param, Query } from '@nestjs/common';

import { CompaniesService } from './companies.service.js';
import { DirectoryQuerySchema } from './companies.schemas.js';
import type { DirectoryQuery } from './companies.schemas.js';

@Controller('public/companies')
export class PublicCompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async listPublicCompanies(
    @Query({ schema: DirectoryQuerySchema }) query: DirectoryQuery,
  ) {
    return this.companies.listPublicCompanies(query, {
      district: query.district,
      service: query.service,
    });
  }

  @Get(':companyId')
  @Header('Cache-Control', 'no-store')
  async readPublicCompany(@Param('companyId') companyId: string) {
    return this.companies.readPublicCompany(companyId);
  }
}
