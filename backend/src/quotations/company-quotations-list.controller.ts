import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
import { CompanyPaymentsService } from './company-payments.service.js';
import { CompanyQuotationsService } from './company-quotations.service.js';
import { PaymentCreateSchema } from './payment.schemas.js';
import type { PaymentCreate } from './payment.schemas.js';

/**
 * Company-wide accepted quotations and their payments — the Quotations page.
 * Distinct from CompanyQuotationsController, which is scoped under a
 * specific enquiry/delivery and handles the draft/send/revise lifecycle.
 */
@Controller('companies/:companyId/quotations')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanyQuotationsListController {
  constructor(
    private readonly quotations: CompanyQuotationsService,
    private readonly payments: CompanyPaymentsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_READ, Scope.DELIVERY_COMPANY)
  async companyQuotationsList(
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.quotations.companyQuotationsList(
      membership.companyId,
      pagination,
    );
  }

  @Get(':quotationId/payments')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_READ, Scope.DELIVERY_COMPANY)
  async listPayments(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.payments.list(membership.companyId, { quotationId });
  }

  @Post(':quotationId/payments')
  @RequireCompanyPermission(Action.QUOTATION_PAYMENT, Scope.DELIVERY_COMPANY)
  async recordPayment(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @Body({ schema: PaymentCreateSchema }) body: PaymentCreate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.payments.record(membership.companyId, { quotationId }, body);
  }

  @Delete(':quotationId/payments/:paymentId')
  @HttpCode(204)
  @RequireCompanyPermission(Action.QUOTATION_PAYMENT, Scope.DELIVERY_COMPANY)
  async removePayment(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await this.payments.remove(
      membership.companyId,
      { quotationId },
      paymentId,
    );
  }
}
