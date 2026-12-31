import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { CompanyPaymentsService } from './company-payments.service.js';
import { PaymentCreateSchema, RepairChargeSchema } from './payment.schemas.js';
import type { PaymentCreate, RepairCharge } from './payment.schemas.js';
import { RepairChargesService } from './repair-charges.service.js';

@Controller('companies/:companyId/repair-charges')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class RepairChargesController {
  constructor(
    private readonly charges: RepairChargesService,
    private readonly payments: CompanyPaymentsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_READ, Scope.DELIVERY_COMPANY)
  async list(@CurrentMembership() membership: CompanyMembership) {
    return this.charges.list(membership.companyId);
  }

  @Patch(':visitId')
  @HttpCode(204)
  @RequireCompanyPermission(Action.QUOTATION_PAYMENT, Scope.DELIVERY_COMPANY)
  async setAmount(
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Body({ schema: RepairChargeSchema }) body: RepairCharge,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await this.charges.setAmount(membership.companyId, visitId, body.amount);
  }

  @Get(':visitId/payments')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_READ, Scope.DELIVERY_COMPANY)
  async listPayments(
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.payments.list(membership.companyId, { visitId });
  }

  @Post(':visitId/payments')
  @RequireCompanyPermission(Action.QUOTATION_PAYMENT, Scope.DELIVERY_COMPANY)
  async recordPayment(
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Body({ schema: PaymentCreateSchema }) body: PaymentCreate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.payments.record(membership.companyId, { visitId }, body);
  }

  @Delete(':visitId/payments/:paymentId')
  @HttpCode(204)
  @RequireCompanyPermission(Action.QUOTATION_PAYMENT, Scope.DELIVERY_COMPANY)
  async removePayment(
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await this.payments.remove(membership.companyId, { visitId }, paymentId);
  }
}
