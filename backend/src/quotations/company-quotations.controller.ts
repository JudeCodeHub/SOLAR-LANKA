import {
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { Action, Scope } from '../permissions/permissions.js';
import { CompanyQuotationsService } from './company-quotations.service.js';

/** Ported from the FastAPI backend's `app/api/routes/company_quotations.py` (PDF export parked). */
@Controller('companies/:companyId/request-deliveries/:deliveryId/quotations')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanyQuotationsController {
  constructor(private readonly quotations: CompanyQuotationsService) {}

  @Get(':quotationId/revisions')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_READ, Scope.DELIVERY_COMPANY)
  async companyRevisionHistory(
    @Param('deliveryId') deliveryId: string,
    @Param('quotationId') quotationId: string,
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.quotations.companyRevisionHistory(
      membership.companyId,
      deliveryId,
      quotationId,
      pagination,
    );
  }

  @Get(':quotationId/revisions/:revisionId')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_READ, Scope.DELIVERY_COMPANY)
  async companyRevisionDetail(
    @Param('deliveryId') deliveryId: string,
    @Param('quotationId') quotationId: string,
    @Param('revisionId') revisionId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.quotations.companyRevisionDetail(
      membership.companyId,
      deliveryId,
      quotationId,
      revisionId,
    );
  }

  @Post(':quotationId/revisions')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_REVISE, Scope.DELIVERY_COMPANY)
  async startQuotationRevision(
    @Param('deliveryId') deliveryId: string,
    @Param('quotationId') quotationId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.quotations.startQuotationRevision(
      membership.companyId,
      deliveryId,
      quotationId,
    );
  }

  @Delete(':quotationId/revisions/:revisionId')
  @RequireCompanyPermission(Action.QUOTATION_REVISE, Scope.DELIVERY_COMPANY)
  async discardQuotationDraft(
    @Param('deliveryId') deliveryId: string,
    @Param('quotationId') quotationId: string,
    @Param('revisionId') revisionId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.quotations.discardQuotationDraft(
      membership.companyId,
      deliveryId,
      quotationId,
      revisionId,
    );
  }

  @Post(':quotationId/revisions/:revisionId/withdraw')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_WITHDRAW, Scope.DELIVERY_COMPANY)
  async withdrawQuotationRevision(
    @Param('deliveryId') deliveryId: string,
    @Param('quotationId') quotationId: string,
    @Param('revisionId') revisionId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.quotations.withdrawQuotationRevision(
      membership.companyId,
      deliveryId,
      quotationId,
      revisionId,
    );
  }
}
