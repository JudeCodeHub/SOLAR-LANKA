import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { Action } from '../permissions/permissions.js';
import { CompaniesService } from './companies.service.js';
import { RequireCompanyPermission } from './company-permission.decorator.js';
import { CompanyPermissionGuard } from './company-permission.guard.js';
import {
  CompanyCreateSchema,
  CompanyProfileUpdateSchema,
  CompanyReviewDecisionSchema,
} from './companies.schemas.js';
import type {
  CompanyCreate,
  CompanyProfileUpdate,
  CompanyReviewDecision,
} from './companies.schemas.js';
import { CurrentMembership } from './current-membership.decorator.js';
import { RequireCompanyReviewerGuard } from './require-company-reviewer.guard.js';
import type { CompanyMembership } from './company-permission.guard.js';

@Controller('companies')
@UseGuards(RequireLocalUserGuard)
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Post()
  async createCompany(
    @Body({ schema: CompanyCreateSchema }) body: CompanyCreate,
    @CurrentUser() user: AppUser,
  ) {
    return this.companies.createCompany(user.id, body);
  }

  @Get(':companyId')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CompanyPermissionGuard)
  @RequireCompanyPermission(Action.COMPANY_READ_PRIVATE)
  async readCompanyProfile(@CurrentMembership() membership: CompanyMembership) {
    return this.companies.readCompanyProfile(membership.companyId);
  }

  @Patch(':companyId')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CompanyPermissionGuard)
  @RequireCompanyPermission(Action.COMPANY_UPDATE)
  async editCompanyProfile(
    @Body({ schema: CompanyProfileUpdateSchema }) body: CompanyProfileUpdate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.companies.editCompanyProfile(
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Post(':companyId/submit')
  @UseGuards(CompanyPermissionGuard)
  @RequireCompanyPermission(Action.COMPANY_SUBMIT)
  async submitCompany(@CurrentMembership() membership: CompanyMembership) {
    return this.companies.submitCompany(
      membership.companyId,
      membership.userId,
    );
  }

  @Get(':companyId/reviews')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CompanyPermissionGuard)
  @RequireCompanyPermission(Action.COMPANY_READ_PRIVATE)
  async companyReviewHistory(
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.companies.reviewHistory(membership.companyId, pagination);
  }

  @Post(':companyId/review')
  @UseGuards(RequireCompanyReviewerGuard)
  async reviewCompany(
    @Param('companyId') companyId: string,
    @Body({ schema: CompanyReviewDecisionSchema }) body: CompanyReviewDecision,
    @CurrentUser() reviewer: AppUser,
  ) {
    return this.companies.reviewCompany(companyId, reviewer.id, body.outcome);
  }
}
