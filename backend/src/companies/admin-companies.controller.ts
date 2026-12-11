import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { CompaniesService } from './companies.service.js';
import { RequireCompanyReviewerGuard } from './require-company-reviewer.guard.js';

@Controller('admin/companies')
@UseGuards(RequireLocalUserGuard, RequireCompanyReviewerGuard)
export class AdminCompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get('pending')
  @Header('Cache-Control', 'no-store')
  async pendingCompanyReviews(
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.companies.pendingCompanies(pagination);
  }

  @Get(':companyId')
  @Header('Cache-Control', 'no-store')
  async adminCompanyProfile(@Param('companyId') companyId: string) {
    return this.companies.adminCompanyProfile(companyId);
  }

  @Get(':companyId/reviews')
  @Header('Cache-Control', 'no-store')
  async adminCompanyReviewHistory(
    @Param('companyId') companyId: string,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.companies.reviewHistory(companyId, pagination, true);
  }
}
